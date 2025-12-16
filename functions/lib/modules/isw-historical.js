"use strict";
/**
 * Historical ISW Archive Scraper
 *
 * Scrapes historical ISW (Institute for the Study of War) reports
 * using pagination-based crawling of understandingwar.org/research/
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.testISWScrape = exports.getScrapeProgress = exports.getISWReportTypes = exports.getISWArchives = exports.scrapeISWByDate = exports.scrapeISWArchive = exports.scrapeISWFromListing = exports.getISWArchiveUrls = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const rag_system_1 = require("./rag-system");
const OPENAI_API_KEY = (0, params_1.defineSecret)('OPENAI_API_KEY');
const PINECONE_API_KEY = (0, params_1.defineSecret)('PINECONE_API_KEY');
// ============================================================
// ISW ARCHIVE CONFIGURATION
// ============================================================
// PRIMARY ISW RESEARCH URL - has all reports with pagination
const ISW_RESEARCH_BASE = 'https://understandingwar.org/research/';
// Report type configurations for listing-based scraping
const LISTING_PAGES = {
    ukraine: {
        baseUrl: ISW_RESEARCH_BASE,
        pattern: /russian-offensive-campaign-assessment/i,
        regions: ['ukraine', 'russia']
    },
    iran: {
        baseUrl: ISW_RESEARCH_BASE,
        pattern: /iran-update/i,
        regions: ['iran', 'israel', 'gaza', 'yemen']
    },
    china: {
        baseUrl: ISW_RESEARCH_BASE,
        pattern: /china-taiwan/i,
        regions: ['china', 'taiwan']
    },
    all: {
        baseUrl: ISW_RESEARCH_BASE,
        pattern: /backgrounder/i,
        regions: ['ukraine', 'russia', 'iran', 'israel', 'gaza', 'yemen', 'china', 'taiwan']
    }
};
// CriticalThreats.org URL patterns (AEI mirror of ISW)
const REPORT_TYPES = {
    ukraine: {
        name: 'Russian Offensive Campaign Assessment',
        slug: 'russian-offensive-campaign-assessment',
        regions: ['ukraine', 'russia'],
        startDate: '2022-02-24',
        frequency: 'daily'
    },
    iran: {
        name: 'Iran Update',
        slug: 'iran-update',
        regions: ['iran', 'israel', 'gaza', 'yemen'],
        startDate: '2023-10-07',
        frequency: 'daily'
    },
    china: {
        name: 'China Taiwan Weekly Update',
        slug: 'china-taiwan-weekly-update',
        regions: ['china', 'taiwan'],
        startDate: '2023-07-01',
        frequency: 'weekly'
    }
};
function constructCriticalThreatsUrl(date, reportType = 'ukraine') {
    var _a;
    const months = ['january', 'february', 'march', 'april', 'may', 'june',
        'july', 'august', 'september', 'october', 'november', 'december'];
    const month = months[date.getMonth()];
    const day = date.getDate();
    const year = date.getFullYear();
    const slug = ((_a = REPORT_TYPES[reportType]) === null || _a === void 0 ? void 0 : _a.slug) || 'russian-offensive-campaign-assessment';
    return `https://www.criticalthreats.org/analysis/${slug}-${month}-${day}-${year}`;
}
// Region detection from title
const REGION_KEYWORDS = {
    'ukraine': ['ukraine', 'russian offensive', 'kyiv', 'donbas', 'kharkiv', 'pokrovsk', 'bakhmut', 'zaporizhzhia'],
    'russia': ['russia', 'kremlin', 'putin', 'moscow', 'russian military'],
    'iran': ['iran', 'tehran', 'irgc', 'iranian'],
    'israel': ['israel', 'idf', 'netanyahu', 'tel aviv'],
    'gaza': ['gaza', 'hamas', 'palestinian'],
    'syria': ['syria', 'assad', 'damascus'],
    'china': ['china', 'prc', 'beijing', 'pla'],
    'taiwan': ['taiwan', 'taipei', 'tsmc', 'cross-strait'],
    'yemen': ['yemen', 'houthi', 'houthis', 'ansar allah', 'sanaa']
};
function detectRegionFromTitle(title) {
    const titleLower = title.toLowerCase();
    for (const [region, keywords] of Object.entries(REGION_KEYWORDS)) {
        if (keywords.some(kw => titleLower.includes(kw))) {
            return region;
        }
    }
    return 'general';
}
// Headers for scraping
const SCRAPE_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Cache-Control': 'no-cache'
};
// ============================================================
// CORE SCRAPING FUNCTIONS
// ============================================================
async function fetchWithRetry(url, maxRetries = 3) {
    const axios = (0, utils_1.getAxios)();
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            firebase_functions_1.logger.info(`Fetch attempt ${attempt} for ${url}`);
            const response = await axios.get(url, {
                timeout: 30000,
                headers: SCRAPE_HEADERS,
                maxRedirects: 5,
                validateStatus: (status) => status < 500
            });
            if (response.status === 403 || response.status === 429) {
                firebase_functions_1.logger.warn(`Rate limited (${response.status}) for ${url}`);
                if (attempt < maxRetries) {
                    await (0, utils_1.sleep)(5000 * attempt);
                    continue;
                }
                return null;
            }
            if (response.status >= 400) {
                firebase_functions_1.logger.warn(`HTTP ${response.status} for ${url}`);
                return null;
            }
            return response.data;
        }
        catch (error) {
            firebase_functions_1.logger.warn(`Fetch attempt ${attempt} failed: ${error.message}`);
            if (attempt < maxRetries) {
                await (0, utils_1.sleep)(2000 * attempt);
            }
        }
    }
    return null;
}
/**
 * Scrape a single ISW report page
 */
