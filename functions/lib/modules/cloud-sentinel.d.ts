/**
 * Cloud Sentinel - Backup Pipeline Watchdog
 *
 * A Firebase-hosted backup to the Pi-based Sentinel.
 * Monitors receipts and sends Discord alerts for violations.
 *
 * This provides redundancy: if the Pi goes down, this will alert.
 * If Firebase goes down, the Pi sentinel will alert.
 *
 * Add to: functions/src/modules/cloud-sentinel.ts
 */
/**
 * Run sentinel checks every 15 minutes
 */
export declare const cloudSentinelCheck: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Manual trigger for testing
 */
export declare const triggerSentinelCheck: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get sentinel status
 */
export declare const getSentinelStatus: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=cloud-sentinel.d.ts.map