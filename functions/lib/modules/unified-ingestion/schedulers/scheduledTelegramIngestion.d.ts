/**
 * Telegram Channels — MTProto PRIMARY
 *
 * Enqueues MTProto requests for ALL registered Telegram channels.
 * This is the ONLY active Telegram ingestion scheduler.
 *
 * CRITICAL: Uses getTelegramTarget() to get REAL Telegram identifiers.
 * Object keys are NEVER sent to MTProto.
 */
export declare const scheduledTelegramIngestion: import("firebase-functions/v2/scheduler").ScheduleFunction;
//# sourceMappingURL=scheduledTelegramIngestion.d.ts.map