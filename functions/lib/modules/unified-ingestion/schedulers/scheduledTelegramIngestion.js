"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduledTelegramIngestion = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const context_1 = require("../context");
const mtproto_1 = require("../mtproto");
// ✅ PRIMARY Telegram source of truth
const telegram_sources_1 = require("../../telegram-sources");
// NOTE:
// Telegram ingestion is handled via telegram-primary (MTProto relay).
// Unified Telegram ingestion is intentionally disabled.
/**
 * Convert tier string to number
 */
function tierToNumber(tier) {
    if (typeof tier === 'number')
        return tier;
    if (tier === 'tier1')
        return 1;
    if (tier === 'tier2')
        return 2;
    if (tier === 'tier3')
        return 3;
    return 2; // default
}
/**
 * Telegram Channels — MTProto PRIMARY
 *
 * Enqueues MTProto requests for ALL registered Telegram channels.
 * This is the ONLY active Telegram ingestion scheduler.
 */
exports.scheduledTelegramIngestion = (0, scheduler_1.onSchedule)({ schedule: '*/15 * * * *', timeZone: 'UTC', memory: '512MiB', timeoutSeconds: 120 }, async () => {
    context_1.logger.info('[Scheduled:Telegram] Enqueuing MTProto requests (PRIMARY path)…');
    const db = (0, context_1.getDb)();
    const channelList = Object.keys(telegram_sources_1.TELEGRAM_SOURCES);
    let enqueued = 0;
    let skipped = 0;
    try {
        for (const channel of channelList) {
            const sourceConfig = telegram_sources_1.TELEGRAM_SOURCES[channel];
            const tier = tierToNumber(sourceConfig === null || sourceConfig === void 0 ? void 0 : sourceConfig.tier);
            try {
                await (0, mtproto_1.requestMtprotoIngestion)(channel, tier, 'scheduled_primary');
                enqueued++;
            }
            catch (error) {
                context_1.logger.warn(`[Scheduled:Telegram] Failed to enqueue ${channel}: ${error.message}`);
                skipped++;
            }
        }
        context_1.logger.info(`[Scheduled:Telegram] Enqueued ${enqueued}/${channelList.length} channels`);
        await db.ref(`ingestion_runs/scheduled/telegram/${new Date().toISOString().split('T')[0]}`).set({
            completedAt: Date.now(),
            category: 'telegram',
            method: 'mtproto_primary',
            channelsEnqueued: enqueued,
            channelsSkipped: skipped,
            totalChannels: channelList.length
        });
        // HEARTBEAT
        await db.ref('system/ingestion/lastRunByCategory/telegram').set({
            timestamp: Date.now(),
            channelsEnqueued: enqueued,
            channelsSkipped: skipped,
            totalChannels: channelList.length,
            method: 'mtproto_primary',
            status: enqueued > 0 ? 'success' : 'rate_limited',
            expectedIntervalHours: 0.25,
            staleAfterMs: 30 * 60 * 1000,
            lastError: null
        });
    }
    catch (error) {
        context_1.logger.error('[Scheduled:Telegram] Fatal failure:', error.message);
        await db.ref('system/ingestion/lastRunByCategory/telegram').set({
            timestamp: Date.now(),
            channelsEnqueued: 0,
            status: 'failed',
            expectedIntervalHours: 0.25,
            staleAfterMs: 30 * 60 * 1000,
            lastError: error.message
        });
    }
});
//# sourceMappingURL=scheduledTelegramIngestion.js.map