/**
 * Daily Telegram Attestation
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 DISABLED: Non-authoritative attestation writer
 * ═══════════════════════════════════════════════════════════════════════════════
 * This scheduled function still runs but the write is disabled in
 * telegramAttestation.ts. The RPi MTProto pipeline is authoritative
 * for Telegram ingestion; this Cloud Function cannot produce accurate metrics.
 *
 * Telegram health is visible via heartbeats only until a proper
 * RPi-driven delta attestation is implemented.
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Runs AFTER all Telegram ingestion + health checks.
 * (Would write one immutable attestation per day proving liveness.)
 *
 * Schedule: 08:05 UTC
 */
export declare const scheduledTelegramAttestation: import("firebase-functions/v2/scheduler").ScheduleFunction;
//# sourceMappingURL=scheduledTelegramAttestation.d.ts.map