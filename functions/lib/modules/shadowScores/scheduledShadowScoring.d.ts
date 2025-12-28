/**
 * Scheduled Shadow Scoring (V1.1)
 *
 * Daily job that:
 * 1. Scores all unscored resolved markets
 * 2. Recomputes calibration buckets
 *
 * INVARIANT: This is shadow scoring - READ-ONLY, no feedback to beliefs.
 * Runs daily at 6 AM UTC (after resolution poll has had time to run).
 */
/**
 * Scheduled shadow scoring - runs daily at 6 AM UTC
 */
export declare const scheduledShadowScoring: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Manual trigger for shadow scoring (admin only)
 */
export declare const runShadowScoringManual: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get shadow scoring status and calibration summary
 */
export declare const getShadowScoringStatus: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=scheduledShadowScoring.d.ts.map