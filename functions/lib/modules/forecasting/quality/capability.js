"use strict";
/**
 * CAPABILITY SNAPSHOT
 *
 * Computes objective readiness metrics for advanced forecast features.
 *
 * This module answers: "What can we safely enable given our current data?"
 *
 * All gates are conservative - we'd rather disable a feature that could
 * work than enable one that could fail.
 *
 * Storage:
 * - system/forecast_capabilities/latest
 * - system/forecast_capabilities/history/{pushId}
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
exports.computeCapabilities = computeCapabilities;
exports.storeCapabilities = storeCapabilities;
exports.loadLatestCapabilities = loadLatestCapabilities;
exports.isFeatureEnabled = isFeatureEnabled;
exports.getCapabilityStatus = getCapabilityStatus;
exports.getFeatureRequirements = getFeatureRequirements;
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const types_1 = require("./types");
const calibration_1 = require("./calibration");
// ============================================================
// CONSTANTS
// ============================================================
/** Default lookback window in days */
const DEFAULT_WINDOW_DAYS = 90;
/** Maximum history entries to keep */
const MAX_HISTORY_ENTRIES = 30;
/** Number of weeks ECE must be stable for advanced features */
const REQUIRED_STABLE_WEEKS = 4;
// ============================================================
// DATA LOADING
// ============================================================
/**
 * Count total Brier results (resolved predictions).
 */
async function countBrierResults(since) {
    const db = admin.database();
    const snapshot = await db.ref('brier_scores').once('value');
    const data = snapshot.val();
    if (!data)
        return 0;
    let count = 0;
    // Traverse: brier_scores/{region}/{marketId}/{hash}
    for (const region of Object.keys(data)) {
        const markets = data[region];
        if (typeof markets !== 'object')
            continue;
        for (const marketId of Object.keys(markets)) {
            const hashes = markets[marketId];
            if (typeof hashes !== 'object')
                continue;
            for (const hash of Object.keys(hashes)) {
                const result = hashes[hash];
                // Apply time filter if specified
                if (since && result.scoredAt < since)
                    continue;
                count++;
            }
        }
    }
    return count;
}
/**
 * Count unique resolved markets.
 */
async function countResolvedMarkets(since) {
    const db = admin.database();
    const snapshot = await db.ref('brier_scores').once('value');
    const data = snapshot.val();
    if (!data)
        return 0;
    const marketKeys = new Set();
    // Traverse: brier_scores/{region}/{marketId}/{hash}
    for (const region of Object.keys(data)) {
        const markets = data[region];
        if (typeof markets !== 'object')
            continue;
        for (const marketId of Object.keys(markets)) {
            const hashes = markets[marketId];
            if (typeof hashes !== 'object')
                continue;
            // Check if any result is within time window
            let hasRecentResult = !since; // If no filter, include all
            if (since) {
                for (const hash of Object.keys(hashes)) {
                    const result = hashes[hash];
                    if (result.scoredAt >= since) {
                        hasRecentResult = true;
                        break;
                    }
                }
            }
            if (hasRecentResult) {
                marketKeys.add(`${region}/${marketId}`);
            }
        }
    }
    return marketKeys.size;
}
/**
 * Count consecutive stable weeks using weekly snapshots.
 *
 * A week is "stable" only if:
 * - sampleSize >= MIN_WEEKLY_SAMPLE (25)
 * - ece !== null && ece <= threshold
 *
 * This is more defensible than using arbitrary history entries.
 */
async function countStableWeeks(threshold) {
    // Load weekly snapshots (last 8 weeks)
    const snapshots = await (0, calibration_1.loadWeeklySnapshots)(8);
    if (snapshots.length === 0) {
        firebase_functions_1.logger.debug('[Capability] No weekly snapshots available for stableWeeks');
        return 0;
    }
    // Count consecutive stable weeks from most recent
    const stableWeeks = (0, calibration_1.countStableWeeksFromSnapshots)(snapshots, threshold);
    firebase_functions_1.logger.debug(`[Capability] stableWeeks=${stableWeeks} from ${snapshots.length} weekly snapshots`);
    return stableWeeks;
}
// ============================================================
// READINESS COMPUTATION
// ============================================================
/**
 * Compute readiness flags based on data and calibration.
 */
