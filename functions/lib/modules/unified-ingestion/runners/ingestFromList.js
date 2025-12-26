"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ingestFromList = ingestFromList;
const context_1 = require("../context");
const sourceRegistry_1 = require("../sources/sourceRegistry");
const extractArticle_1 = require("../extraction/extractArticle");
const logging_1 = require("../shared/logging");
const storeArticle_1 = require("../storage/storeArticle");
const sourceHealth_1 = require("../circuitBreaker/sourceHealth");
const constants_1 = require("../core/constants");
const context_2 = require("../context");
const extractArticle_2 = require("../extraction/extractArticle");
/**
 * Ingest from list-based source (ISW, Critical Threats)
 * Includes circuit breaker protection
 */
async function ingestFromList(sourceDomain, limit = 10) {
    const config = sourceRegistry_1.SOURCE_REGISTRY[sourceDomain];
    if (!config || !config.listUrl) {
        throw new Error(`No list config for ${sourceDomain}`);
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
            category: 'analysis',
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
    // Enforce max articles per source
    const effectiveLimit = Math.min(limit, constants_1.CIRCUIT_BREAKER_CONFIG.maxArticlesPerSourcePerRun);
    const sanitizedDomain = sourceDomain.replace(/\./g, '-');
    const runId = `${sanitizedDomain}-${Date.now()}`;
    const run = {
        id: runId,
        startedAt: Date.now(),
        source: config.name,
        category: 'analysis', // List-based sources are typically analysis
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
    context_1.logger.info(`[Ingest] Starting list ingestion: ${config.name}`);
    let overallSuccess = false;
    try {
        const fetchResult = await (0, extractArticle_2.fetchWithRetry)(config.listUrl);
        if (!fetchResult) {
            throw new Error(`Failed to fetch list page: ${config.listUrl}`);
        }
        context_1.logger.info(`[Ingest] ${config.name}: Fetched list page (${fetchResult.html.length} chars, ${fetchResult.durationMs}ms)`);
        const cheerio = (0, context_2.getCheerio)();
        const $ = cheerio.load(fetchResult.html);
        const links = [];
        $(config.listSelector).each((_, el) => {
            let href = $(el).attr('href');
            if (href) {
                if (!href.startsWith('http')) {
                    href = `${config.baseUrl || `https://${config.domain}`}${href}`;
                }
                if (!links.includes(href)) {
                    links.push(href);
                }
            }
        });
        context_1.logger.info(`[Ingest] ${config.name}: Found ${links.length} links using selector "${config.listSelector}"`);
        if (links.length > 0) {
            context_1.logger.info(`[Ingest] ${config.name}: First 3 links: ${links.slice(0, 3).join(', ')}`);
        }
        run.stats.articlesFoundTotal = links.length;
        run.stats.articlesPlanned = Math.min(links.length, effectiveLimit);
        // List page fetched and links found = success
        overallSuccess = links.length > 0;
        let processed = 0;
        for (const link of links.slice(0, effectiveLimit)) {
            try {
                const article = await (0, extractArticle_1.extractArticle)(link, config);
                if (!article) {
                    run.stats.articlesFailedExtraction++;
                    run.articles.push({ url: link, status: 'failed', error: 'Extraction failed' });
                    continue;
                }
                const storeResult = await (0, storeArticle_1.storeArticle)(article);
                if (storeResult.stored) {
                    run.stats.articlesIngested++;
                    run.stats.totalWordsIngested += article.wordCount;
                    run.articles.push({ url: link, status: 'ingested', wordCount: article.wordCount });
                    // Track by region
                    for (const region of article.regions) {
                        run.byRegion[region] = (run.byRegion[region] || 0) + 1;
                    }
                }
                else {
                    run.stats.articlesDuplicate++;
                    run.articles.push({ url: link, status: 'duplicate', skipReason: storeResult.reason });
                }
                processed++;
                await (0, context_1.sleep)(config.delayMs);
            }
            catch (error) {
                run.errors.push(`${link}: ${error.message}`);
                run.articles.push({ url: link, status: 'failed', error: error.message });
            }
        }
    }
    catch (error) {
        run.errors.push(`List fetch failed: ${error.message}`);
        overallSuccess = false;
    }
    // CIRCUIT BREAKER: Record success or failure
    if (overallSuccess && run.stats.articlesIngested > 0) {
        await (0, sourceHealth_1.recordSourceSuccess)(sourceDomain);
    }
    else if (run.stats.articlesFoundTotal === 0 || run.errors.length > 0) {
        // No links found or errors = potential source issue
        await (0, sourceHealth_1.recordSourceFailure)(sourceDomain, run.errors.join('; ') || 'No articles found');
    }
    // Calculate coverage ratio based on PLANNED, not total
    // This avoids false-alarming when index page has 50 items but we only intended to process 5
    run.stats.coverageRatio = run.stats.articlesPlanned > 0
        ? run.stats.articlesIngested / run.stats.articlesPlanned
        : 0;
    // GUARDRAIL: Fail-closed if coverage is bad for analysis sources
    // Note: This now correctly checks against what we PLANNED to ingest
    if (run.stats.articlesPlanned > 0 && run.stats.coverageRatio < constants_1.COVERAGE_THRESHOLD) {
        await (0, logging_1.alertIngestionFailure)(run.category, 'low_coverage', {
            source: config.name,
            foundTotal: run.stats.articlesFoundTotal,
            planned: run.stats.articlesPlanned,
            ingested: run.stats.articlesIngested,
            coverageRatio: run.stats.coverageRatio,
            threshold: constants_1.COVERAGE_THRESHOLD
        });
        context_1.logger.warn(`[Ingest] LOW COVERAGE: ${config.name} only ${Math.round(run.stats.coverageRatio * 100)}% of planned (threshold: ${constants_1.COVERAGE_THRESHOLD * 100}%)`);
    }
    run.completedAt = Date.now();
    await (0, logging_1.logIngestionRun)(run);
    context_1.logger.info(`[Ingest] Completed ${config.name}: ${run.stats.articlesIngested}/${run.stats.articlesPlanned} planned (${run.stats.articlesFoundTotal} total on index), ${Math.round(run.stats.coverageRatio * 100)}% coverage, ${run.stats.totalWordsIngested} words`);
    return run;
}
//# sourceMappingURL=ingestFromList.js.map