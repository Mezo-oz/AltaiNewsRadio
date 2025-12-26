"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ingestFromTelegram = ingestFromTelegram;
const context_1 = require("../context");
const telegramRegistry_1 = require("../sources/telegramRegistry");
const extractTelegram_1 = require("../extraction/extractTelegram");
const logging_1 = require("../shared/logging");
const storeArticle_1 = require("../storage/storeArticle");
/**
 * Ingest from Telegram channels (WEB SCRAPING - SECONDARY)
 *
 * ⚠️ NOT FOR PRODUCTION USE
 * Production uses MTProto via scheduledTelegramIngestion + scheduledMtprotoIngestion
 *
 * This function is retained for:
 * - Manual testing
 * - Preview/thumbnail extraction
 * - Debugging
 */
async function ingestFromTelegram(channels) {
    const channelList = channels || Object.keys(telegramRegistry_1.TELEGRAM_CHANNELS);
    const runId = `telegram-${Date.now()}`;
    const run = {
        id: runId,
        startedAt: Date.now(),
        source: 'Telegram',
        category: 'telegram',
        trigger: 'manual',
        stats: {
            articlesFoundTotal: 0,
            articlesPlanned: 0, // For Telegram, planned = found (we process all)
            articlesIngested: 0,
            articlesDuplicate: 0,
            articlesFailedExtraction: 0,
            totalWordsIngested: 0,
            coverageRatio: 0
        },
        byRegion: {},
        articles: [],
        errors: []
    };
    context_1.logger.info(`[Ingest] Starting Telegram ingestion: ${channelList.length} channels`);
    for (const username of channelList) {
        try {
            const messages = await (0, extractTelegram_1.extractTelegramChannel)(username);
            run.stats.articlesFoundTotal += messages.length;
            run.stats.articlesPlanned += messages.length; // Telegram: we process all found
            for (const article of messages) {
                const storeResult = await (0, storeArticle_1.storeArticle)(article);
                if (storeResult.stored) {
                    run.stats.articlesIngested++;
                    run.stats.totalWordsIngested += article.wordCount;
                    run.articles.push({ url: article.url, status: 'ingested', wordCount: article.wordCount });
                    // Track by region
                    for (const region of article.regions) {
                        run.byRegion[region] = (run.byRegion[region] || 0) + 1;
                    }
                }
                else {
                    run.stats.articlesDuplicate++;
                    run.articles.push({ url: article.url, status: 'duplicate', skipReason: storeResult.reason });
                }
            }
            await (0, context_1.sleep)(2000);
        }
        catch (error) {
            run.errors.push(`${username}: ${error.message}`);
        }
    }
    // Calculate coverage ratio
    run.stats.coverageRatio = run.stats.articlesPlanned > 0
        ? run.stats.articlesIngested / run.stats.articlesPlanned
        : 0;
    run.completedAt = Date.now();
    await (0, logging_1.logIngestionRun)(run);
    context_1.logger.info(`[Ingest] Completed Telegram: ${run.stats.articlesIngested}/${run.stats.articlesPlanned} messages, ${Math.round(run.stats.coverageRatio * 100)}% coverage, ${run.stats.totalWordsIngested} words`);
    return run;
}
//# sourceMappingURL=ingestFromTelegram.js.map