function computeReadiness(resolvedPredictions, ece, stableWeeks, thresholds) {
    // Smoothing: Just need enough predictions
    const allowSmoothing = resolvedPredictions >= types_1.FEATURE_THRESHOLDS.smoothing.minPredictions;
    // Regime Detection: Need predictions + good ECE
    const allowRegimeDetection = resolvedPredictions >= thresholds.minResolvedPredictionsForRegime &&
        ece !== null &&
        ece <= types_1.FEATURE_THRESHOLDS.regimeDetection.maxECE;
    // Simulation Bounds: Need more predictions + better ECE
    const allowSimulationBounds = resolvedPredictions >= thresholds.minResolvedPredictionsForSimulation &&
        ece !== null &&
        ece <= types_1.FEATURE_THRESHOLDS.simulationBounds.maxECE;
    // Neural Flags: Need most predictions + best ECE
    const allowNeuralFlags = resolvedPredictions >= thresholds.minResolvedPredictionsForNeural &&
        ece !== null &&
        ece <= types_1.FEATURE_THRESHOLDS.neuralFlags.maxECE;
    // Calibration Correction: NOT YET IMPLEMENTED
    // This would require stable weeks and very good ECE
    const allowCalibrationCorrection = false;
    return {
        allowSmoothing,
        allowRegimeDetection,
        allowSimulationBounds,
        allowNeuralFlags,
        allowCalibrationCorrection,
    };
}
/**
 * Compute capability snapshot from current data.
 *
 * This is the main entry point for capability assessment.
 *
 * @param opts - Options for computation
 * @returns Capabilities snapshot
 */
async function computeCapabilities(opts = {}) {
    var _a, _b, _c, _d;
    const windowDays = (_a = opts.windowDays) !== null && _a !== void 0 ? _a : DEFAULT_WINDOW_DAYS;
    const thresholds = Object.assign(Object.assign({}, types_1.DEFAULT_THRESHOLDS), opts.thresholds);
    const since = Date.now() - (windowDays * 24 * 60 * 60 * 1000);
    firebase_functions_1.logger.info(`[Capability] Computing capabilities with ${windowDays} day window`);
    // Count data
    const resolvedPredictions = await countBrierResults(since);
    const resolvedMarkets = await countResolvedMarkets(since);
    firebase_functions_1.logger.info(`[Capability] Found ${resolvedPredictions} predictions, ${resolvedMarkets} markets`);
    // Get latest calibration
    const calibrationReport = await (0, calibration_1.loadLatestCalibration)();
    const ece = (_b = calibrationReport === null || calibrationReport === void 0 ? void 0 : calibrationReport.ece) !== null && _b !== void 0 ? _b : null;
    const mce = (_c = calibrationReport === null || calibrationReport === void 0 ? void 0 : calibrationReport.mce) !== null && _c !== void 0 ? _c : null;
    // Count stable weeks
    const stableWeeks = await countStableWeeks(thresholds.maxECEForAdvanced);
    firebase_functions_1.logger.info(`[Capability] ECE: ${(_d = ece === null || ece === void 0 ? void 0 : ece.toFixed(4)) !== null && _d !== void 0 ? _d : 'N/A'}, stable weeks: ${stableWeeks}`);
    // Compute readiness
    const readiness = computeReadiness(resolvedPredictions, ece, stableWeeks, thresholds);
    firebase_functions_1.logger.info(`[Capability] Readiness: smoothing=${readiness.allowSmoothing}, regime=${readiness.allowRegimeDetection}, sim=${readiness.allowSimulationBounds}, neural=${readiness.allowNeuralFlags}`);
    // Build snapshot
    const capabilities = {
        schemaVersion: 1,
        computedAt: Date.now(),
        resolvedPredictions,
        resolvedMarkets,
        windowDays,
        calibration: {
            ece,
            mce,
            stableWeeks,
        },
        readiness,
        thresholds,
    };
    return capabilities;
}
// ============================================================
// STORAGE
// ============================================================
/**
 * Store capabilities snapshot to Firebase.
 */
async function storeCapabilities(capabilities) {
    const db = admin.database();
    // Store latest
    await db.ref('system/forecast_capabilities/latest').set(capabilities);
    firebase_functions_1.logger.info('[Capability] Stored latest capabilities');
    // Append to history
    const historyRef = db.ref('system/forecast_capabilities/history');
    await historyRef.push(Object.assign(Object.assign({}, capabilities), { archivedAt: Date.now() }));
    // Prune old history
    await pruneHistory(historyRef, MAX_HISTORY_ENTRIES);
}
/**
 * Load latest capabilities snapshot.
 */
async function loadLatestCapabilities() {
    const db = admin.database();
    const snapshot = await db.ref('system/forecast_capabilities/latest').once('value');
    const data = snapshot.val();
    if (!data || !(0, types_1.isForecastCapabilitiesV1)(data)) {
        return null;
    }
    return data;
}
/**
 * Prune history to keep only the most recent entries.
 */
