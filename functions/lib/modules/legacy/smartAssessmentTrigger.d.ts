/**
 * Smart Assessment Trigger
 *
 * Intelligently triggers deep assessments only when needed:
 * - New high-significance OSINT arrives
 * - Market divergence exceeds threshold
 * - Assessment is stale (>24h for high-volume markets)
 * - Polymarket price moved significantly
 *
 * Add to: functions/src/modules/smartAssessmentTrigger.ts
 */
/**
 * Hourly scan - check for price moves and divergence
 * Runs every hour, checks high-volume markets
 */
export declare const smartTriggerHourly: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Daily scan - check for staleness and new OSINT
 * Runs once per day, comprehensive check
 */
export declare const smartTriggerDaily: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Call this from your OSINT ingestion when high-significance intel arrives
 */
export declare function onHighSignificanceOsint(db: any, region: string, osintPacket: any): Promise<void>;
/**
 * HTTP endpoint to manually check and trigger assessments
 */
export declare const smartTriggerNow: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get trigger status and queue
 */
export declare const getSmartTriggerStatus: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=smartAssessmentTrigger.d.ts.map