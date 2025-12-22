"use strict";
/**
 * SCHEDULED QUALITY REPORTS
 *
 * Cloud Functions for quality monitoring:
 * - scheduledWeeklyQualityReport: Sunday 04:00 UTC
 * - getCalibrationReport: HTTP GET endpoint
 * - getForecastCapabilities: HTTP GET endpoint
 *
 * All endpoints are READ-ONLY - they measure but do not modify.
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.getQualityReportHistory = exports.triggerQualityReport = exports.getForecastCapabilities = exports.getCalibrationReport = exports.scheduledWeeklyQualityReport = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const calibration_1 = require("./calibration");
const capability_1 = require("./capability");
const extension_registry_1 = require("./extension-registry");
// Initialize admin if needed
if (!admin.apps.length) {
    admin.initializeApp();
}
// ============================================================
// SCHEDULED FUNCTION
// ============================================================
/**
 * Weekly quality report job.
 *
 * Schedule: Every Sunday at 04:00 UTC (1 hour after backtest)
 *
 * This timing ensures:
 * - Backtest has completed (03:00 UTC)
 * - Fresh Brier scores are available
 * - Calibration reflects latest data
 *
 * Enhancements:
 * - (A) Stores weekly/monthly rollups
 * - (B) Computes weekly snapshots for stableWeeks
 * - (C) Records skipped extensions for audit
 */
exports.scheduledWeeklyQualityReport = (0, scheduler_1.onSchedule)({
    schedule: 'every sunday 04:00',
    timeZone: 'UTC',
    memory: '512MiB',
    timeoutSeconds: 300,
}, async (event) => {
    firebase_functions_1.logger.info('[WeeklyQuality] Starting scheduled quality report');
    const startTime = Date.now();
    const status = {
        startedAt: startTime,
        calibrationGlobal: false,
        calibrationRegions: 0,
        weeklySnapshots: 0,
        rollups: false,
        capabilities: false,
        skippedExtensions: 0,
        errors: [],
    };
    try {
        // 1. Compute global calibration
        firebase_functions_1.logger.info('[WeeklyQuality] Computing global calibration...');
        const globalCalibration = await (0, calibration_1.computeCalibrationFromBrierScores)();
        await (0, calibration_1.storeCalibrationReport)(globalCalibration, true);
        status.calibrationGlobal = true;
        const qualityAssessment = (0, calibration_1.assessCalibrationQuality)(globalCalibration);
        firebase_functions_1.logger.info(`[WeeklyQuality] Global calibration: ${qualityAssessment.quality} - ${qualityAssessment.reason}`);
        // 1b. (A) Store weekly/monthly rollups
        try {
            await (0, calibration_1.storeCalibrationRollups)(globalCalibration);
            status.rollups = true;
            firebase_functions_1.logger.info('[WeeklyQuality] Stored weekly/monthly rollups');
        }
        catch (rollupError) {
            firebase_functions_1.logger.warn(`[WeeklyQuality] Failed to store rollups: ${rollupError.message}`);
            status.errors.push(`Rollups: ${rollupError.message}`);
        }
        // 1c. (B) Compute and store weekly snapshots for stableWeeks
        try {
            const weeklySnapshots = await (0, calibration_1.computeAndStoreWeeklySnapshots)(8);
            status.weeklySnapshots = weeklySnapshots.length;
            firebase_functions_1.logger.info(`[WeeklyQuality] Stored ${weeklySnapshots.length} weekly snapshots`);
        }
        catch (weeklyError) {
            firebase_functions_1.logger.warn(`[WeeklyQuality] Failed to compute weekly snapshots: ${weeklyError.message}`);
            status.errors.push(`WeeklySnapshots: ${weeklyError.message}`);
        }
        // 2. Compute per-region calibration
        firebase_functions_1.logger.info('[WeeklyQuality] Computing per-region calibration...');
        const regions = await (0, calibration_1.getRegionsWithScores)();
        for (const region of regions) {
            try {
                const regionCalibration = await (0, calibration_1.computeCalibrationFromBrierScores)({ region });
                if (regionCalibration.sampleSize > 0) {
                    await (0, calibration_1.storeCalibrationReport)(regionCalibration, false);
                    status.calibrationRegions++;
                }
            }
            catch (error) {
                firebase_functions_1.logger.warn(`[WeeklyQuality] Failed to compute calibration for ${region}: ${error.message}`);
                status.errors.push(`${region}: ${error.message}`);
            }
        }
        firebase_functions_1.logger.info(`[WeeklyQuality] Computed calibration for ${status.calibrationRegions} regions`);
        // 3. Compute capabilities snapshot
        firebase_functions_1.logger.info('[WeeklyQuality] Computing capabilities snapshot...');
        const capabilities = await (0, capability_1.computeCapabilities)();
        await (0, capability_1.storeCapabilities)(capabilities);
        status.capabilities = true;
        const capStatus = (0, capability_1.getCapabilityStatus)(capabilities);
        firebase_functions_1.logger.info(`[WeeklyQuality] Capabilities: ${capStatus.summary}`);
        // 3b. (C) Record skipped extensions for audit
        try {
            const skipped = await (0, extension_registry_1.recordAllSkippedExtensions)(capabilities);
            status.skippedExtensions = skipped;
            if (skipped > 0) {
                firebase_functions_1.logger.info(`[WeeklyQuality] Recorded ${skipped} skipped extensions`);
            }
        }
        catch (skipError) {
            firebase_functions_1.logger.warn(`[WeeklyQuality] Failed to record skipped extensions: ${skipError.message}`);
            status.errors.push(`SkipAudit: ${skipError.message}`);
        }
    }
    catch (error) {
        firebase_functions_1.logger.error(`[WeeklyQuality] Fatal error: ${error.message}`);
        status.errors.push(`Fatal: ${error.message}`);
    }
    // 4. Store run status
    const duration = Date.now() - startTime;
    const runStatus = Object.assign(Object.assign({}, status), { completedAt: Date.now(), duration, success: status.calibrationGlobal && status.capabilities });
    try {
        const db = admin.database();
        await db.ref('system/quality_reports/latest').set(runStatus);
        await db.ref('system/quality_reports/history').push(Object.assign(Object.assign({}, runStatus), { archivedAt: Date.now() }));
    }
    catch (error) {
        firebase_functions_1.logger.warn(`[WeeklyQuality] Failed to store run status: ${error.message}`);
    }
    firebase_functions_1.logger.info(`[WeeklyQuality] Complete in ${duration}ms`);
});
// ============================================================
// HTTP ENDPOINTS
// ============================================================
/**
 * Get calibration report.
 *
 * GET /getCalibrationReport
 * Query params:
 * - region: (optional) Filter by region
 * - recompute: (optional) If 'true', recompute instead of loading cached
 */
