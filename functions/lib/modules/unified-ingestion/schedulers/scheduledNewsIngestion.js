"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduledNewsIngestion = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const context_1 = require("../context");
const runners_1 = require("../runners");
// NOTE:
// Telegram ingestion is handled via telegram-primary (MTProto relay).
// Unified Telegram ingestion is intentionally disabled.
/**
 * News Sources - 6:30 AM UTC
 * Mix of RSS and list-based sources
 */
exports.scheduledNewsIngestion = (0, scheduler_1.onSchedule)({ schedule: '30 6 * * *', timeZone: 'UTC', memory: '2GiB', timeoutSeconds: 540 }, async () => {
    context_1.logger.info('[Scheduled:News] Starting news sources ingestion...');
    // RSS-based sources (Guardian & Axios DISABLED - they block aggressively)
    const rssSources = ['bbc.com', 'aljazeera.com', 'france24.com', 'dw.com', 'kyivindependent.com'];
    // List-based sources
    const listSources = ['npr.org', 'pbs.org', 'politico.eu', 'japantimes.co.jp', 'kyivpost.com'];
    const results = [];
    // Process RSS sources
    for (const source of rssSources) {
        try {
            const run = await (0, runners_1.ingestFromRSS)(source, 6);
            results.push({ source, ingested: run.stats.articlesIngested, words: run.stats.totalWordsIngested });
            await (0, context_1.sleep)(2000);
        }
        catch (error) {
            context_1.logger.error(`[Scheduled:News] ${source} failed:`, error.message);
        }
    }
    // Process list-based sources
    for (const source of listSources) {
        try {
            const run = await (0, runners_1.ingestFromList)(source, 6);
            results.push({ source, ingested: run.stats.articlesIngested, words: run.stats.totalWordsIngested });
            await (0, context_1.sleep)(2000);
        }
        catch (error) {
            context_1.logger.error(`[Scheduled:News] ${source} failed:`, error.message);
        }
    }
    const total = results.reduce((sum, r) => sum + r.ingested, 0);
    context_1.logger.info(`[Scheduled:News] Complete: ${total} articles from ${rssSources.length + listSources.length} sources`);
    const db = (0, context_1.getDb)();
    await db.ref(`ingestion_runs/scheduled/news/${new Date().toISOString().split('T')[0]}`).set({
        completedAt: Date.now(),
        category: 'news',
        results
    });
    // HEARTBEAT: For Pi auditing
    await db.ref('system/ingestion/lastRunByCategory/news').set({
        timestamp: Date.now(),
        articlesIngested: total,
        status: total > 0 ? 'success' : 'empty',
        expectedIntervalHours: 24,
        staleAfterMs: 28 * 60 * 60 * 1000, // 28 hours
        lastError: null
    });
});
//# sourceMappingURL=scheduledNewsIngestion.js.map