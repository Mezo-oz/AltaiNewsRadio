"use strict";
/**
 * ISW Full-Text Backfill
 *
 * REPLACES the old paragraph-only extraction with semantic block extraction.
 * Captures: headers, Key Takeaways, Order of Battle, map captions, ALL text.
 *
 * Location: src/modules/isw-backfill.ts
 *
 * Usage:
 *   HTTP trigger: /iswBackfill?pages=50&dryRun=true
 *   Or run manually with the exported functions
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.iswMarkV1 = exports.iswBackfillStatus = exports.iswBackfill = void 0;
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const crypto = __importStar(require("crypto"));
const utils_1 = require("../utils");
const isw_extractor_1 = require("./isw-extractor");
// ============================================================================
// CONFIGURATION
// ============================================================================
const ISW_BASE_URL = 'https://www.understandingwar.org';
const CONFIG = {
    // Content version for this extractor
    CONTENT_VERSION: 2,
    EXTRACTION_METHOD: 'isw-fulltext-v2',
    // Limits
    MAX_RAW_HTML_SIZE: 500000, // 500KB
    MIN_WORD_COUNT: 50,
    REQUEST_DELAY_MS: 3000,
    // Paths
    BACKFILL_LOG_PATH: 'backfills/isw_fulltext',
    ARTICLES_PATH: 'articles',
    DEDUP_PATH: 'dedup'
};
// ============================================================================
// UTILITIES
// ============================================================================
/**
 * FIX #2: Consistent canonical URL normalization
 */
