"use strict";
/**
 * ISW Audit & Verification System
 *
 * Ensures:
 * 1. No ISW reports are missed
 * 2. Full text is actually captured (not just snippets)
 * 3. All regions are covered
 *
 * Add to: functions/src/modules/isw-audit.ts
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.fullBackfillISW = exports.cleanupBadISW = exports.verifyISWQuality = exports.backfillMissingISW = exports.auditISW = void 0;
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const SCRAPE_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};
// ISW Report Types
const ISW_REPORT_TYPES = [
    { name: 'Russian Offensive Campaign Assessment', pattern: /russian-offensive-campaign-assessment/i },
    { name: 'Iran Update', pattern: /iran-update/i },
    { name: 'China-Taiwan Weekly Update', pattern: /china-taiwan/i }
];
// ============================================================
// FETCH ALL ISW REPORTS FROM WEBSITE
// ============================================================
async function fetchAllISWReportsFromWebsite(maxPages = 10) {
    const axios = (0, utils_1.getAxios)();
    const cheerio = (0, utils_1.getCheerio)();
    const reports = [];
    let page = 1;
    let hasMore = true;
    while (hasMore && page <= maxPages) {
        const url = page === 1
            ? 'https://www.understandingwar.org/research/'
            : `https://www.understandingwar.org/research/?_paged=${page}`;
        firebase_functions_1.logger.info(`[Audit] Fetching ISW page ${page}...`);
        try {
            const response = await axios.get(url, { timeout: 30000, headers: SCRAPE_HEADERS });
            const $ = cheerio.load(response.data);
            let foundOnPage = 0;
            // Find all article links
            $('a').each((_, el) => {
                const href = $(el).attr('href');
                const title = $(el).text().trim();
                if (!href)
                    return;
                for (const reportType of ISW_REPORT_TYPES) {
                    if (reportType.pattern.test(href)) {
                        const fullUrl = href.startsWith('http') ? href : `https://www.understandingwar.org${href}`;
                        // Skip duplicates
                        if (reports.some(r => r.url === fullUrl))
                            return;
                        // Try to extract date from URL or nearby text
                        const dateMatch = href.match(/(\w+-\d+-\d+)$/);
                        const dateText = dateMatch ? dateMatch[1] : '';
                        reports.push({
                            url: fullUrl,
                            title: title || 'Unknown Title',
                            type: reportType.name,
                            dateText
                        });
                        foundOnPage++;
                    }
                }
            });
            firebase_functions_1.logger.info(`[Audit] Page ${page}: found ${foundOnPage} reports`);
            // Check if there's a next page
            hasMore = foundOnPage > 0 && $('.pager-next, .next, a[rel="next"]').length > 0;
            page++;
            await (0, utils_1.sleep)(1000);
        }
        catch (error) {
            firebase_functions_1.logger.error(`[Audit] Failed to fetch page ${page}:`, error.message);
            hasMore = false;
        }
    }
    firebase_functions_1.logger.info(`[Audit] Total reports found on website: ${reports.length}`);
    return reports;
}
// ============================================================
// FETCH ALL ISW REPORTS FROM DATABASE
// ============================================================
async function fetchAllISWReportsFromDatabase() {
    var _a, _b, _c;
    const db = (0, utils_1.getDb)();
    const reports = [];
    // Check raw_articles/isw
    const iswSnap = await db.ref('raw_articles/isw').once('value');
    if (iswSnap.exists()) {
        const iswData = iswSnap.val();
        for (const [id, data] of Object.entries(iswData)) {
            reports.push({
                id,
                url: data.url || '',
                title: data.title || '',
                wordCount: data.wordCount || 0,
                region: data.region || 'unknown',
                timestamp: data.timestamp || data.fetchedAt || 0,
                hasFullText: !!(data.fullText && data.fullText.length > 500),
                fullTextLength: ((_a = data.fullText) === null || _a === void 0 ? void 0 : _a.length) || ((_b = data.cleanText) === null || _b === void 0 ? void 0 : _b.length) || 0
            });
        }
    }
    // Also check osint_packets for ISW source
    const regions = ['ukraine', 'russia', 'iran', 'israel', 'gaza', 'yemen', 'syria', 'china', 'taiwan', 'korea'];
    for (const region of regions) {
        const regionSnap = await db.ref(`osint_packets/${region}/packets`)
            .orderByChild('source')
            .equalTo('ISW')
            .once('value');
        if (regionSnap.exists()) {
            const regionData = regionSnap.val();
            for (const [id, data] of Object.entries(regionData)) {
                // Skip if we already have this URL
                if (reports.some(r => r.url === data.url))
                    continue;
                reports.push({
                    id,
                    url: data.url || '',
                    title: data.title || '',
                    wordCount: data.wordCount || 0,
                    region: data.region || region,
                    timestamp: data.timestamp || 0,
                    hasFullText: !!(data.fullText && data.fullText.length > 500),
                    fullTextLength: ((_c = data.fullText) === null || _c === void 0 ? void 0 : _c.length) || 0
                });
            }
        }
    }
    firebase_functions_1.logger.info(`[Audit] Total ISW reports in database: ${reports.length}`);
    return reports;
}
// ============================================================
// AUDIT ENDPOINT
// ============================================================
exports.auditISW = (0, https_1.onRequest)({ cors: true, memory: '512MiB', timeoutSeconds: 300 }, async (req, res) => {
    firebase_functions_1.logger.info('[Audit] Starting ISW audit...');
    const maxPages = parseInt(req.query.pages) || 5;
    const detailed = req.query.detailed === 'true';
    try {
        // Fetch from both sources
        const [websiteReports, dbReports] = await Promise.all([
            fetchAllISWReportsFromWebsite(maxPages),
            fetchAllISWReportsFromDatabase()
        ]);
        // Normalize URLs for comparison
        const normalizeUrl = (url) => url.replace(/\/$/, '').toLowerCase();
        const dbUrls = new Set(dbReports.map(r => normalizeUrl(r.url)));
        // Find missing reports
        const missingReports = websiteReports.filter(r => !dbUrls.has(normalizeUrl(r.url)));
        // Find low quality reports (too short)
        const lowQualityReports = dbReports.filter(r => r.wordCount < 500 || !r.hasFullText);
        // Calculate stats
        const avgWordCount = dbReports.length > 0
            ? Math.round(dbReports.reduce((sum, r) => sum + r.wordCount, 0) / dbReports.length)
            : 0;
        // Count by type (website)
        const websiteTypeCounts = {};
        for (const report of websiteReports) {
            websiteTypeCounts[report.type] = (websiteTypeCounts[report.type] || 0) + 1;
        }
        // Count by type (database) - infer from URL
        const dbTypeCounts = {};
        for (const report of dbReports) {
            for (const reportType of ISW_REPORT_TYPES) {
                if (reportType.pattern.test(report.url)) {
                    dbTypeCounts[reportType.name] = (dbTypeCounts[reportType.name] || 0) + 1;
                    break;
                }
            }
        }
        // Count by region
        const regionCoverage = {};
        for (const report of dbReports) {
            regionCoverage[report.region] = (regionCoverage[report.region] || 0) + 1;
        }
        // Get most recent reports
        const recentReports = [...dbReports]
            .sort((a, b) => b.timestamp - a.timestamp)
            .slice(0, 10);
        const result = {
            timestamp: Date.now(),
            summary: {
                onWebsite: websiteReports.length,
                inDatabase: dbReports.length,
                missing: missingReports.length,
                coverage: `${Math.round((dbReports.length / websiteReports.length) * 100)}%`,
                avgWordCount,
                lowQualityCount: lowQualityReports.length
            },
            reportTypeCounts: {
                website: websiteTypeCounts,
                database: dbTypeCounts
            },
            regionCoverage,
            missingReports: detailed ? missingReports : missingReports.slice(0, 10),
            lowQualityReports: detailed ? lowQualityReports : lowQualityReports.slice(0, 10),
            recentReports
        };
        // Store audit result
        const db = (0, utils_1.getDb)();
        await db.ref(`audit_logs/isw/${Date.now()}`).set(result);
        await db.ref('audit_logs/isw/latest').set(result);
        // Format response
        res.json({
            success: true,
            audit: result,
            recommendations: generateRecommendations(result)
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[Audit] Failed:', error);
        res.status(500).json({ error: error.message });
    }
});
// ============================================================
// BACKFILL MISSING REPORTS
// ============================================================
exports.backfillMissingISW = (0, https_1.onRequest)({ cors: true, memory: '1GiB', timeoutSeconds: 540 }, async (req, res) => {
    const apiKey = req.headers['x-api-key'] || req.query.key;
    const expectedKey = process.env.INGESTION_API_KEY;
    if (expectedKey && apiKey !== expectedKey) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    const limit = parseInt(req.query.limit) || 5;
    firebase_functions_1.logger.info(`[Backfill] Starting ISW backfill (limit: ${limit})...`);
    try {
        const axios = (0, utils_1.getAxios)();
        const cheerio = (0, utils_1.getCheerio)();
        const db = (0, utils_1.getDb)();
        // Get latest audit or run quick check
        const auditSnap = await db.ref('audit_logs/isw/latest').once('value');
        let missingUrls = [];
        if (auditSnap.exists()) {
            const audit = auditSnap.val();
            missingUrls = (audit.missingReports || []).map((r) => r.url).slice(0, limit);
        }
        else {
            // Quick check - get first page and compare
            const websiteReports = await fetchAllISWReportsFromWebsite(2);
            const dbReports = await fetchAllISWReportsFromDatabase();
            const dbUrls = new Set(dbReports.map(r => r.url.toLowerCase()));
            missingUrls = websiteReports
                .filter(r => !dbUrls.has(r.url.toLowerCase()))
                .map(r => r.url)
                .slice(0, limit);
        }
        if (missingUrls.length === 0) {
            res.json({ success: true, message: 'No missing reports found', backfilled: 0 });
            return;
        }
        firebase_functions_1.logger.info(`[Backfill] Found ${missingUrls.length} missing reports to backfill`);
        const results = [];
        for (const url of missingUrls) {
            try {
                firebase_functions_1.logger.info(`[Backfill] Fetching: ${url}`);
                const response = await axios.get(url, { timeout: 30000, headers: SCRAPE_HEADERS });
                const $ = cheerio.load(response.data);
                // Remove noise
                $('.sidebar, nav, footer, script, style').remove();
                const title = $('h1').first().text().trim();
                // Extract content
                const paragraphs = [];
                $('.field-name-body p, .body-content p, article p').each((_, el) => {
                    const text = $(el).text().trim();
                    if (text && text.length > 30)
                        paragraphs.push(text);
                });
                const fullText = paragraphs.join('\n\n');
                const wordCount = fullText.split(/\s+/).length;
                if (wordCount < 200) {
                    results.push({ url, status: 'rejected', reason: 'too_short', wordCount });
                    continue;
                }
                // Detect regions
                const regions = detectRegionsFromContent(fullText);
                // Store
                const articleId = `isw-backfill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                await db.ref(`raw_articles/isw/${articleId}`).set({
                    id: articleId,
                    url,
                    title,
                    fullText,
                    wordCount,
                    source: 'ISW',
                    fetchedAt: Date.now(),
                    backfilled: true
                });
                for (const region of regions) {
                    await db.ref(`osint_packets/${region}/packets/${articleId}-${region}`).set({
                        id: `${articleId}-${region}`,
                        title,
                        summary: fullText.substring(0, 500),
                        fullText,
                        wordCount,
                        source: 'ISW',
                        sourceType: 'analysis',
                        reliabilityTier: 'tier1',
                        url,
                        region,
                        timestamp: Date.now(),
                        reliability: 0.90,
                        quality: wordCount > 500 ? 'high' : 'medium',
                        normalized: true,
                        backfilled: true
                    });
                }
                results.push({ url, status: 'success', title, wordCount, regions });
                await (0, utils_1.sleep)(2000);
            }
            catch (err) {
                results.push({ url, status: 'error', error: err.message });
            }
        }
        const successful = results.filter(r => r.status === 'success').length;
        res.json({
            success: true,
            backfilled: successful,
            total: missingUrls.length,
            results
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[Backfill] Failed:', error);
        res.status(500).json({ error: error.message });
    }
});
// ============================================================
// VERIFY FULL TEXT QUALITY
// ============================================================
exports.verifyISWQuality = (0, https_1.onRequest)({ cors: true, memory: '512MiB', timeoutSeconds: 120 }, async (req, res) => {
    try {
        const db = (0, utils_1.getDb)();
        // Only check raw_articles/isw for speed (this is where new backfill stores data)
        const reports = [];
        const iswSnap = await db.ref('raw_articles/isw').once('value');
        if (iswSnap.exists()) {
            const iswData = iswSnap.val();
            for (const [id, data] of Object.entries(iswData)) {
                reports.push({
                    url: data.url || '',
                    title: data.title || '',
                    wordCount: data.wordCount || 0,
                    hasFullText: !!(data.fullText && data.fullText.length > 500) || !!(data.cleanText && data.cleanText.length > 500)
                });
            }
        }
        if (reports.length === 0) {
            res.json({
                message: 'No ISW reports found in raw_articles/isw. Run fullBackfillISW first.',
                totalReports: 0
            });
            return;
        }
        const qualityBreakdown = {
            excellent: reports.filter(r => r.wordCount >= 2000).length,
            good: reports.filter(r => r.wordCount >= 1000 && r.wordCount < 2000).length,
            acceptable: reports.filter(r => r.wordCount >= 500 && r.wordCount < 1000).length,
            poor: reports.filter(r => r.wordCount < 500).length,
            missingFullText: reports.filter(r => !r.hasFullText).length
        };
        const wordCounts = reports.map(r => r.wordCount).filter(w => w > 0);
        const wordCountStats = wordCounts.length > 0 ? {
            min: Math.min(...wordCounts),
            max: Math.max(...wordCounts),
            avg: Math.round(wordCounts.reduce((s, w) => s + w, 0) / wordCounts.length),
            median: wordCounts.sort((a, b) => a - b)[Math.floor(wordCounts.length / 2)] || 0
        } : { min: 0, max: 0, avg: 0, median: 0 };
        // Sample some reports to show
        const samples = {
            poorQuality: reports.filter(r => r.wordCount < 500).slice(0, 5).map(r => ({
                url: r.url,
                title: r.title,
                wordCount: r.wordCount
            })),
            excellent: reports.filter(r => r.wordCount >= 2000).slice(0, 5).map(r => ({
                url: r.url,
                title: r.title,
                wordCount: r.wordCount
            }))
        };
        const goodCount = qualityBreakdown.excellent + qualityBreakdown.good;
        const healthScore = reports.length > 0 ? Math.round((goodCount / reports.length) * 100) + '%' : '0%';
        res.json({
            totalReports: reports.length,
            qualityBreakdown,
            wordCountStats,
            samples,
            healthScore
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[VerifyQuality] Failed:', error);
        res.status(500).json({ error: error.message });
    }
});
// ============================================================
// HELPERS
// ============================================================
function detectRegionsFromContent(text) {
    const textLower = text.toLowerCase();
    const regions = [];
    const keywords = {
        'ukraine': ['ukraine', 'kyiv', 'zelensky', 'donbas', 'kharkiv'],
        'russia': ['russia', 'putin', 'kremlin', 'moscow'],
        'iran': ['iran', 'tehran', 'irgc', 'khamenei'],
        'israel': ['israel', 'idf', 'netanyahu'],
        'gaza': ['gaza', 'hamas', 'rafah'],
        'yemen': ['yemen', 'houthi'],
        'syria': ['syria', 'assad', 'damascus'],
        'china': ['china', 'beijing', 'pla', 'xi jinping'],
        'taiwan': ['taiwan', 'taipei'],
        'korea': ['north korea', 'kim jong', 'pyongyang']
    };
    for (const [region, kws] of Object.entries(keywords)) {
        if (kws.some(kw => textLower.includes(kw)))
            regions.push(region);
    }
    return regions.length > 0 ? regions : ['general'];
}
function generateRecommendations(audit) {
    const recs = [];
    if (audit.summary.missing > 0) {
        recs.push(`⚠️ ${audit.summary.missing} reports missing - run backfillMissingISW to catch up`);
    }
    if (audit.summary.lowQualityCount > 0) {
        recs.push(`⚠️ ${audit.summary.lowQualityCount} reports have low word count - check selectors`);
    }
    if (audit.summary.avgWordCount < 1000) {
        recs.push(`⚠️ Average word count (${audit.summary.avgWordCount}) is low - ISW reports should be 1500-3000 words`);
    }
    // Check for missing report types
    for (const reportType of ISW_REPORT_TYPES) {
        const webCount = audit.reportTypeCounts.website[reportType.name] || 0;
        const dbCount = audit.reportTypeCounts.database[reportType.name] || 0;
        if (webCount > 0 && dbCount === 0) {
            recs.push(`❌ No "${reportType.name}" reports in database - check scraper patterns`);
        }
        else if (dbCount < webCount * 0.5) {
            recs.push(`⚠️ Only ${dbCount}/${webCount} "${reportType.name}" reports captured`);
        }
    }
    // Check region coverage
    const expectedRegions = ['ukraine', 'russia', 'iran', 'israel', 'gaza', 'china'];
    for (const region of expectedRegions) {
        if (!audit.regionCoverage[region] || audit.regionCoverage[region] === 0) {
            recs.push(`❌ No reports for ${region} - check region detection`);
        }
    }
    if (recs.length === 0) {
        recs.push('✅ ISW ingestion looks healthy!');
    }
    return recs;
}
// ============================================================
// CLEANUP BAD ISW DATA
// ============================================================
exports.cleanupBadISW = (0, https_1.onRequest)({ cors: true, memory: '1GiB', timeoutSeconds: 540 }, async (req, res) => {
    const apiKey = req.headers['x-api-key'] || req.query.key;
    const expectedKey = process.env.INGESTION_API_KEY;
    if (expectedKey && apiKey !== expectedKey) {
        res.status(401).json({ error: 'Unauthorized - provide ?key=YOUR_API_KEY' });
        return;
    }
    const dryRun = req.query.dryRun !== 'false'; // Default to dry run for safety
    const minWordCount = parseInt(req.query.minWords) || 500;
    firebase_functions_1.logger.info(`[Cleanup] Starting ISW cleanup (dryRun=${dryRun}, minWordCount=${minWordCount})...`);
    const db = (0, utils_1.getDb)();
    let deletedFromRaw = 0;
    let deletedFromPackets = 0;
    const deletedUrls = [];
    try {
        // 1. Clean up raw_articles/isw
        const rawSnap = await db.ref('raw_articles/isw').once('value');
        if (rawSnap.exists()) {
            const rawData = rawSnap.val();
            const toDelete = [];
            for (const [id, data] of Object.entries(rawData)) {
                const wordCount = data.wordCount || 0;
                const hasFullText = data.fullText && data.fullText.length > 500;
                if (wordCount < minWordCount || !hasFullText) {
                    toDelete.push(id);
                    deletedUrls.push(data.url || id);
                }
            }
            if (!dryRun) {
                for (const id of toDelete) {
                    await db.ref(`raw_articles/isw/${id}`).remove();
                    deletedFromRaw++;
                }
            }
            else {
                deletedFromRaw = toDelete.length;
            }
            firebase_functions_1.logger.info(`[Cleanup] raw_articles/isw: ${toDelete.length} items to delete`);
        }
        // 2. Clean up osint_packets/*/packets where source=ISW
        const regions = ['ukraine', 'russia', 'iran', 'israel', 'gaza', 'yemen', 'syria', 'china', 'taiwan', 'korea', 'general'];
        for (const region of regions) {
            const regionSnap = await db.ref(`osint_packets/${region}/packets`).once('value');
            if (!regionSnap.exists())
                continue;
            const regionData = regionSnap.val();
            const toDelete = [];
            for (const [id, data] of Object.entries(regionData)) {
                // Only clean ISW entries
                if (data.source !== 'ISW')
                    continue;
                const wordCount = data.wordCount || 0;
                const hasFullText = data.fullText && data.fullText.length > 500;
                if (wordCount < minWordCount || !hasFullText) {
                    toDelete.push(id);
                }
            }
            if (!dryRun) {
                for (const id of toDelete) {
                    await db.ref(`osint_packets/${region}/packets/${id}`).remove();
                    deletedFromPackets++;
                }
            }
            else {
                deletedFromPackets += toDelete.length;
            }
            if (toDelete.length > 0) {
                firebase_functions_1.logger.info(`[Cleanup] osint_packets/${region}: ${toDelete.length} items to delete`);
            }
        }
        // 3. Optionally clear content_hashes for deleted items
        // (Skip for now - let them stay to prevent re-ingesting same bad content)
        const result = {
            dryRun,
            minWordCount,
            deletedFromRaw,
            deletedFromPackets,
            totalDeleted: deletedFromRaw + deletedFromPackets,
            sampleDeletedUrls: deletedUrls.slice(0, 10)
        };
        if (!dryRun) {
            // Log cleanup action
            await db.ref(`cleanup_logs/isw/${Date.now()}`).set(Object.assign(Object.assign({}, result), { timestamp: Date.now() }));
        }
        res.json({
            success: true,
            message: dryRun
                ? `DRY RUN: Would delete ${result.totalDeleted} bad entries. Run with ?dryRun=false to execute.`
                : `Deleted ${result.totalDeleted} bad entries.`,
            result
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[Cleanup] Failed:', error);
        res.status(500).json({ error: error.message });
    }
});
// ============================================================
// FULL BACKFILL - Get ALL ISW reports with full text
// ============================================================
exports.fullBackfillISW = (0, https_1.onRequest)({ cors: true, memory: '2GiB', timeoutSeconds: 540 }, async (req, res) => {
    const apiKey = req.headers['x-api-key'] || req.query.key;
    const expectedKey = process.env.INGESTION_API_KEY;
    if (expectedKey && apiKey !== expectedKey) {
        res.status(401).json({ error: 'Unauthorized - provide ?key=YOUR_API_KEY' });
        return;
    }
    // Parameters
    const startPage = parseInt(req.query.startPage) || 1;
    const endPage = parseInt(req.query.endPage) || 10;
    const skipExisting = req.query.skipExisting !== 'false';
    firebase_functions_1.logger.info(`[FullBackfill] Starting pages ${startPage}-${endPage} (skipExisting=${skipExisting})...`);
    const axios = (0, utils_1.getAxios)();
    const cheerio = (0, utils_1.getCheerio)();
    const db = (0, utils_1.getDb)();
    // Region detection keywords
    const REGION_KEYWORDS = {
        'ukraine': ['ukraine', 'kyiv', 'zelensky', 'donbas', 'kharkiv', 'crimea', 'ukrainian'],
        'russia': ['russia', 'putin', 'kremlin', 'moscow', 'russian'],
        'iran': ['iran', 'tehran', 'irgc', 'khamenei', 'iranian', 'persian'],
        'israel': ['israel', 'idf', 'netanyahu', 'israeli', 'jerusalem', 'tel aviv'],
        'gaza': ['gaza', 'hamas', 'rafah', 'palestinian'],
        'yemen': ['yemen', 'houthi', 'houthis', 'sanaa'],
        'syria': ['syria', 'assad', 'damascus', 'syrian', 'idlib'],
        'iraq': ['iraq', 'iraqi', 'baghdad', 'mosul', 'basra'],
        'china': ['china', 'beijing', 'pla', 'chinese', 'prc'],
        'taiwan': ['taiwan', 'taipei', 'taiwanese'],
        'korea': ['north korea', 'pyongyang', 'kim jong', 'dprk', 'korean peninsula'],
        'afghanistan': ['afghanistan', 'afghan', 'kabul', 'taliban'],
        'lebanon': ['lebanon', 'hezbollah', 'lebanese', 'beirut']
    };
    try {
        // Get existing good reports to skip
        const existingUrls = new Set();
        if (skipExisting) {
            const rawSnap = await db.ref('raw_articles/isw').once('value');
            if (rawSnap.exists()) {
                for (const [, data] of Object.entries(rawSnap.val())) {
                    if (data.wordCount >= 500 && data.url) {
                        // Normalize URL for comparison
                        const normalized = data.url.toLowerCase()
                            .replace(/^https?:\/\/(www\.)?/, '')
                            .replace(/\/$/, '');
                        existingUrls.add(normalized);
                    }
                }
            }
            firebase_functions_1.logger.info(`[FullBackfill] Found ${existingUrls.size} existing good reports to skip`);
        }
        // 1. Collect ALL report URLs from specified page range
        const allReports = [];
        for (let page = startPage; page <= endPage; page++) {
            const url = page === 1
                ? 'https://understandingwar.org/research/'
                : `https://understandingwar.org/research/?_paged=${page}`;
            firebase_functions_1.logger.info(`[FullBackfill] Scanning page ${page}/${endPage}...`);
            try {
                const response = await axios.get(url, { timeout: 30000, headers: SCRAPE_HEADERS });
                const $ = cheerio.load(response.data);
                let foundOnPage = 0;
                // Find ALL "READ MORE" links or article links
                $('a').each((_, el) => {
                    const href = $(el).attr('href');
                    const linkText = $(el).text().trim();
                    if (!href)
                        return;
                    // Match any /research/ subpath that looks like an article
                    // e.g., /research/middle-east/iran-update-december-12-2025/
                    // e.g., /research/russia-ukraine/russian-offensive-campaign-assessment-december-13-2025/
                    if (href.includes('/research/') &&
                        !href.endsWith('/research/') &&
                        !href.includes('?_paged=') &&
                        (href.includes('-') || href.includes('update') || href.includes('assessment'))) {
                        const fullUrl = href.startsWith('http') ? href : `https://understandingwar.org${href}`;
                        // Normalize for comparison
                        const normalized = fullUrl.toLowerCase()
                            .replace(/^https?:\/\/(www\.)?/, '')
                            .replace(/\/$/, '');
                        // Skip if already collected
                        if (allReports.some(r => r.url.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') === normalized))
                            return;
                        // Skip if already have good version
                        if (skipExisting && existingUrls.has(normalized))
                            return;
                        // Get title from nearby h2/h3 or the link itself
                        const parent = $(el).closest('article, .card, .research-item, div');
                        const title = parent.find('h2, h3, h4').first().text().trim() || linkText || '';
                        allReports.push({ url: fullUrl, title });
                        foundOnPage++;
                    }
                });
                firebase_functions_1.logger.info(`[FullBackfill] Page ${page}: found ${foundOnPage} new reports`);
                await (0, utils_1.sleep)(800);
            }
            catch (err) {
                firebase_functions_1.logger.error(`[FullBackfill] Page ${page} failed:`, err.message);
            }
        }
        firebase_functions_1.logger.info(`[FullBackfill] Total reports to fetch: ${allReports.length}`);
        // 2. Fetch each report
        const results = {
            pagesScanned: `${startPage}-${endPage}`,
            found: allReports.length,
            fetched: 0,
            failed: 0,
            skippedShort: 0,
            skippedExisting: existingUrls.size,
            byRegion: {},
            totalWords: 0,
            errors: []
        };
        for (let i = 0; i < allReports.length; i++) {
            const reportInfo = allReports[i];
            try {
                firebase_functions_1.logger.info(`[FullBackfill] [${i + 1}/${allReports.length}] Fetching: ${reportInfo.url}`);
                const response = await axios.get(reportInfo.url, { timeout: 30000, headers: SCRAPE_HEADERS });
                const $ = cheerio.load(response.data);
                // Remove noise
                $('.sidebar, nav, footer, script, style, .share-buttons, .social, .related-posts, .comments').remove();
                // Get title
                const title = $('h1').first().text().trim() || reportInfo.title || 'Unknown';
                // Extract ALL content - try multiple selectors
                const paragraphs = [];
                // Primary content selectors
                const contentSelectors = [
                    '.field-name-body p',
                    '.body-content p',
                    'article p',
                    '.node-content p',
                    '.entry-content p',
                    '.post-content p',
                    'main p'
                ];
                for (const selector of contentSelectors) {
                    $(selector).each((_, el) => {
                        const text = $(el).text().trim();
                        if (text && text.length > 30) {
                            // Avoid duplicates
                            if (!paragraphs.some(p => p.includes(text.substring(0, 50)) || text.includes(p.substring(0, 50)))) {
                                paragraphs.push(text);
                            }
                        }
                    });
                }
                // Also try to get content from main content divs if paragraphs are sparse
                if (paragraphs.length < 5) {
                    $('.field-name-body, .body-content, .entry-content, article').each((_, el) => {
                        const text = $(el).text().trim();
                        if (text.length > 500) {
                            text.split(/\n\n+/).forEach(p => {
                                const trimmed = p.trim();
                                if (trimmed.length > 50 && !paragraphs.some(existing => existing.includes(trimmed.substring(0, 50)) || trimmed.includes(existing.substring(0, 50)))) {
                                    paragraphs.push(trimmed);
                                }
                            });
                        }
                    });
                }
                const fullText = paragraphs.join('\n\n');
                const wordCount = fullText.split(/\s+/).length;
                if (wordCount < 200) {
                    firebase_functions_1.logger.warn(`[FullBackfill] Skipped (${wordCount} words): ${reportInfo.url}`);
                    results.skippedShort++;
                    continue;
                }
                // Detect regions from content
                const textLower = (title + ' ' + fullText).toLowerCase();
                const regions = [];
                for (const [region, keywords] of Object.entries(REGION_KEYWORDS)) {
                    if (keywords.some(kw => textLower.includes(kw))) {
                        regions.push(region);
                    }
                }
                // Default to 'general' if no regions detected
                if (regions.length === 0) {
                    regions.push('general');
                }
                // Store in raw_articles
                const articleId = `isw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                await db.ref(`raw_articles/isw/${articleId}`).set({
                    id: articleId,
                    url: reportInfo.url,
                    title,
                    fullText,
                    wordCount,
                    source: 'ISW',
                    sourceType: 'analysis',
                    reliabilityTier: 'tier1',
                    fetchedAt: Date.now(),
                    regions
                });
                // Store in osint_packets for each region
                for (const region of regions) {
                    await db.ref(`osint_packets/${region}/packets/${articleId}-${region}`).set({
                        id: `${articleId}-${region}`,
                        title,
                        summary: fullText.substring(0, 500),
                        fullText,
                        wordCount,
                        source: 'ISW',
                        sourceType: 'analysis',
                        reliabilityTier: 'tier1',
                        url: reportInfo.url,
                        region,
                        timestamp: Date.now(),
                        reliability: 0.90,
                        quality: wordCount >= 1000 ? 'high' : 'medium',
                        normalized: true
                    });
                    results.byRegion[region] = (results.byRegion[region] || 0) + 1;
                }
                results.fetched++;
                results.totalWords += wordCount;
                firebase_functions_1.logger.info(`[FullBackfill] ✅ "${title.substring(0, 50)}..." - ${wordCount} words - ${regions.join(', ')}`);
                // Rate limit - be nice to ISW
                await (0, utils_1.sleep)(1500);
            }
            catch (err) {
                results.failed++;
                if (results.errors.length < 20) {
                    results.errors.push(`${reportInfo.url}: ${err.message}`);
                }
                firebase_functions_1.logger.error(`[FullBackfill] Failed: ${reportInfo.url}:`, err.message);
            }
        }
        // Log result
        await db.ref(`backfill_logs/isw/${Date.now()}`).set(Object.assign(Object.assign({}, results), { timestamp: Date.now() }));
        res.json({
            success: true,
            message: `Backfilled ${results.fetched} ISW reports with ${results.totalWords} total words (pages ${startPage}-${endPage})`,
            results,
            nextBatch: endPage < 173 ? `?startPage=${endPage + 1}&endPage=${Math.min(endPage + 20, 173)}&key=YOUR_KEY` : null
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[FullBackfill] Failed:', error);
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=isw-audit.js.map