"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduledMtprotoIngestion = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const context_1 = require("../context");
const telegramAttestation_1 = require("../../attestation/telegramAttestation");
const mtproto_1 = require("../mtproto");
// NOTE:
// Telegram ingestion is handled via telegram-primary (MTProto relay).
// Unified Telegram ingestion is intentionally disabled.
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
exports.scheduledMtprotoIngestion = (0, scheduler_1.onSchedule)({ schedule: '*/10 * * * *', timeZone: 'UTC', memory: '1GiB', timeoutSeconds: 180 }, async () => {
    context_1.logger.info('[Scheduled:MTProto] Processing snapshots (PRIMARY ingestion path)...');
    try {
        const { ingested, errors, expired, curated } = await (0, mtproto_1.ingestMtprotoSnapshots)();
        context_1.logger.info(`[Scheduled:MTProto] Complete: ${ingested} articles (${curated} curated), ${expired} expired requests`);
        const db = (0, context_1.getDb)();
        await db.ref('system/ingestion/lastRunByCategory/telegram_mtproto').set({
            timestamp: Date.now(),
            articlesIngested: ingested,
            curatedIngested: curated,
            errors,
            expiredRequests: expired,
            method: 'mtproto_primary',
            status: errors === 0 ? 'success' : 'partial',
            expectedIntervalHours: 0.17,
            staleAfterMs: 20 * 60 * 1000
        });
        await (0, telegramAttestation_1.writeTelegramDailyAttestation)();
    }
    catch (error) {
        context_1.logger.error('[Scheduled:MTProto] Failed:', error.message);
        const db = (0, context_1.getDb)();
        await db.ref('system/ingestion/lastRunByCategory/telegram_mtproto').set({
            timestamp: Date.now(),
            articlesIngested: 0,
            status: 'failed',
            lastError: error.message
        });
    }
});
//# sourceMappingURL=scheduledMtprotoIngestion.js.map