async function scrapeISWReportPage(url) {
    const cheerio = (0, utils_1.getCheerio)();
    try {
        const html = await fetchWithRetry(url);
        if (!html)
            return null;
        const $ = cheerio.load(html);
        // Extract title
        let title = $('h1.page-title').text().trim() ||
            $('h1').first().text().trim() ||
            $('title').text().trim();
        // Extract date from URL or content
        let publishedDate = '';
        const dateMatch = url.match(/(\w+)-(\d{1,2})-(\d{4})/);
        if (dateMatch) {
            const months = {
                'january': '01', 'february': '02', 'march': '03', 'april': '04',
                'may': '05', 'june': '06', 'july': '07', 'august': '08',
                'september': '09', 'october': '10', 'november': '11', 'december': '12'
            };
            const month = months[dateMatch[1].toLowerCase()] || '01';
            const day = dateMatch[2].padStart(2, '0');
            publishedDate = `${dateMatch[3]}-${month}-${day}`;
        }
        // Extract main content
        let fullText = '';
        const contentSelectors = [
            '.field--name-body',
            '.node__content',
            'article .content',
            '.entry-content',
            'main article',
            '.post-content'
        ];
        for (const selector of contentSelectors) {
            const content = $(selector).text().trim();
            if (content && content.length > 500) {
                fullText = content;
                break;
            }
        }
        if (!fullText) {
            $('script, style, nav, header, footer, .sidebar').remove();
            fullText = $('body').text().trim();
        }
        // Clean up text
        fullText = fullText
            .replace(/\s+/g, ' ')
            .replace(/\n\s*\n/g, '\n\n')
            .trim();
        if (fullText.length < 500) {
            firebase_functions_1.logger.warn(`Content too short for ${url}: ${fullText.length} chars`);
            return null;
        }
        return {
            title,
            url,
            publishedDate,
            fullText,
            wordCount: fullText.split(/\s+/).length
        };
    }
    catch (error) {
        firebase_functions_1.logger.error(`Error scraping ${url}: ${error.message}`);
        return null;
    }
}
/**
 * Process and store a scraped report in RAG system
 */
