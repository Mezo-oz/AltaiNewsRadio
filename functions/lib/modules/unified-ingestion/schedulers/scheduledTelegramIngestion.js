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
 *
 * CRITICAL: Uses getTelegramTarget() to get REAL Telegram identifiers.
 * Object keys are NEVER sent to MTProto.
 */
exports.scheduledTelegramIngestion = (0, scheduler_1.onSchedule)({ schedule: '*/15 * * * *', timeZone: 'UTC', memory: '512MiB', timeoutSeconds: 120 }, async () => {
    context_1.logger.info('[Scheduled:Telegram] Enqueuing MTProto requests (PRIMARY path)…');
    const db = (0, context_1.getDb)();
    const sourceKeys = Object.keys(telegram_sources_1.TELEGRAM_SOURCES);
    // ════════════════════════════════════════════════════════════════════════
    // DIAGNOSTIC LOGGING
    // ════════════════════════════════════════════════════════════════════════
    const targets = sourceKeys.map(key => {
        const config = telegram_sources_1.TELEGRAM_SOURCES[key];
        return (0, telegram_sources_1.getTelegramTarget)(config);
    });
    context_1.logger.info('[Scheduled:Telegram] Channel registry loaded', {
        totalSources: sourceKeys.length,
        sampleKeys: sourceKeys.slice(0, 5),
        sampleTargets: targets.slice(0, 5),
        tier1Count: sourceKeys.filter(k => { var _a; return ((_a = telegram_sources_1.TELEGRAM_SOURCES[k]) === null || _a === void 0 ? void 0 : _a.tier) === 1; }).length,
        tier2Count: sourceKeys.filter(k => { var _a; return ((_a = telegram_sources_1.TELEGRAM_SOURCES[k]) === null || _a === void 0 ? void 0 : _a.tier) === 2; }).length,
        tier3Count: sourceKeys.filter(k => { var _a; return ((_a = telegram_sources_1.TELEGRAM_SOURCES[k]) === null || _a === void 0 ? void 0 : _a.tier) === 3; }).length
    });
    if (sourceKeys.length === 0) {
        context_1.logger.error('[Scheduled:Telegram] CRITICAL: No sources in TELEGRAM_SOURCES registry!');
        await db.ref('system/ingestion/lastRunByCategory/telegram').set({
            timestamp: Date.now(),
            channelsEnqueued: 0,
            status: 'failed',
            lastError: 'No sources in TELEGRAM_SOURCES registry'
        });
        return;
    }
    let enqueued = 0;
    let skipped = 0;
    try {
        for (const sourceKey of sourceKeys) {
            const config = telegram_sources_1.TELEGRAM_SOURCES[sourceKey];
            const tier = tierToNumber(config === null || config === void 0 ? void 0 : config.tier);
            // Get the REAL Telegram identifier (telegramId or telegramUsername)
            const target = (0, telegram_sources_1.getTelegramTarget)(config);
            if (!target) {
                context_1.logger.error(`[Scheduled:Telegram] No valid Telegram identifier for source '${sourceKey}'`);
                skipped++;
                continue;
            }
            // Log the mapping for debugging
            context_1.logger.debug(`[Scheduled:Telegram] Mapping: ${sourceKey} -> ${target}`);
            try {
                // Pass both sourceKey (internal) and target (Telegram identifier)
                await (0, mtproto_1.requestMtprotoIngestion)(sourceKey, String(target), tier, 'scheduled_primary');
                enqueued++;
            }
            catch (error) {
                context_1.logger.warn(`[Scheduled:Telegram] Failed to enqueue ${sourceKey} (${target}): ${error.message}`);
                skipped++;
            }
        }
        context_1.logger.info(`[Scheduled:Telegram] Enqueued ${enqueued}/${sourceKeys.length} channels`);
        await db.ref(`ingestion_runs/scheduled/telegram/${new Date().toISOString().split('T')[0]}`).set({
            completedAt: Date.now(),
            category: 'telegram',
            method: 'mtproto_primary',
            channelsEnqueued: enqueued,
            channelsSkipped: skipped,
            totalChannels: sourceKeys.length
        });
        // HEARTBEAT
        await db.ref('system/ingestion/lastRunByCategory/telegram').set({
            timestamp: Date.now(),
            channelsEnqueued: enqueued,
            channelsSkipped: skipped,
            totalChannels: sourceKeys.length,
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