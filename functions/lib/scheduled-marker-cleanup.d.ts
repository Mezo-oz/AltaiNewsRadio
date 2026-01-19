/**
 * SCHEDULED MARKER CLEANUP
 *
 * Runs daily to delete markers older than 7 days from RTDB /features.
 * This enforces the same TTL concept used client-side in useMarkers.ts.
 *
 * Schedule: Every day at 00:00 UTC
 *
 * @module functions/scheduled-marker-cleanup
 */
/**
 * Daily cleanup of expired markers from RTDB /features
 * Runs at midnight UTC every day
 */
export declare const scheduledMarkerCleanup: import("firebase-functions/v2/scheduler").ScheduleFunction;
//# sourceMappingURL=scheduled-marker-cleanup.d.ts.map