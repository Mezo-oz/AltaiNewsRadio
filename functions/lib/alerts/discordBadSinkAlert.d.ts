/**
 * Discord-Only Bad Sink Alert (Scheduled Sentinel)
 *
 * MEMORY-SAFE: Uses iterator-based RTDB access only.
 * NO snap.val() on large trees. NO JSON materialization.
 *
 * Runs every 30 minutes. Sends Discord alert ONLY if issues detected.
 * Silence is success. Noise means action.
 *
 * @version 1.0.0
 */
/**
 * Scheduled Bad Sink Alert
 *
 * Runs every 30 minutes.
 * Sends Discord alert ONLY if issues detected.
 * Respects 60-minute cooldown between alerts.
 *
 * Silence is success. Noise means action.
 */
export declare const scheduledBadSinkAlert: import("firebase-functions/v2/scheduler").ScheduleFunction;
//# sourceMappingURL=discordBadSinkAlert.d.ts.map