async function pruneHistory(historyRef, maxEntries) {
    try {
        const snapshot = await historyRef.orderByChild('archivedAt').once('value');
        const history = snapshot.val();
        if (!history)
            return;
        const keys = Object.keys(history);
        if (keys.length <= maxEntries)
            return;
        // Sort by archivedAt and delete oldest
        const sorted = keys
            .map(k => ({ key: k, archivedAt: history[k].archivedAt || 0 }))
            .sort((a, b) => a.archivedAt - b.archivedAt);
        const toDelete = sorted.slice(0, keys.length - maxEntries);
        const updates = {};
        for (const entry of toDelete) {
            updates[entry.key] = null;
        }
        await historyRef.update(updates);
        firebase_functions_1.logger.info(`[Capability] Pruned ${toDelete.length} old history entries`);
    }
    catch (error) {
        firebase_functions_1.logger.warn(`[Capability] Failed to prune history: ${error.message}`);
    }
}
// ============================================================
// HELPER FUNCTIONS
// ============================================================
/**
 * Check if a specific feature is enabled.
 */
function isFeatureEnabled(capabilities, feature) {
    return capabilities.readiness[feature];
}
/**
 * Get human-readable status for capabilities.
 */
function getCapabilityStatus(capabilities) {
    const readiness = capabilities.readiness;
    const features = Object.keys(readiness);
    const enabledCount = features.filter(f => readiness[f]).length;
    const totalFeatures = features.length;
    let overall;
    let summary;
    if (enabledCount >= 4) {
        overall = 'mature';
        summary = `System is mature with ${enabledCount}/${totalFeatures} features enabled`;
    }
    else if (enabledCount >= 2) {
        overall = 'growing';
        summary = `System is growing with ${enabledCount}/${totalFeatures} features enabled`;
    }
    else {
        overall = 'nascent';
        summary = `System is nascent with ${enabledCount}/${totalFeatures} features enabled. Need more resolved predictions.`;
    }
    return {
        overall,
        enabledCount,
        totalFeatures,
        summary,
    };
}
/**
 * Get requirements for enabling a specific feature.
 */
function getFeatureRequirements(feature, current) {
    const readiness = current.readiness;
    const isEnabled = readiness[feature];
    const requirements = [];
    let progress = '';
    switch (feature) {
        case 'allowSmoothing':
            requirements.push(`Need ${types_1.FEATURE_THRESHOLDS.smoothing.minPredictions}+ predictions`);
            progress = `${current.resolvedPredictions}/${types_1.FEATURE_THRESHOLDS.smoothing.minPredictions} predictions`;
            break;
        case 'allowRegimeDetection':
            requirements.push(`Need ${types_1.FEATURE_THRESHOLDS.regimeDetection.minPredictions}+ predictions`);
            requirements.push(`Need ECE ≤ ${(types_1.FEATURE_THRESHOLDS.regimeDetection.maxECE * 100).toFixed(0)}%`);
            progress = `${current.resolvedPredictions}/${types_1.FEATURE_THRESHOLDS.regimeDetection.minPredictions} predictions, ECE: ${current.calibration.ece !== null ? (current.calibration.ece * 100).toFixed(1) + '%' : 'N/A'}`;
            break;
        case 'allowSimulationBounds':
            requirements.push(`Need ${types_1.FEATURE_THRESHOLDS.simulationBounds.minPredictions}+ predictions`);
            requirements.push(`Need ECE ≤ ${(types_1.FEATURE_THRESHOLDS.simulationBounds.maxECE * 100).toFixed(0)}%`);
            progress = `${current.resolvedPredictions}/${types_1.FEATURE_THRESHOLDS.simulationBounds.minPredictions} predictions, ECE: ${current.calibration.ece !== null ? (current.calibration.ece * 100).toFixed(1) + '%' : 'N/A'}`;
            break;
        case 'allowNeuralFlags':
            requirements.push(`Need ${types_1.FEATURE_THRESHOLDS.neuralFlags.minPredictions}+ predictions`);
            requirements.push(`Need ECE ≤ ${(types_1.FEATURE_THRESHOLDS.neuralFlags.maxECE * 100).toFixed(0)}%`);
            progress = `${current.resolvedPredictions}/${types_1.FEATURE_THRESHOLDS.neuralFlags.minPredictions} predictions, ECE: ${current.calibration.ece !== null ? (current.calibration.ece * 100).toFixed(1) + '%' : 'N/A'}`;
            break;
        case 'allowCalibrationCorrection':
            requirements.push('Feature not yet implemented');
            progress = 'Coming in future release';
            break;
    }
    return { isEnabled, requirements, progress };
}
//# sourceMappingURL=capability.js.map