exports.getCalibrationReport = (0, https_1.onRequest)({
    memory: '256MiB',
    timeoutSeconds: 60,
    cors: true,
}, async (req, res) => {
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const region = req.query.region;
        const recompute = req.query.recompute === 'true';
        let report;
        if (recompute) {
            firebase_functions_1.logger.info(`[CalibrationReport] Recomputing calibration (region=${region || 'global'})`);
            report = await (0, calibration_1.computeCalibrationFromBrierScores)({ region });
        }
        else {
            firebase_functions_1.logger.info(`[CalibrationReport] Loading cached calibration (region=${region || 'global'})`);
            report = await (0, calibration_1.loadLatestCalibration)(region);
            if (!report) {
                // Compute if no cached report
                firebase_functions_1.logger.info('[CalibrationReport] No cached report, computing...');
                report = await (0, calibration_1.computeCalibrationFromBrierScores)({ region });
            }
        }
        // Add quality assessment
        const quality = (0, calibration_1.assessCalibrationQuality)(report);
        res.json({
            ok: true,
            report,
            quality,
            cached: !recompute && !!report,
        });
    }
    catch (error) {
        firebase_functions_1.logger.error(`[CalibrationReport] Error: ${error.message}`);
        res.status(500).json({
            ok: false,
            error: error.message,
        });
    }
});
/**
 * Get forecast capabilities.
 *
 * GET /getForecastCapabilities
 * Query params:
 * - recompute: (optional) If 'true', recompute instead of loading cached
 * - detail: (optional) If 'true', include extension requirements
 */
