"use strict";
/**
 * ISW HISTORICAL BACKFILL SCRIPT
 *
 * Run this overnight to backfill historical ISW reports.
 * Usage: npx ts-node isw-backfill.ts [days]
 *
 * Example: npx ts-node isw-backfill.ts 90  (backfill last 90 days)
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
exports.iswBackfillStatus = exports.iswBackfill = void 0;
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const crypto = __importStar(require("crypto"));
const utils_1 = require("../utils");
// ISW publications page patterns
const ISW_BASE_URL = 'https://www.understandingwar.org';
const ISW_PUBLICATIONS_URL = 'https://www.understandingwar.org/research';
/**
 * Extract all ISW report links from publications page
 */
async function getAllISWReportLinks(maxPages = 10) {
    const axios = (0, utils_1.getAxios)();
    const cheerio = (0, utils_1.getCheerio)();
    const allLinks = new Set();
    firebase_functions_1.logger.info(`[ISW Backfill] Scanning up to ${maxPages} pages...`);
    // ISW uses ?_paged=N pagination (starting at 1, not 0)
    for (let page = 1; page <= maxPages; page++) {
        try {
            const url = page === 1
                ? ISW_PUBLICATIONS_URL
                : `${ISW_PUBLICATIONS_URL}?_paged=${page}`;
            firebase_functions_1.logger.info(`[ISW Backfill] Fetching page ${page}: ${url}`);
            const response = await axios.get(url, {
                timeout: 30000,
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                }
            });
            const $ = cheerio.load(response.data);
            // Find all report links - grab everything from /backgrounder/ and /research/
            $('a[href*="/backgrounder/"], a[href*="/research/"]').each((_, el) => {
                const href = $(el).attr('href');
                if (href) {
                    const fullUrl = href.startsWith('http') ? href : `${ISW_BASE_URL}${href}`;
                    // Include ALL ISW reports - region detection will tag them
                    // Filter out non-report pages (about, contact, etc.)
                    if ((fullUrl.includes('/backgrounder/') || fullUrl.includes('/research/')) &&
                        !fullUrl.includes('/about') &&
                        !fullUrl.includes('/contact') &&
                        !fullUrl.includes('/donate') &&
                        !fullUrl.includes('/careers')) {
                        allLinks.add(fullUrl);
                    }
                }
            });
            firebase_functions_1.logger.info(`[ISW Backfill] Page ${page}: Found ${allLinks.size} total links so far`);
            // Check if there's a next page (look for pagination links)
            const hasNextPage = $('a[href*="_paged="]').length > 0 ||
                $('.pagination').length > 0 ||
                $('a:contains("Next")').length > 0;
            if (!hasNextPage && page > 1) {
                firebase_functions_1.logger.info(`[ISW Backfill] No more pages after page ${page}`);
                break;
            }
            await (0, utils_1.sleep)(2000); // Be nice to their server
        }
        catch (error) {
            firebase_functions_1.logger.error(`[ISW Backfill] Failed to fetch page ${page}: ${error.message}`);
            break;
        }
    }
    return Array.from(allLinks);
}
/**
 * Check if article already exists in database
 */
