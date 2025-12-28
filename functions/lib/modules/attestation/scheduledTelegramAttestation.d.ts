/**
 * Daily Telegram Attestation
 *
 * Runs AFTER all Telegram ingestion + health checks.
 * Writes one immutable attestation per day proving liveness.
 *
 * Schedule: 08:05 UTC
 */
export declare const scheduledTelegramAttestation: import("firebase-functions/v2/scheduler").ScheduleFunction;
//# sourceMappingURL=scheduledTelegramAttestation.d.ts.map