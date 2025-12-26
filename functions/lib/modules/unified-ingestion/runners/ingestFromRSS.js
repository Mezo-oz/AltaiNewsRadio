"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ingestFromRSS = ingestFromRSS;
const context_1 = require("../context");
const sourceRegistry_1 = require("../sources/sourceRegistry");
const extractArticle_1 = require("../extraction/extractArticle");
const logging_1 = require("../shared/logging");
const rss_1 = require("../extraction/rss");
const storeArticle_1 = require("../storage/storeArticle");
const sourceHealth_1 = require("../circuitBreaker/sourceHealth");
const constants_1 = require("../core/constants");
/**
 * Ingest from RSS-based source (Reuters, AP, BBC, etc)
 * Includes circuit breaker protection
 */
async function ingestFromRSS(sourceDomain, limit = 15) {
    const config = sourceRegistry_1.SOURCE_REGISTRY[sourceDomain];
    if (!config || !config.rssUrl) {
        throw new Error(`No RSS config for ${sourceDomain}`);
    }
    // CIRCUIT BREAKER: Check if source is paused
    const pauseCheck = await (0, sourceHealth_1.isSourcePaused)(sourceDomain);
    if (pauseCheck.paused) {
        context_1.logger.warn(`[Ingest] SKIPPED ${config.name}: ${pauseCheck.reason}`);
        return {
            id: `${sourceDomain.replace(/\./g, '-')}-${Date.now()}-paused`,
            startedAt: Date.now(),
            completedAt: Date.now(),
            source: config.name,
            category: config.sourceType === 'wire' ? 'wire' : config.sourceType === 'analysis' ? 'analysis' : 'news',
            trigger: 'manual',
            stats: {
                articlesFoundTotal: 0,
                articlesPlanned: 0,
                articlesIngested: 0,
                articlesDuplicate: 0,
                articlesFailedExtraction: 0,
                totalWordsIngested: 0,
                coverageRatio: 0
            },
            articles: [],
            errors: [`Source paused until ${new Date(pauseCheck.resumesAt).toISOString()}: ${pauseCheck.reason}`]
        };
    }
    // Determine category from sourceType
    const category = config.sourceType === 'wire' ? 'wire' :
        config.sourceType === 'analysis' ? 'analysis' : 'news';
    // Enforce max articles per source
    const effectiveLimit = Math.min(limit, constants_1.CIRCUIT_BREAKER_CONFIG.maxArticlesPerSourcePerRun);
    const sanitizedDomain = sourceDomain.replace(/\./g, '-');
    const runId = `${sanitizedDomain}-${Date.now()}`;
    const run = {
        id: runId,
        startedAt: Date.now(),
        source: config.name,
        category,
        trigger: 'manual',
        stats: {
            articlesFoundTotal: 0,
            articlesPlanned: 0,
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
    context_1.logger.info(`[Ingest] Starting RSS ingestion: ${config.name}`);
    let overallSuccess = false;
    try {
        const rssItems = await (0, rss_1.fetchRSSFeed)(config.rssUrl);
        run.stats.articlesFoundTotal = rssItems.length;
        run.stats.articlesPlanned = Math.min(rssItems.length, effectiveLimit);
        // RSS feed fetched successfully
        overallSuccess = rssItems.length > 0;
        let processed = 0;
        for (const item of rssItems) {
            if (processed >= effectiveLimit)
                break;
            try {
                const article = await (0, extractArticle_1.extractArticle)(item.link, config);
                if (!article) {
                    run.stats.articlesFailedExtraction++;
                    run.articles.push({ url: item.link, status: 'failed', error: 'Extraction failed' });
                    continue;
                }
                const storeResult = await (0, storeArticle_1.storeArticle)(article);
                if (storeResult.stored) {
                    run.stats.articlesIngested++;
                    run.stats.totalWordsIngested += article.wordCount;
                    run.articles.push({ url: item.link, status: 'ingested', wordCount: article.wordCount });
                    // Track by region
                    for (const region of article.regions) {
                        run.byRegion[region] = (run.byRegion[region] || 0) + 1;
                    }
                }
                else {
                    run.stats.articlesDuplicate++;
                    run.articles.push({ url: item.link, status: 'duplicate', skipReason: storeResult.reason });
                }
                processed++;
                await (0, context_1.sleep)(config.delayMs);
            }
            catch (error) {
                run.errors.push(`${item.link}: ${error.message}`);
                run.articles.push({ url: item.link, status: 'failed', error: error.message });
            }
        }
    }
    catch (error) {
        run.errors.push(`RSS fetch failed: ${error.message}`);
        overallSuccess = false;
    }
    // CIRCUIT BREAKER: Record success or failure
    if (overallSuccess && run.stats.articlesIngested > 0) {
        await (0, sourceHealth_1.recordSourceSuccess)(sourceDomain);
    }
    else if (run.stats.articlesFoundTotal === 0) {
        // No items found = potential source issue
        await (0, sourceHealth_1.recordSourceFailure)(sourceDomain, run.errors.join('; ') || 'No articles found');
    }
    // Calculate coverage ratio based on PLANNED, not total
    // (We don't want to fail because RSS has 100 items but we only intended to process 10)
    run.stats.coverageRatio = run.stats.articlesPlanned > 0
        ? run.stats.articlesIngested / run.stats.articlesPlanned
        : 0;
    run.completedAt = Date.now();
    await (0, logging_1.logIngestionRun)(run);
    context_1.logger.info(`[Ingest] Completed ${config.name}: ${run.stats.articlesIngested}/${run.stats.articlesPlanned} planned (${run.stats.articlesFoundTotal} total on feed), ${Math.round(run.stats.coverageRatio * 100)}% coverage, ${run.stats.totalWordsIngested} words`);
    return run;
}
//# sourceMappingURL=ingestFromRSS.js.map