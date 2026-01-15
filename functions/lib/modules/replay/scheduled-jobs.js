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
Object.defineProperty(exports, "__esModule", { value: true });
exports.weeklyEvaluation = exports.aggregateDailyMetrics = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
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
//# sourceMappingURL=scheduled-jobs.js.map