async function articleExists(url) {
    const db = (0, utils_1.getDb)();
    // Check URL dedup
    const urlKey = url.replace(/[.#$\/\[\]]/g, '_');
    const urlSnap = await db.ref(`dedup/urls/${urlKey}`).once('value');
    return urlSnap.exists();
}
/**
 * Extract and store a single ISW article
 */
async function extractAndStoreArticle(url) {
    const axios = (0, utils_1.getAxios)();
    const cheerio = (0, utils_1.getCheerio)();
    const db = (0, utils_1.getDb)();
    try {
        const response = await axios.get(url, {
            timeout: 30000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            }
        });
        const $ = cheerio.load(response.data);
        // Remove unwanted elements
        $('aside, nav, footer, script, style, .sidebar, .share-buttons, .social, .related-posts').remove();
        // Extract title
        const title = $('h1.page-title').text().trim() || $('h1').first().text().trim() || 'Untitled';
        // Extract content
        let fullText = '';
        const selectors = ['.field-name-body p', '.body-content p', 'article p', '.node-content p', '.entry-content p'];
        for (const selector of selectors) {
            const paragraphs = $(selector).map((_, el) => $(el).text().trim()).get().filter(t => t.length > 0);
            if (paragraphs.length > 0) {
                fullText = paragraphs.join('\n\n');
                break;
            }
        }
        if (!fullText || fullText.length < 500) {
            return { success: false, wordCount: 0, error: 'Content too short or extraction failed' };
        }
        const wordCount = fullText.split(/\s+/).length;
        // Extract date from URL or page
        let publishedAt = null;
        const dateMatch = url.match(/(\w+-\d{1,2}-\d{4})/);
        if (dateMatch) {
            const parsed = new Date(dateMatch[1]);
            if (!isNaN(parsed.getTime())) {
                publishedAt = parsed.getTime();
            }
        }
        if (!publishedAt) {
            const dateText = $('.field-name-post-date').text().trim() || $('time').attr('datetime');
            if (dateText) {
                const parsed = new Date(dateText);
                if (!isNaN(parsed.getTime())) {
                    publishedAt = parsed.getTime();
                }
            }
        }
        // Detect regions
        const lowerText = (title + ' ' + fullText).toLowerCase();
        const regions = [];
        const regionKeywords = {
            ukraine: ['ukraine', 'ukrainian', 'kyiv', 'zelensky', 'donbas', 'crimea', 'kharkiv'],
            russia: ['russia', 'russian', 'putin', 'kremlin', 'moscow'],
            iran: ['iran', 'iranian', 'tehran', 'irgc'],
            israel: ['israel', 'israeli', 'idf', 'netanyahu'],
            gaza: ['gaza', 'hamas', 'palestinian'],
            china: ['china', 'chinese', 'beijing', 'pla', 'xi jinping'],
        };
        for (const [region, keywords] of Object.entries(regionKeywords)) {
            if (keywords.some(kw => lowerText.includes(kw))) {
                regions.push(region);
            }
        }
        if (regions.length === 0)
            regions.push('global');
        // Generate IDs
        const contentHash = crypto.createHash('sha256').update(fullText.trim().toLowerCase()).digest('hex').substring(0, 16);
        const fingerprint = crypto.createHash('sha256').update(title + fullText.substring(0, 400)).digest('hex').substring(0, 16);
        const articleId = `isw-${contentHash}`;
        const canonicalUrl = url.replace(/[?#].*$/, '').replace(/\/$/, '');
        // Store article
        const article = {
            id: articleId,
            url: url,
            canonicalUrl: canonicalUrl,
            source: 'ISW',
            sourceDomain: 'understandingwar.org',
            sourceType: 'analysis',
            reliability: 0.90,
            reliabilityTier: 'tier1',
            title: title,
            fullText: fullText,
            rawHtml: response.data.substring(0, 100000),
            wordCount: wordCount,
            regions: regions,
            extractionStatus: 'ok',
            publishedAt: publishedAt,
            fetchedAt: Date.now(),
            audit: {
                extractionMethod: 'backfill',
                selectorsUsed: selectors,
                contentHash: contentHash,
                fetchDurationMs: 0,
                fingerprint: fingerprint
            },
            _backfill: true,
            _backfillDate: new Date().toISOString()
        };
        await db.ref(`articles/${articleId}`).set(article);
        // Store dedup keys
        const urlKey = canonicalUrl.replace(/[.#$\/\[\]]/g, '_');
        const dedupData = { articleId, url, storedAt: Date.now() };
        await db.ref(`dedup/urls/${urlKey}`).set(dedupData);
        await db.ref(`content_hashes/${contentHash}`).set(dedupData);
        await db.ref(`dedup/fingerprints/${fingerprint}`).set(dedupData);
        // Index by region
        for (const region of regions) {
            await db.ref(`articles_by_region/${region}/${articleId}`).set({
                title: title,
                source: 'ISW',
                sourceType: 'analysis',
                reliability: 0.90,
                reliabilityTier: 'tier1',
                wordCount: wordCount,
                extractionStatus: 'ok',
                publishedAt: publishedAt,
                fetchedAt: Date.now()
            });
        }
        return { success: true, wordCount };
    }
    catch (error) {
        return { success: false, wordCount: 0, error: error.message };
    }
}
/**
 * Main backfill function - exposed as HTTP endpoint for manual triggering
 */
exports.iswBackfill = (0, https_1.onRequest)({ memory: '2GiB', timeoutSeconds: 540, cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const maxPages = parseInt(req.query.pages) || 20;
    const dryRun = req.query.dryRun === 'true';
    firebase_functions_1.logger.info(`[ISW Backfill] Starting backfill (maxPages: ${maxPages}, dryRun: ${dryRun})`);
    const stats = {
        totalFound: 0,
        alreadyExists: 0,
        newlyIngested: 0,
        failed: 0,
        totalWords: 0,
        errors: []
    };
    try {
        // Get all report links
        const allLinks = await getAllISWReportLinks(maxPages);
        stats.totalFound = allLinks.length;
        firebase_functions_1.logger.info(`[ISW Backfill] Found ${allLinks.length} total ISW reports`);
        if (dryRun) {
            res.json({
                dryRun: true,
                stats,
                sampleLinks: allLinks.slice(0, 10)
            });
            return;
        }
        // Process each article
        for (let i = 0; i < allLinks.length; i++) {
            const url = allLinks[i];
            // Check if already exists
            const exists = await articleExists(url);
            if (exists) {
                stats.alreadyExists++;
                continue;
            }
            // Extract and store
            firebase_functions_1.logger.info(`[ISW Backfill] Processing ${i + 1}/${allLinks.length}: ${url}`);
            const result = await extractAndStoreArticle(url);
            if (result.success) {
                stats.newlyIngested++;
                stats.totalWords += result.wordCount;
                firebase_functions_1.logger.info(`[ISW Backfill] ✓ Ingested: ${result.wordCount} words`);
            }
            else {
                stats.failed++;
                stats.errors.push(`${url}: ${result.error}`);
                firebase_functions_1.logger.warn(`[ISW Backfill] ✗ Failed: ${result.error}`);
            }
            // Rate limit
            await (0, utils_1.sleep)(3000);
            // Log progress every 10 articles
            if ((i + 1) % 10 === 0) {
                firebase_functions_1.logger.info(`[ISW Backfill] Progress: ${i + 1}/${allLinks.length} (${stats.newlyIngested} new, ${stats.alreadyExists} existing, ${stats.failed} failed)`);
            }
        }
        // Log final summary to database
        const db = (0, utils_1.getDb)();
        await db.ref(`backfill_runs/isw/${Date.now()}`).set({
            completedAt: Date.now(),
            stats,
            errors: stats.errors.slice(0, 20) // Only store first 20 errors
        });
        firebase_functions_1.logger.info(`[ISW Backfill] Complete: ${stats.newlyIngested} new, ${stats.alreadyExists} existing, ${stats.failed} failed, ${stats.totalWords} total words`);
        res.json({
            success: true,
            stats,
            errors: stats.errors.slice(0, 10)
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[ISW Backfill] Fatal error:', error);
        res.status(500).json({ error: error.message, stats });
    }
});
/**
 * Quick status check - how many ISW articles do we have?
 */
exports.iswBackfillStatus = (0, https_1.onRequest)({ memory: '256MiB', timeoutSeconds: 30, cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const db = (0, utils_1.getDb)();
    // Count ISW articles
    const articlesSnap = await db.ref('articles')
        .orderByChild('source')
        .equalTo('ISW')
        .once('value');
    const articles = articlesSnap.val() || {};
    const articleList = Object.values(articles);
    // Get date range
    const dates = articleList
        .filter(a => a.publishedAt)
        .map(a => a.publishedAt)
        .sort((a, b) => a - b);
    const oldestDate = dates.length > 0 ? new Date(dates[0]).toISOString() : null;
    const newestDate = dates.length > 0 ? new Date(dates[dates.length - 1]).toISOString() : null;
    // Get word count stats
    const totalWords = articleList.reduce((sum, a) => sum + (a.wordCount || 0), 0);
    const avgWords = articleList.length > 0 ? Math.round(totalWords / articleList.length) : 0;
    // Get backfill history
    const backfillSnap = await db.ref('backfill_runs/isw').limitToLast(5).once('value');
    const backfillRuns = backfillSnap.val() || {};
    res.json({
        totalArticles: articleList.length,
        totalWords,
        avgWordsPerArticle: avgWords,
        dateRange: {
            oldest: oldestDate,
            newest: newestDate
        },
        recentBackfills: Object.values(backfillRuns).map((r) => {
            var _a, _b;
            return ({
                completedAt: new Date(r.completedAt).toISOString(),
                newlyIngested: ((_a = r.stats) === null || _a === void 0 ? void 0 : _a.newlyIngested) || 0,
                totalFound: ((_b = r.stats) === null || _b === void 0 ? void 0 : _b.totalFound) || 0
            });
        })
    });
});
//# sourceMappingURL=isw-backfill.js.map