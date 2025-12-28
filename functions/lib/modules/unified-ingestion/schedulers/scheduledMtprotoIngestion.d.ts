/**
 * Scheduled MTProto snapshot processing - CANONICAL INGESTION
 *
 * This is the PRIMARY ingestion executor for Telegram.
 * Runs every 10 minutes to:
 * 1. Expire stale requests (>30 min pending)
 * 2. Ingest completed snapshots from Pi
 *
 * MTProto is PRIMARY - Pi fetches based on scheduled requests.
 */
export declare const scheduledMtprotoIngestion: import("firebase-functions/v2/scheduler").ScheduleFunction;
//# sourceMappingURL=scheduledMtprotoIngestion.d.ts.map