"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduledWireIngestion = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const context_1 = require("../context");
const runners_1 = require("../runners");
/**
 * Wire Services (AP) - 6 AM UTC
 * Highest reliability, most time-sensitive
 * Uses LIST ingestion (not RSS) because RSS feeds are blocked/unreliable
 * Note: Reuters blocked, AFP disabled public access - AP is primary wire
 */
exports.scheduledWireIngestion = (0, scheduler_1.onSchedule)({ schedule: '0 6 * * *', timeZone: 'UTC', memory: '1GiB', timeoutSeconds: 300 }, async () => {
    context_1.logger.info('[Scheduled:Wire] Starting wire services ingestion...');
    // AP is primary wire (Reuters blocked, AFP disabled public access)
    const wireSources = ['apnews.com'];
    const results = [];
    for (const source of wireSources) {
        try {
            // Use LIST ingestion (not RSS) - feeds are blocked/unreliable
            const run = await (0, runners_1.ingestFromList)(source, 15); // Higher limit since single source
            results.push({ source, ingested: run.stats.articlesIngested, words: run.stats.totalWordsIngested });
            await (0, context_1.sleep)(3000);
        }
        catch (error) {
            context_1.logger.error(`[Scheduled:Wire] ${source} failed:`, error.message);
        }
    }
    const total = results.reduce((sum, r) => sum + r.ingested, 0);
    context_1.logger.info(`[Scheduled:Wire] Complete: ${total} articles from ${wireSources.length} sources`);
    // Store run summary
    const db = (0, context_1.getDb)();
    await db.ref(`ingestion_runs/scheduled/wire/${new Date().toISOString().split('T')[0]}`).set({
        completedAt: Date.now(),
        category: 'wire',
        results
    });
    // HEARTBEAT: For Pi auditing
    await db.ref('system/ingestion/lastRunByCategory/wire').set({
        timestamp: Date.now(),
        articlesIngested: total,
        status: total > 0 ? 'success' : 'empty',
        expectedIntervalHours: 24,
        staleAfterMs: 28 * 60 * 60 * 1000, // 28 hours (24h + 4h buffer)
        lastError: null
    });
});
//# sourceMappingURL=scheduledWireIngestion.js.map