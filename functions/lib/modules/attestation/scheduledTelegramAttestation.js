"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduledTelegramAttestation = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firebase_functions_1 = require("firebase-functions");
const telegramAttestation_1 = require("./telegramAttestation");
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
exports.scheduledTelegramAttestation = (0, scheduler_1.onSchedule)({
    schedule: '5 8 * * *',
    timeZone: 'UTC',
    memory: '256MiB',
    timeoutSeconds: 60
}, async () => {
    firebase_functions_1.logger.info('[Attestation:Telegram] Daily attestation starting…');
    try {
        await (0, telegramAttestation_1.writeTelegramDailyAttestation)();
        firebase_functions_1.logger.info('[Attestation:Telegram] Daily attestation complete');
    }
    catch (error) {
        firebase_functions_1.logger.error('[Attestation:Telegram] FAILED', {
            message: error.message,
            stack: error.stack
        });
    }
});
//# sourceMappingURL=scheduledTelegramAttestation.js.map