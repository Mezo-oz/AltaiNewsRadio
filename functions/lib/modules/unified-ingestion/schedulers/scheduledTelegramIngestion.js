"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduledTelegramIngestion = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const context_1 = require("../context");
const telegramRegistry_1 = require("../sources/telegramRegistry");
const telegramRegistry_2 = require("../sources/telegramRegistry");
const mtproto_1 = require("../mtproto");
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
 * Telegram Channels - MTProto PRIMARY
 *
 * This scheduler enqueues MTProto requests for ALL registered channels.
 * MTProto is the PRIMARY ingestion path.
 * Web scraping is NOT used as the primary path.
 */
exports.scheduledTelegramIngestion = (0, scheduler_1.onSchedule)({ schedule: '*/15 * * * *', timeZone: 'UTC', memory: '512MiB', timeoutSeconds: 120 }, async () => {
    context_1.logger.info('[Scheduled:Telegram] Enqueuing MTProto requests for all channels (PRIMARY path)...');
    const db = (0, context_1.getDb)();
    const channelList = Object.keys(telegramRegistry_1.TELEGRAM_CHANNELS);
    let enqueued = 0;
    let skipped = 0;
    try {
        for (const channel of channelList) {
            const sourceConfig = (0, telegramRegistry_2.getTelegramSourceConfig)(channel);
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
        context_1.logger.info(`[Scheduled:Telegram] Enqueued ${enqueued} channels, skipped ${skipped} (rate limited)`);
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
        context_1.logger.error('[Scheduled:Telegram] Failed:', error.message);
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