async function processAndStoreReport(report, regions, openaiKey, pineconeKey) {
    try {
        const db = (0, utils_1.getFirestore)();
        const docId = `isw_${report.publishedDate}_${Date.now()}`;
        // Check if already processed
        const existingDoc = await db.collection('isw_reports').doc(docId).get();
        if (existingDoc.exists) {
            firebase_functions_1.logger.info(`Report already processed: ${report.url}`);
            return { success: true, chunks: 0 };
        }
        // Process into chunks
        const chunks = (0, rag_system_1.processDocument)(report.fullText, {
            source: 'ISW',
            sourceReliability: 0.88,
            title: report.title,
            url: report.url,
            publishedDate: report.publishedDate,
            region: regions[0] || 'general'
        });
        // Generate embeddings and store
        const vectors = await (0, rag_system_1.chunksToVectors)(chunks, openaiKey);
        const pinecone = new rag_system_1.PineconeClient(pineconeKey);
        await pinecone.upsert(vectors);
        // Store metadata in Firestore
        await db.collection('isw_reports').doc(docId).set({
            title: report.title,
            url: report.url,
            publishedDate: report.publishedDate,
            wordCount: report.wordCount,
            chunkCount: chunks.length,
            regions: regions,
            processedAt: Date.now()
        });
        firebase_functions_1.logger.info(`Stored report: ${report.title} (${chunks.length} chunks)`);
        return { success: true, chunks: chunks.length };
    }
    catch (error) {
        firebase_functions_1.logger.error(`Error processing report: ${error.message}`);
        return { success: false, chunks: 0 };
    }
}
// ============================================================
// PAGINATION-BASED CRAWLING (NEW APPROACH)
// ============================================================
/**
 * Crawl ISW research pages and build URL list
 */
async function crawlISWResearchPages(reportType = 'ukraine', maxPages = 200) {
    const cheerio = (0, utils_1.getCheerio)();
    const config = LISTING_PAGES[reportType] || LISTING_PAGES.ukraine;
    const allUrls = [];
    let emptyPages = 0;
    firebase_functions_1.logger.info(`Crawling ISW research pages for ${reportType}...`);
    for (let page = 1; page <= maxPages; page++) {
        const pageUrl = page === 1
            ? config.baseUrl
            : `${config.baseUrl}?_paged=${page}`;
        firebase_functions_1.logger.info(`Fetching page ${page}: ${pageUrl}`);
        const html = await fetchWithRetry(pageUrl);
        if (!html) {
            emptyPages++;
            if (emptyPages >= 3) {
                firebase_functions_1.logger.info(`Stopping after ${emptyPages} empty pages`);
                break;
            }
            continue;
        }
        const $ = cheerio.load(html);
        let foundOnPage = 0;
        // Find all links matching our pattern
        $('a[href]').each((_, el) => {
            const href = $(el).attr('href');
            if (href && config.pattern.test(href)) {
                // Normalize URL
                let fullUrl = href;
                if (href.startsWith('/')) {
                    fullUrl = `https://understandingwar.org${href}`;
                }
                else if (!href.startsWith('http')) {
                    fullUrl = `https://understandingwar.org/${href}`;
                }
                if (!allUrls.includes(fullUrl)) {
                    allUrls.push(fullUrl);
                    foundOnPage++;
                }
            }
        });
        // Also check for CriticalThreats links
        $('a[href*="criticalthreats.org"]').each((_, el) => {
            const href = $(el).attr('href');
            if (href && config.pattern.test(href)) {
                if (!allUrls.includes(href)) {
                    allUrls.push(href);
                    foundOnPage++;
                }
            }
        });
        firebase_functions_1.logger.info(`Page ${page}: found ${foundOnPage} URLs (total: ${allUrls.length})`);
        if (foundOnPage === 0) {
            emptyPages++;
            if (emptyPages >= 3) {
                firebase_functions_1.logger.info(`Stopping after ${emptyPages} consecutive empty pages`);
                break;
            }
        }
        else {
            emptyPages = 0;
        }
        // Rate limiting
        await (0, utils_1.sleep)(1500);
    }
    firebase_functions_1.logger.info(`Crawling complete: found ${allUrls.length} URLs for ${reportType}`);
    return allUrls;
}
// ============================================================
// EXPORTED CLOUD FUNCTIONS
// ============================================================
/**
 * Get ISW archive URLs by crawling paginated research pages
 */
