/**
 * Scheduled Ingestion with Failure Alerting (HARDENED)
 *
 * Includes:
 * ✅ Minimum text length gate
 * ✅ Heartbeat/lastSuccess tracking
 * ✅ Discord alerts on failure
 * ✅ Health checks every 6 hours
 *
 * Add to: functions/src/modules/scheduled-ingestion.ts
 */
export declare const dailyISWIngestion: import("firebase-functions/v2/scheduler").ScheduleFunction;
export declare const systemHealthCheck: import("firebase-functions/v2/scheduler").ScheduleFunction;
export declare const triggerIngestion: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=scheduled-ingestion.d.ts.map