function canonicalizeUrl(url) {
    return url
        .replace(/[?#].*$/, '') // Remove query string and hash
        .replace(/\/$/, '') // Remove trailing slash
        .toLowerCase(); // Lowercase for consistency
}
/**
 * Sanitize for Firebase key
 */
function sanitizeFirebaseKey(url) {
    return canonicalizeUrl(url).replace(/[.#$\/\[\]]/g, '_');
}
function generateContentHash(text) {
    return crypto.createHash('sha256')
        .update(text.trim().toLowerCase().replace(/\s+/g, ' '))
        .digest('hex')
        .substring(0, 16);
}
function generateFingerprint(title, text) {
    return crypto.createHash('sha256')
        .update(title + text.substring(0, 500))
        .digest('hex')
        .substring(0, 16);
}
/**
 * FIX #4: Unique backfill run ID (no collision risk)
 */
function generateBackfillRunId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
// ============================================================================
// URL DISCOVERY
// ============================================================================
/**
 * FIX #1: Include /publications/ in valid report paths
 */
function isValidReportUrl(url) {
    // Include all three report paths
    const reportPaths = ['/backgrounder/', '/research/', '/publications/'];
    const hasReportPath = reportPaths.some(path => url.toLowerCase().includes(path));
    if (!hasReportPath)
        return false;
    // Exclude non-report pages
    const excludePatterns = [
        '/about', '/contact', '/donate', '/careers', '/team',
        '/tag/', '/category/', '/page/', '/author/', '/search'
    ];
    if (excludePatterns.some(pattern => url.toLowerCase().includes(pattern)))
        return false;
    // Must have a slug after the path
    const pathMatch = url.match(/\/(backgrounder|research|publications)\/(.+)/i);
    if (!pathMatch || pathMatch[2].length < 5)
        return false;
    return true;
}
/**
 * Extract all ISW report links from publications pages
 */
async function discoverISWUrls(maxPages = 50) {
    const axios = (0, utils_1.getAxios)();
    const cheerio = (0, utils_1.getCheerio)();
    const allLinks = new Set();
    // FIX #1: Scan all three index pages
    const indexPages = [
        '/publications',
        '/research',
        '/backgrounder'
    ];
    for (const indexPath of indexPages) {
        firebase_functions_1.logger.info(`[ISW Backfill v2] Scanning index: ${indexPath}`);
        for (let page = 1; page <= maxPages; page++) {
            try {
                const url = page === 1
                    ? `${ISW_BASE_URL}${indexPath}`
                    : `${ISW_BASE_URL}${indexPath}?_paged=${page}`;
                firebase_functions_1.logger.info(`[ISW Backfill v2] Fetching ${url}`);
                const response = await axios.get(url, {
                    timeout: 30000,
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                    }
                });
                const $ = cheerio.load(response.data);
                let foundOnPage = 0;
                // Find all report links - include /publications/
                $('a[href*="/backgrounder/"], a[href*="/research/"], a[href*="/publications/"]').each((_, el) => {
                    const href = $(el).attr('href');
                    if (href && isValidReportUrl(href)) {
                        const fullUrl = href.startsWith('http') ? href : `${ISW_BASE_URL}${href}`;
                        const canonical = canonicalizeUrl(fullUrl);
                        if (!allLinks.has(canonical)) {
                            allLinks.add(canonical);
                            foundOnPage++;
                        }
                    }
                });
                firebase_functions_1.logger.info(`[ISW Backfill v2] Page ${page}: +${foundOnPage} URLs (${allLinks.size} total)`);
                // Stop if no new links found
                if (foundOnPage === 0 && page > 1) {
                    firebase_functions_1.logger.info(`[ISW Backfill v2] No more results on ${indexPath}`);
                    break;
                }
                await (0, utils_1.sleep)(2000);
            }
            catch (error) {
                firebase_functions_1.logger.warn(`[ISW Backfill v2] Error on page ${page}: ${error.message}`);
                break;
            }
        }
    }
    return Array.from(allLinks);
}
// ============================================================================
// ARTICLE PROCESSING
// ============================================================================
/**
 * Check if we already have a v2 article for this URL
 */
async function getExistingArticle(url) {
    const db = (0, utils_1.getDb)();
    const urlKey = sanitizeFirebaseKey(url); // FIX #2: Uses canonicalizeUrl internally
    const snap = await db.ref(`${CONFIG.DEDUP_PATH}/urls/${urlKey}`).once('value');
    if (!snap.exists())
        return null;
    const data = snap.val();
    const articleSnap = await db.ref(`${CONFIG.ARTICLES_PATH}/${data.articleId}`).once('value');
    if (!articleSnap.exists())
        return null;
    const article = articleSnap.val();
    return {
        id: data.articleId,
        contentVersion: article.contentVersion || 1
    };
}
/**
 * Fetch and extract a single ISW article with FULL TEXT
 */
async function fetchAndExtractArticle(url) {
    const axios = (0, utils_1.getAxios)();
    const cheerio = (0, utils_1.getCheerio)();
    try {
        // Check existing
        const existing = await getExistingArticle(url);
        if (existing && existing.contentVersion >= CONFIG.CONTENT_VERSION) {
            // FIX #3: Return more info for better logging
            return {
                success: false,
                error: `Already has v${existing.contentVersion}`,
                skippedVersion: existing.contentVersion
            };
        }
        // Fetch page
        const response = await axios.get(url, {
            timeout: 30000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            }
        });
        const rawHtml = response.data;
        const $ = cheerio.load(rawHtml);
        // Extract FULL TEXT (not just paragraphs!)
        const extraction = (0, isw_extractor_1.extractISWFullText)($, rawHtml);
        // Validate
        const validation = (0, isw_extractor_1.validateISWExtraction)(extraction);
        if (!validation.valid) {
            return { success: false, error: validation.errors.join(', ') };
        }
        if (extraction.wordCount < CONFIG.MIN_WORD_COUNT) {
            return { success: false, error: `Word count too low: ${extraction.wordCount}` };
        }
        // Generate IDs
        const contentHash = generateContentHash(extraction.fullText);
        const fingerprint = generateFingerprint(extraction.title, extraction.fullText);
        const articleId = `isw-v2-${contentHash}`;
        const canonical = canonicalizeUrl(url); // FIX #2
        // Get date from URL if not in page
        let publishedAt = extraction.publishedAt;
        if (!publishedAt) {
            publishedAt = (0, isw_extractor_1.extractISWDateFromUrl)(url);
        }
        // Build article
        const article = {
            id: articleId,
            url,
            canonicalUrl: canonical, // FIX #2: Store canonicalized
            source: 'ISW',
            sourceDomain: 'understandingwar.org',
            sourceType: 'analysis',
            assessmentRole: 'primary_analysis',
            reliability: 0.90,
            reliabilityTier: 'tier1',
            title: extraction.title,
            fullText: extraction.fullText,
            rawHtml: rawHtml.substring(0, CONFIG.MAX_RAW_HTML_SIZE),
            wordCount: extraction.wordCount,
            regions: extraction.regions,
            extractionStatus: 'ok',
            publishedAt,
            fetchedAt: Date.now(),
            contentVersion: CONFIG.CONTENT_VERSION,
            supersedes: existing ? [existing.id] : undefined,
            audit: {
                extractionMethod: CONFIG.EXTRACTION_METHOD,
                containerFound: extraction.extractionMeta.containerFound,
                elementsRemoved: extraction.extractionMeta.elementsRemoved,
                hasKeyTakeaways: extraction.extractionMeta.hasKeyTakeaways,
                hasOrderOfBattle: extraction.extractionMeta.hasOrderOfBattle,
                hasSectionHeaders: extraction.extractionMeta.hasSectionHeaders,
                contentHash,
                fingerprint,
                validationWarnings: validation.warnings
            }
        };
        return {
            success: true,
            article,
            supersededId: existing === null || existing === void 0 ? void 0 : existing.id
        };
    }
    catch (error) {
        return { success: false, error: error.message };
    }
}
/**
 * Store article and update all indices
 */
async function storeArticle(article, supersededId) {
    const db = (0, utils_1.getDb)();
    // Store main article
    await db.ref(`${CONFIG.ARTICLES_PATH}/${article.id}`).set(article);
    // Update URL dedup (point to new v2 article)
    const urlKey = sanitizeFirebaseKey(article.canonicalUrl); // FIX #2
    await db.ref(`${CONFIG.DEDUP_PATH}/urls/${urlKey}`).set({
        articleId: article.id,
        url: article.url,
        canonicalUrl: article.canonicalUrl,
        storedAt: Date.now(),
        contentVersion: article.contentVersion
    });
    // Update content hash
    await db.ref(`content_hashes/${article.audit.contentHash}`).set({
        articleId: article.id,
        storedAt: Date.now()
    });
    // Update fingerprint
    await db.ref(`${CONFIG.DEDUP_PATH}/fingerprints/${article.audit.fingerprint}`).set({
        articleId: article.id,
        storedAt: Date.now()
    });
    // Index by region
    for (const region of article.regions) {
        await db.ref(`articles_by_region/${region}/${article.id}`).set({
            title: article.title,
            source: article.source,
            sourceType: article.sourceType,
            reliability: article.reliability,
            reliabilityTier: article.reliabilityTier,
            wordCount: article.wordCount,
            extractionStatus: article.extractionStatus,
            publishedAt: article.publishedAt,
            fetchedAt: article.fetchedAt,
            contentVersion: article.contentVersion
        });
    }
    // Mark old article as superseded
    if (supersededId) {
        await db.ref(`${CONFIG.ARTICLES_PATH}/${supersededId}/supersededBy`).set(article.id);
        await db.ref(`${CONFIG.ARTICLES_PATH}/${supersededId}/supersededAt`).set(Date.now());
    }
}
// ============================================================================
// HTTP ENDPOINTS
// ============================================================================
/**
 * Main backfill endpoint
 *
 * GET /iswBackfill?pages=50&dryRun=true
 */
exports.iswBackfill = (0, https_1.onRequest)({ memory: '2GiB', timeoutSeconds: 540, cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const maxPages = parseInt(req.query.pages) || 50;
    const dryRun = req.query.dryRun === 'true';
    const limit = parseInt(req.query.limit) || 0; // 0 = no limit
    const runId = generateBackfillRunId(); // FIX #4
    firebase_functions_1.logger.info(`[ISW Backfill v2] Starting run ${runId} (pages: ${maxPages}, dryRun: ${dryRun}, limit: ${limit})`);
    const stats = {
        totalFound: 0,
        alreadyHasV2: 0,
        newlyCreated: 0,
        superseded: 0,
        failed: 0,
        totalWords: 0,
        errors: []
    };
    try {
        // Discover URLs
        const urls = await discoverISWUrls(maxPages);
        stats.totalFound = urls.length;
        firebase_functions_1.logger.info(`[ISW Backfill v2] Found ${urls.length} URLs`);
        if (dryRun) {
            res.json({
                dryRun: true,
                runId,
                stats,
                sampleUrls: urls.slice(0, 20)
            });
            return;
        }
        // Process articles
        const toProcess = limit > 0 ? urls.slice(0, limit) : urls;
        for (let i = 0; i < toProcess.length; i++) {
            const url = toProcess[i];
            firebase_functions_1.logger.info(`[ISW Backfill v2] [${i + 1}/${toProcess.length}] ${url}`);
            const result = await fetchAndExtractArticle(url);
            if (result.success && result.article) {
                await storeArticle(result.article, result.supersededId);
                stats.newlyCreated++;
                stats.totalWords += result.article.wordCount;
                if (result.supersededId) {
                    stats.superseded++;
                    firebase_functions_1.logger.info(`[ISW Backfill v2] ✓ Created ${result.article.id} (supersedes ${result.supersededId}), ${result.article.wordCount} words`);
                }
                else {
                    firebase_functions_1.logger.info(`[ISW Backfill v2] ✓ Created ${result.article.id}, ${result.article.wordCount} words`);
                }
            }
            else {
                if (result.skippedVersion) {
                    stats.alreadyHasV2++;
                    // FIX #3: Log skipped URL with version info
                    firebase_functions_1.logger.info(`[ISW Backfill v2] ⊘ Skipping ${url} — already v${result.skippedVersion}`);
                }
                else {
                    stats.failed++;
                    stats.errors.push(`${url}: ${result.error}`);
                    firebase_functions_1.logger.warn(`[ISW Backfill v2] ✗ Failed ${url}: ${result.error}`);
                }
            }
            await (0, utils_1.sleep)(CONFIG.REQUEST_DELAY_MS);
            // Progress log every 10
            if ((i + 1) % 10 === 0) {
                firebase_functions_1.logger.info(`[ISW Backfill v2] Progress: ${i + 1}/${toProcess.length} (${stats.newlyCreated} new, ${stats.alreadyHasV2} skip, ${stats.failed} fail)`);
            }
        }
        // FIX #4: Use unique run ID
        const db = (0, utils_1.getDb)();
        await db.ref(`${CONFIG.BACKFILL_LOG_PATH}/${runId}`).set({
            runId,
            startedAt: Date.now(),
            completedAt: Date.now(),
            stats,
            errors: stats.errors.slice(0, 50) // Store more errors for debugging
        });
        firebase_functions_1.logger.info(`[ISW Backfill v2] Run ${runId} complete: ${stats.newlyCreated} new, ${stats.superseded} superseded, ${stats.totalWords} words`);
        res.json({ success: true, runId, stats });
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ISW Backfill v2] Run ${runId} fatal error:`, error);
        res.status(500).json({ error: error.message, runId, stats });
    }
});
/**
 * Status endpoint
 *
 * GET /iswBackfillStatus
 */
exports.iswBackfillStatus = (0, https_1.onRequest)({ memory: '256MiB', timeoutSeconds: 30, cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const db = (0, utils_1.getDb)();
    // Count v1 vs v2 articles
    const articlesSnap = await db.ref(CONFIG.ARTICLES_PATH)
        .orderByChild('source')
        .equalTo('ISW')
        .once('value');
    const articles = articlesSnap.val() || {};
    const articleList = Object.values(articles);
    const v1Count = articleList.filter(a => !a.contentVersion || a.contentVersion === 1).length;
    const v2Count = articleList.filter(a => a.contentVersion === 2).length;
    // Word count stats
    const v1Words = articleList
        .filter(a => !a.contentVersion || a.contentVersion === 1)
        .reduce((sum, a) => sum + (a.wordCount || 0), 0);
    const v2Words = articleList
        .filter(a => a.contentVersion === 2)
        .reduce((sum, a) => sum + (a.wordCount || 0), 0);
    // Flag low word count articles (Task 5 validation)
    const lowWordCountV2 = articleList
        .filter(a => a.contentVersion === 2 && a.wordCount < 1500)
        .map(a => ({ id: a.id, title: a.title, wordCount: a.wordCount }));
    // Recent backfills
    const backfillSnap = await db.ref(CONFIG.BACKFILL_LOG_PATH).limitToLast(5).once('value');
    const backfills = backfillSnap.val() || {};
    res.json({
        totalArticles: articleList.length,
        v1Articles: v1Count,
        v2Articles: v2Count,
        v1TotalWords: v1Words,
        v2TotalWords: v2Words,
        v1AvgWords: v1Count > 0 ? Math.round(v1Words / v1Count) : 0,
        v2AvgWords: v2Count > 0 ? Math.round(v2Words / v2Count) : 0,
        lowWordCountArticles: lowWordCountV2.length,
        lowWordCountSamples: lowWordCountV2.slice(0, 10),
        recentBackfills: Object.entries(backfills).map(([key, data]) => {
            var _a, _b, _c;
            return ({
                runId: data.runId || key,
                completedAt: data.completedAt ? new Date(data.completedAt).toISOString() : null,
                newlyCreated: ((_a = data.stats) === null || _a === void 0 ? void 0 : _a.newlyCreated) || 0,
                totalFound: ((_b = data.stats) === null || _b === void 0 ? void 0 : _b.totalFound) || 0,
                failed: ((_c = data.stats) === null || _c === void 0 ? void 0 : _c.failed) || 0
            });
        })
    });
});
/**
 * Mark existing ISW articles as v1
 *
 * GET /iswMarkV1?dryRun=true
 */
exports.iswMarkV1 = (0, https_1.onRequest)({ memory: '512MiB', timeoutSeconds: 300, cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const dryRun = req.query.dryRun === 'true';
    const db = (0, utils_1.getDb)();
    firebase_functions_1.logger.info(`[ISW Mark V1] Starting (dryRun: ${dryRun})`);
    const articlesSnap = await db.ref(CONFIG.ARTICLES_PATH)
        .orderByChild('source')
        .equalTo('ISW')
        .once('value');
    const articles = articlesSnap.val() || {};
    let updated = 0;
    let skipped = 0;
    for (const [id, article] of Object.entries(articles)) {
        if (article.contentVersion !== undefined) {
            skipped++;
            continue;
        }
        if (dryRun) {
            firebase_functions_1.logger.info(`[ISW Mark V1] Would mark: ${id} (${article.wordCount || 0} words)`);
            updated++;
        }
        else {
            await db.ref(`${CONFIG.ARTICLES_PATH}/${id}/contentVersion`).set(1);
            await db.ref(`${CONFIG.ARTICLES_PATH}/${id}/audit/markedV1At`).set(Date.now());
            updated++;
            if (updated % 50 === 0) {
                firebase_functions_1.logger.info(`[ISW Mark V1] Progress: ${updated} marked`);
            }
        }
    }
    firebase_functions_1.logger.info(`[ISW Mark V1] Complete: ${updated} updated, ${skipped} skipped`);
    res.json({
        dryRun,
        totalISW: Object.keys(articles).length,
        updated,
        skipped
    });
});
//# sourceMappingURL=isw-backfill.js.map