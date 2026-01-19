"use strict";
/**
 * REPLAY MODULE - SCHEDULED JOBS
 *
 * Firebase scheduled functions for:
 * - Daily drift metrics aggregation
 * - Periodic evaluation runs
 *
 * SAFETY: These jobs are READ-ONLY with respect to:
 * - Decision logic
 * - Model parameters
 * - Base rates
 * - Canonical assessment paths
 *
 * All outputs go to /metrics/ paths.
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
exports.triggerDailyMetrics = exports.testRecordRun = exports.weeklyEvaluation = exports.aggregateDailyMetrics = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const drift_monitor_1 = require("./drift-monitor");
const evaluation_1 = require("./evaluation");
/**
 * Aggregate daily drift metrics.
 *
 * Runs daily at 1:00 AM UTC.
 * Aggregates all assessment runs from the previous day into /metrics/daily/{date}.
 */
exports.aggregateDailyMetrics = (0, scheduler_1.onSchedule)({
    schedule: '0 1 * * *', // 1:00 AM UTC daily
    timeZone: 'UTC',
    memory: '512MiB',
    timeoutSeconds: 120,
}, async () => {
    // Compute for yesterday
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const date = yesterday.toISOString().split('T')[0];
    firebase_functions_1.logger.info('[ScheduledJob] Starting daily metrics aggregation', { date });
    try {
        const metrics = await (0, drift_monitor_1.computeDailyMetrics)(date);
        firebase_functions_1.logger.info('[ScheduledJob] Daily metrics aggregation complete', {
            date,
            runCount: metrics.runCount,
            meanDelta: metrics.meanDelta,
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[ScheduledJob] Daily metrics aggregation failed', {
            date,
            error: error instanceof Error ? error.message : String(error),
        });
        throw error;
    }
});
/**
 * Run weekly evaluation.
 *
 * Runs every Sunday at 2:00 AM UTC.
 * Computes Brier scores and calibration for all resolved markets.
 */
exports.weeklyEvaluation = (0, scheduler_1.onSchedule)({
    schedule: '0 2 * * 0', // 2:00 AM UTC on Sundays
    timeZone: 'UTC',
    memory: '1GiB',
    timeoutSeconds: 300,
}, async () => {
    const date = new Date().toISOString().split('T')[0];
    firebase_functions_1.logger.info('[ScheduledJob] Starting weekly evaluation', { date });
    try {
        const metrics = await (0, evaluation_1.runEvaluation)(date);
        firebase_functions_1.logger.info('[ScheduledJob] Weekly evaluation complete', {
            date,
            brierScore: metrics.overallBrierScore,
            marketCount: metrics.resolvedMarketCount,
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[ScheduledJob] Weekly evaluation failed', {
            date,
            error: error instanceof Error ? error.message : String(error),
        });
        throw error;
    }
});
/**
 * Manual HTTP trigger to test daily metrics aggregation.
 *
 * GET /triggerDailyMetrics?date=2026-01-15
 *
 * If no date is provided, defaults to yesterday.
 */
/**
 * Test endpoint to verify recordAssessmentRun is working.
 *
 * GET /testRecordRun
 *
 * Creates a synthetic run record to verify the drift monitoring pipeline.
 */
exports.testRecordRun = (0, https_1.onRequest)({
    memory: '256MiB',
    timeoutSeconds: 30,
}, async (req, res) => {
    const { recordAssessmentRun } = await Promise.resolve().then(() => __importStar(require('./drift-monitor')));
    try {
        const runId = await recordAssessmentRun({
            marketId: 'test-market-' + Date.now(),
            region: 'test',
            baseRate: 50,
            delta: 5,
            finalProb: 55,
            confidence: 'medium',
            evidenceCount: 10,
            tierCounts: { tier1: 5, tier2: 3, tier3: 2 },
            ragStats: { enabled: false, contextCount: 0, retrievalTimeMs: 0 },
        });
        res.status(200).json({
            success: true,
            runId,
            message: 'Test run recorded successfully',
            writtenTo: `runs/${runId}`,
        });
    }
    catch (error) {
        res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : String(error),
        });
    }
});
exports.triggerDailyMetrics = (0, https_1.onRequest)({
    memory: '512MiB',
    timeoutSeconds: 120,
}, async (req, res) => {
    // Get date from query param or default to yesterday
    let date = req.query.date;
    if (!date) {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        date = yesterday.toISOString().split('T')[0];
    }
    // Validate date format
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD.' });
        return;
    }
    firebase_functions_1.logger.info('[ManualTrigger] Starting daily metrics aggregation', { date });
    try {
        const metrics = await (0, drift_monitor_1.computeDailyMetrics)(date);
        firebase_functions_1.logger.info('[ManualTrigger] Daily metrics aggregation complete', {
            date,
            runCount: metrics.runCount,
            meanDelta: metrics.meanDelta,
        });
        res.status(200).json({
            success: true,
            date,
            metrics,
            writtenTo: `metrics/daily/${date}`,
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[ManualTrigger] Daily metrics aggregation failed', {
            date,
            error: error instanceof Error ? error.message : String(error),
        });
        res.status(500).json({
            success: false,
            date,
            error: error instanceof Error ? error.message : String(error),
        });
    }
});
//# sourceMappingURL=scheduled-jobs.js.map