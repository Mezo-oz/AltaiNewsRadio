/**
 * ASSESSMENT SCHEDULER
 *
 * FIX #6: Cost ceiling with persistent cursor.
 * Market count doubling does not double hourly cost.
 *
 * @version 1.1.0
 */
import * as functions from 'firebase-functions/v1';
/**
 * Run assessments for next batch of markets.
 * Uses cursor for deterministic pagination.
 * Runs every hour.
 */
export declare const runScheduledAssessments: functions.CloudFunction<unknown>;
/**
 * Generate daily integrity snapshot and send alerts.
 * Runs daily at midnight UTC.
 */
export declare const runDailySnapshot: functions.CloudFunction<unknown>;
/**
 * Retry assessments that were skipped but are now retryable.
 * Runs every 6 hours.
 */
export declare const retrySkippedAssessments: functions.CloudFunction<unknown>;
export declare const resetSchedulerCursor: functions.HttpsFunction & functions.Runnable<any>;
export declare const getSchedulerStatus: functions.HttpsFunction & functions.Runnable<any>;
//# sourceMappingURL=assessment-scheduler.d.ts.map