exports.getISWArchiveUrls = (0, https_1.onRequest)({
    timeoutSeconds: 540,
    memory: '1GiB'
}, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const reportType = req.query.reportType || 'ukraine';
        const forceRefresh = req.query.forceRefresh === 'true';
        const db = (0, utils_1.getFirestore)();
        // Check cache first
        const cacheKey = `isw_urls_${reportType}`;
        const cacheDoc = await db.collection('isw_url_cache').doc(cacheKey).get();
        if (!forceRefresh && cacheDoc.exists) {
            const cached = cacheDoc.data();
            if (cached && cached.urls && (Date.now() - cached.cachedAt) < 86400000) {
                res.json({
                    success: true,
                    source: 'cache',
                    reportType,
                    urlCount: cached.urls.length,
                    cachedAt: new Date(cached.cachedAt).toISOString(),
                    sampleUrls: cached.urls.slice(0, 50)
                });
                return;
            }
        }
        // Crawl pages
        const urls = await crawlISWResearchPages(reportType, 200);
        // Cache results
        await db.collection('isw_url_cache').doc(cacheKey).set({
            urls,
            reportType,
            cachedAt: Date.now(),
            urlCount: urls.length
        });
        res.json({
            success: true,
            source: 'fresh_crawl',
            reportType,
            urlCount: urls.length,
            sampleUrls: urls.slice(0, 50)
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('getISWArchiveUrls error:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * Scrape ISW reports from cached URL listing
 */
exports.scrapeISWFromListing = (0, https_1.onRequest)({
    timeoutSeconds: 540,
    memory: '2GiB',
    secrets: [OPENAI_API_KEY, PINECONE_API_KEY]
}, async (req, res) => {
    var _a;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const reportType = req.query.reportType || 'ukraine';
        const batchSize = Math.min(parseInt(req.query.batchSize) || 10, 50);
        const db = (0, utils_1.getFirestore)();
        const config = LISTING_PAGES[reportType] || LISTING_PAGES.ukraine;
        // Get cached URLs
        const cacheKey = `isw_urls_${reportType}`;
        const cacheDoc = await db.collection('isw_url_cache').doc(cacheKey).get();
        if (!cacheDoc.exists || !((_a = cacheDoc.data()) === null || _a === void 0 ? void 0 : _a.urls)) {
            res.status(400).json({
                error: 'No cached URLs found. Run getISWArchiveUrls first.',
                hint: `Call getISWArchiveUrls?reportType=${reportType}&forceRefresh=true`
            });
            return;
        }
        const allUrls = cacheDoc.data().urls;
        // Get progress
        const progressKey = `isw_listing_progress_${reportType}`;
        const progressDoc = await db.collection('scrape_progress').doc(progressKey).get();
        const progress = progressDoc.exists ? progressDoc.data() : {
            processedUrls: [],
            failedUrls: [],
            startedAt: Date.now()
        };
        const processedSet = new Set(progress.processedUrls || []);
        const failedSet = new Set(progress.failedUrls || []);
        // Find unprocessed URLs
        const pendingUrls = allUrls.filter(url => !processedSet.has(url) && !failedSet.has(url));
        if (pendingUrls.length === 0) {
            res.json({
                success: true,
                message: 'All URLs processed!',
                stats: {
                    total: allUrls.length,
                    processed: processedSet.size,
                    failed: failedSet.size
                }
            });
            return;
        }
        // Process batch
        const batch = pendingUrls.slice(0, batchSize);
        const results = {
            processed: 0,
            failed: 0,
            chunks: 0,
            urls: []
        };
        for (const url of batch) {
            firebase_functions_1.logger.info(`Processing: ${url}`);
            const report = await scrapeISWReportPage(url);
            if (report) {
                const storeResult = await processAndStoreReport(report, config.regions, OPENAI_API_KEY.value(), PINECONE_API_KEY.value());
                if (storeResult.success) {
                    processedSet.add(url);
                    results.processed++;
                    results.chunks += storeResult.chunks;
                    results.urls.push(url);
                }
                else {
                    failedSet.add(url);
                    results.failed++;
                }
            }
            else {
                failedSet.add(url);
                results.failed++;
            }
            // Rate limiting
            await (0, utils_1.sleep)(1500);
        }
        // Update progress
        await db.collection('scrape_progress').doc(progressKey).set({
            processedUrls: Array.from(processedSet),
            failedUrls: Array.from(failedSet),
            startedAt: progress.startedAt,
            updatedAt: Date.now(),
            reportType
        });
        res.json({
            success: true,
            batch: {
                processed: results.processed,
                failed: results.failed,
                chunks: results.chunks,
                urls: results.urls
            },
            progress: {
                total: allUrls.length,
                processed: processedSet.size,
                failed: failedSet.size,
                remaining: allUrls.length - processedSet.size - failedSet.size
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('scrapeISWFromListing error:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * Scrape ISW archive using date-based URL generation
 */
exports.scrapeISWArchive = (0, https_1.onRequest)({
    timeoutSeconds: 540,
    memory: '2GiB',
    secrets: [OPENAI_API_KEY, PINECONE_API_KEY]
}, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const reportType = req.query.reportType || 'ukraine';
        const startDateStr = req.query.startDate;
        const endDateStr = req.query.endDate;
        const batchSize = Math.min(parseInt(req.query.batchSize) || 10, 30);
        const config = REPORT_TYPES[reportType];
        if (!config) {
            res.status(400).json({
                error: `Invalid report type: ${reportType}`,
                validTypes: Object.keys(REPORT_TYPES)
            });
            return;
        }
        const db = (0, utils_1.getFirestore)();
        const progressKey = `isw_scrape_${reportType}`;
        // Get or initialize progress
        const progressDoc = await db.collection('scrape_progress').doc(progressKey).get();
        let progress;
        if (progressDoc.exists && !startDateStr) {
            progress = progressDoc.data();
        }
        else {
            const startDate = startDateStr || config.startDate;
            progress = {
                source: 'criticalthreats',
                region: reportType,
                totalFound: 0,
                processed: 0,
                failed: 0,
                lastProcessedUrl: '',
                lastProcessedDate: startDate,
                startedAt: Date.now(),
                updatedAt: Date.now()
            };
        }
        // Generate URLs for this batch
        const startDate = new Date(progress.lastProcessedDate);
        startDate.setDate(startDate.getDate() + 1);
        const endDate = endDateStr ? new Date(endDateStr) : new Date();
        if (startDate > endDate) {
            res.json({
                success: true,
                message: 'Scraping complete - reached end date',
                progress
            });
            return;
        }
        // Generate batch of URLs
        const batchEndDate = new Date(startDate);
        batchEndDate.setDate(batchEndDate.getDate() + batchSize - 1);
        if (batchEndDate > endDate) {
            batchEndDate.setTime(endDate.getTime());
        }
        const urls = [];
        const current = new Date(startDate);
        while (current <= batchEndDate) {
            urls.push({
                url: constructCriticalThreatsUrl(current, reportType),
                date: current.toISOString().split('T')[0]
            });
            current.setDate(current.getDate() + 1);
        }
        firebase_functions_1.logger.info(`Processing ${urls.length} URLs from ${startDate.toISOString().split('T')[0]} to ${batchEndDate.toISOString().split('T')[0]}`);
        const results = {
            processed: 0,
            failed: 0,
            skipped: 0,
            chunks: 0,
            reports: []
        };
        for (const { url, date } of urls) {
            firebase_functions_1.logger.info(`Scraping: ${url}`);
            const report = await scrapeISWReportPage(url);
            if (report) {
                const storeResult = await processAndStoreReport(report, config.regions, OPENAI_API_KEY.value(), PINECONE_API_KEY.value());
                if (storeResult.success) {
                    results.processed++;
                    results.chunks += storeResult.chunks;
                    results.reports.push(report.title);
                    progress.totalFound++;
                }
                else {
                    results.failed++;
                }
            }
            else {
                results.skipped++;
            }
            progress.lastProcessedDate = date;
            progress.lastProcessedUrl = url;
            progress.processed++;
            progress.updatedAt = Date.now();
            await (0, utils_1.sleep)(1500);
        }
        // Save progress
        await db.collection('scrape_progress').doc(progressKey).set(progress);
        res.json({
            success: true,
            batch: {
                processed: results.processed,
                failed: results.failed,
                skipped: results.skipped,
                chunks: results.chunks,
                reports: results.reports
            },
            progress: {
                lastDate: progress.lastProcessedDate,
                totalFound: progress.totalFound,
                totalProcessed: progress.processed
            },
            nextBatch: batchEndDate < endDate ? {
                hint: `Call again to continue from ${progress.lastProcessedDate}`
            } : {
                message: 'Reached end date'
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('scrapeISWArchive error:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * Scrape a specific date
 */
exports.scrapeISWByDate = (0, https_1.onRequest)({
    timeoutSeconds: 300,
    memory: '1GiB',
    secrets: [OPENAI_API_KEY, PINECONE_API_KEY]
}, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const dateStr = req.query.date;
        const reportType = req.query.reportType || 'ukraine';
        if (!dateStr) {
            res.status(400).json({ error: 'date parameter required (YYYY-MM-DD)' });
            return;
        }
        const config = REPORT_TYPES[reportType];
        if (!config) {
            res.status(400).json({ error: `Invalid report type: ${reportType}` });
            return;
        }
        const date = new Date(dateStr);
        const url = constructCriticalThreatsUrl(date, reportType);
        firebase_functions_1.logger.info(`Scraping ${reportType} report for ${dateStr}: ${url}`);
        const report = await scrapeISWReportPage(url);
        if (!report) {
            res.json({
                success: false,
                message: `No report found for ${dateStr}`,
                url
            });
            return;
        }
        const storeResult = await processAndStoreReport(report, config.regions, OPENAI_API_KEY.value(), PINECONE_API_KEY.value());
        res.json({
            success: storeResult.success,
            report: {
                title: report.title,
                url: report.url,
                date: report.publishedDate,
                wordCount: report.wordCount,
                chunks: storeResult.chunks
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('scrapeISWByDate error:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * Get available ISW archives info
 */
exports.getISWArchives = (0, https_1.onRequest)(async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    res.json({
        reportTypes: REPORT_TYPES,
        listingPages: Object.keys(LISTING_PAGES),
        sources: {
            primary: 'https://understandingwar.org/research/',
            mirror: 'https://www.criticalthreats.org/analysis/'
        },
        usage: {
            pagination: {
                step1: 'GET /getISWArchiveUrls?reportType=ukraine&forceRefresh=true',
                step2: 'GET /scrapeISWFromListing?reportType=ukraine&batchSize=10'
            },
            dateBased: {
                single: 'GET /scrapeISWByDate?date=2024-01-15&reportType=ukraine',
                batch: 'GET /scrapeISWArchive?reportType=ukraine&batchSize=10'
            }
        }
    });
});
/**
 * Get report type info
 */
exports.getISWReportTypes = (0, https_1.onRequest)(async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    res.json({
        types: REPORT_TYPES,
        listingPatterns: Object.fromEntries(Object.entries(LISTING_PAGES).map(([k, v]) => [k, v.pattern.toString()]))
    });
});
/**
 * Get scraping progress
 */
exports.getScrapeProgress = (0, https_1.onRequest)(async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getFirestore)();
        const progressDocs = await db.collection('scrape_progress').get();
        const progress = {};
        progressDocs.forEach(doc => {
            progress[doc.id] = doc.data();
        });
        // Get URL cache stats
        const cacheDocs = await db.collection('isw_url_cache').get();
        const caches = {};
        cacheDocs.forEach(doc => {
            var _a;
            const data = doc.data();
            caches[doc.id] = {
                urlCount: ((_a = data.urls) === null || _a === void 0 ? void 0 : _a.length) || 0,
                cachedAt: data.cachedAt ? new Date(data.cachedAt).toISOString() : null
            };
        });
        res.json({ progress, urlCaches: caches });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
/**
 * Test ISW scraping
 */
exports.testISWScrape = (0, https_1.onRequest)({
    timeoutSeconds: 120,
    memory: '512MiB'
}, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const url = req.query.url;
        if (!url) {
            // Test with a known working URL
            const testDate = new Date('2024-12-01');
            const testUrl = constructCriticalThreatsUrl(testDate, 'ukraine');
            res.json({
                message: 'Provide a URL to test',
                exampleUrl: testUrl,
                usage: `GET /testISWScrape?url=${encodeURIComponent(testUrl)}`
            });
            return;
        }
        firebase_functions_1.logger.info(`Testing scrape for: ${url}`);
        const report = await scrapeISWReportPage(url);
        if (report) {
            res.json({
                success: true,
                report: {
                    title: report.title,
                    url: report.url,
                    date: report.publishedDate,
                    wordCount: report.wordCount,
                    preview: report.fullText.substring(0, 500) + '...'
                }
            });
        }
        else {
            res.json({
                success: false,
                message: 'Could not scrape report',
                url
            });
        }
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=isw-historical.js.map