exports.getForecastCapabilities = (0, https_1.onRequest)({
    memory: '256MiB',
    timeoutSeconds: 60,
    cors: true,
}, async (req, res) => {
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const recompute = req.query.recompute === 'true';
        const includeDetail = req.query.detail === 'true';
        let capabilities;
        if (recompute) {
            firebase_functions_1.logger.info('[ForecastCapabilities] Recomputing capabilities');
            capabilities = await (0, capability_1.computeCapabilities)();
        }
        else {
            firebase_functions_1.logger.info('[ForecastCapabilities] Loading cached capabilities');
            capabilities = await (0, capability_1.loadLatestCapabilities)();
            if (!capabilities) {
                firebase_functions_1.logger.info('[ForecastCapabilities] No cached capabilities, computing...');
                capabilities = await (0, capability_1.computeCapabilities)();
            }
        }
        // Add status summary
        const status = (0, capability_1.getCapabilityStatus)(capabilities);
        // Build response
        const response = {
            ok: true,
            capabilities,
            status,
            cached: !recompute && !!capabilities,
        };
        // Add extension details if requested
        if (includeDetail) {
            response.extensions = (0, extension_registry_1.getExtensionStatusSummary)(capabilities);
            response.extensionRequirements = (0, extension_registry_1.getExtensionRequirements)(capabilities);
            // Add per-feature requirements
            const featureDetails = {};
            const featureKeys = Object.keys(capabilities.readiness);
            for (const feature of featureKeys) {
                featureDetails[feature] = (0, capability_1.getFeatureRequirements)(feature, capabilities);
            }
            response.featureDetails = featureDetails;
        }
        res.json(response);
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ForecastCapabilities] Error: ${error.message}`);
        res.status(500).json({
            ok: false,
            error: error.message,
        });
    }
});
/**
 * Manual trigger for quality report (for testing).
 *
 * POST /triggerQualityReport
 */
exports.triggerQualityReport = (0, https_1.onRequest)({
    memory: '512MiB',
    timeoutSeconds: 300,
    cors: true,
}, async (req, res) => {
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    firebase_functions_1.logger.info('[TriggerQuality] Manual quality report triggered');
    const startTime = Date.now();
    try {
        // 1. Compute global calibration
        const globalCalibration = await (0, calibration_1.computeCalibrationFromBrierScores)();
        await (0, calibration_1.storeCalibrationReport)(globalCalibration, true);
        // 2. Compute per-region calibration
        const regions = await (0, calibration_1.getRegionsWithScores)();
        const regionResults = {};
        for (const region of regions) {
            const regionCalibration = await (0, calibration_1.computeCalibrationFromBrierScores)({ region });
            if (regionCalibration.sampleSize > 0) {
                await (0, calibration_1.storeCalibrationReport)(regionCalibration, false);
                regionResults[region] = {
                    sampleSize: regionCalibration.sampleSize,
                    ece: regionCalibration.ece,
                };
            }
        }
        // 3. Compute capabilities
        const capabilities = await (0, capability_1.computeCapabilities)();
        await (0, capability_1.storeCapabilities)(capabilities);
        const duration = Date.now() - startTime;
        res.json({
            ok: true,
            duration,
            globalCalibration: {
                sampleSize: globalCalibration.sampleSize,
                ece: globalCalibration.ece,
                mce: globalCalibration.mce,
                quality: (0, calibration_1.assessCalibrationQuality)(globalCalibration),
            },
            regionCalibration: regionResults,
            capabilities: {
                resolvedPredictions: capabilities.resolvedPredictions,
                resolvedMarkets: capabilities.resolvedMarkets,
                readiness: capabilities.readiness,
                status: (0, capability_1.getCapabilityStatus)(capabilities),
            },
        });
    }
    catch (error) {
        firebase_functions_1.logger.error(`[TriggerQuality] Error: ${error.message}`);
        res.status(500).json({
            ok: false,
            error: error.message,
        });
    }
});
/**
 * Get quality report run history.
 *
 * GET /getQualityReportHistory
 */
exports.getQualityReportHistory = (0, https_1.onRequest)({
    memory: '128MiB',
    timeoutSeconds: 30,
    cors: true,
}, async (req, res) => {
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const db = admin.database();
        const limit = parseInt(req.query.limit) || 10;
        // Get latest status
        const latestSnap = await db.ref('system/quality_reports/latest').once('value');
        const latest = latestSnap.val();
        // Get history
        const historySnap = await db.ref('system/quality_reports/history')
            .orderByChild('archivedAt')
            .limitToLast(limit)
            .once('value');
        const historyData = historySnap.val() || {};
        const history = Object.values(historyData)
            .sort((a, b) => (b.archivedAt || 0) - (a.archivedAt || 0));
        res.json({
            ok: true,
            latest,
            history,
        });
    }
    catch (error) {
        res.status(500).json({
            ok: false,
            error: error.message,
        });
    }
});
//# sourceMappingURL=scheduled-quality.js.map