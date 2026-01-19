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
/**
 * Aggregate daily drift metrics.
 *
 * Runs daily at 1:00 AM UTC.
 * Aggregates all assessment runs from the previous day into /metrics/daily/{date}.
 */
export declare const aggregateDailyMetrics: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Run weekly evaluation.
 *
 * Runs every Sunday at 2:00 AM UTC.
 * Computes Brier scores and calibration for all resolved markets.
 */
export declare const weeklyEvaluation: import("firebase-functions/v2/scheduler").ScheduleFunction;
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
export declare const testRecordRun: import("firebase-functions/v2/https").HttpsFunction;
export declare const triggerDailyMetrics: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=scheduled-jobs.d.ts.map