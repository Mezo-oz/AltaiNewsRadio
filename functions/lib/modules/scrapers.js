"use strict";
/**
 * Scrapers Module
 *
 * Daily intelligence scrapers and manual triggers.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.backfillIntel = exports.emergencyBackfill = exports.checkIntelHealth = exports.intelHeartbeat = exports.getIngestionStatus = exports.getDataLineage = exports.getScraperHealth = exports.runISWScraperNow = exports.runScrapersNow = exports.runDailyScraper = exports.REGION_SEARCH_TERMS = exports.SOURCE_MATRIX = void 0;
exports.getSourceConfig = getSourceConfig;
exports.scrapeISW = scrapeISW;
exports.scrapeReuters = scrapeReuters;
exports.scrapeGenericNews = scrapeGenericNews;
exports.ingestReports = ingestReports;
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const types_1 = require("../types");
const OPENAI_API_KEY = (0, params_1.defineSecret)('OPENAI_API_KEY');
function detectRegionFromContent(title, content) {
    const text = `${title} ${content}`.toLowerCase();
    // First check if it matches any existing region
    const existingRegionKeywords = {
        ukraine: ['ukraine', 'kyiv', 'zelensky', 'donbas', 'crimea', 'kharkiv', 'odesa'],
        israel: ['israel', 'idf', 'netanyahu', 'tel aviv', 'jerusalem', 'west bank'],
        gaza: ['gaza', 'hamas', 'palestinian', 'rafah'],
        iran: ['iran', 'tehran', 'irgc', 'ayatollah', 'khamenei'],
        china: ['china', 'taiwan', 'beijing', 'pla', 'xi jinping', 'south china sea'],
        yemen: ['yemen', 'houthi', 'sanaa', 'aden'],
        syria: ['syria', 'assad', 'damascus', 'idlib', 'aleppo'],
        korea: ['north korea', 'kim jong', 'pyongyang', 'korean peninsula'],
        venezuela: ['venezuela', 'maduro', 'caracas'],
        middle_east: ['middle east', 'gulf', 'arab'],
    };
    for (const [region, keywords] of Object.entries(existingRegionKeywords)) {
        if (keywords.some(kw => text.includes(kw))) {
            return { regionId: region, regionName: region.replace('_', ' '), country: region, isEmerging: false };
        }
    }
    // Check for emerging conflict keywords
    const hasConflictKeyword = types_1.EMERGING_CONFLICT_KEYWORDS.some(kw => text.includes(kw.toLowerCase()));
    if (hasConflictKeyword) {
        // Try to identify the country
        for (const [country, regionId] of Object.entries(types_1.COUNTRY_REGION_MAP)) {
            if (text.includes(country.toLowerCase())) {
                // Determine conflict type
                let conflictType = 'conflict';
                if (text.includes('coup'))
                    conflictType = 'coup';
                else if (text.includes('civil war'))
                    conflictType = 'civil_war';
                else if (text.includes('insurgency') || text.includes('rebellion'))
                    conflictType = 'insurgency';
                else if (text.includes('terrorist') || text.includes('attack'))
                    conflictType = 'terrorism';
                return {
                    regionId,
                    regionName: country.charAt(0).toUpperCase() + country.slice(1),
                    country,
                    isEmerging: true,
                    conflictType
                };
            }
        }
    }
    return null;
}
async function ensureRegionExists(regionId, regionName, conflictType) {
    const db = (0, utils_1.getDb)();
    const regionRef = db.ref(`regions/${regionId}`);
    const snap = await regionRef.once('value');
    if (!snap.exists()) {
        firebase_functions_1.logger.info(`Creating new region: ${regionId} (${regionName})`);
        await regionRef.set({
            id: regionId,
            name: regionName,
            displayName: regionName,
            conflictType: conflictType || 'emerging',
            createdAt: Date.now(),
            isEmerging: true,
            active: true,
            description: `Emerging conflict situation in ${regionName}`,
            center: { lat: 0, lng: 0 }, // Will need manual update
            zoom: 6
        });
        // Also create the osint_packets structure
        await db.ref(`osint_packets/${regionId}/meta`).set({
            regionId,
            regionName,
            createdAt: Date.now()
        });
        // Create alert for admin
        await db.ref(`system/alerts/newRegion_${regionId}`).set({
            type: 'new_region',
            regionId,
            regionName,
            conflictType,
            timestamp: Date.now(),
            message: `New conflict region detected: ${regionName}`,
            severity: 'info'
        });
    }
}
// ============================================================
// SOURCE CONFIGURATION
// ============================================================
exports.SOURCE_MATRIX = {
    'ISW': { reliability: 0.85, bias: 'pro-western', type: 'think_tank', baseUrl: 'https://www.understandingwar.org' },
    'Reuters': { reliability: 0.90, bias: 'neutral', type: 'wire_service', baseUrl: 'https://www.reuters.com' },
    'AP': { reliability: 0.90, bias: 'neutral', type: 'wire_service', baseUrl: 'https://apnews.com' },
    'BBC': { reliability: 0.85, bias: 'western', type: 'mainstream', baseUrl: 'https://www.bbc.com' },
    'UK_MOD': { reliability: 0.85, bias: 'western', type: 'government', baseUrl: 'https://twitter.com/DefenceHQ' },
    'Al Jazeera': { reliability: 0.80, bias: 'pro-arab', type: 'mainstream', baseUrl: 'https://www.aljazeera.com' },
    'TASS': { reliability: 0.50, bias: 'pro-russian', type: 'state_media', baseUrl: 'https://tass.com' },
    'AFP': { reliability: 0.88, bias: 'neutral', type: 'wire_service', baseUrl: 'https://www.afp.com' }
};
exports.REGION_SEARCH_TERMS = {
    ukraine: ['ukraine', 'russia', 'kyiv', 'zelensky', 'putin', 'donbas', 'crimea'],
    gaza: ['gaza', 'hamas', 'palestinian', 'rafah', 'israel'],
    israel: ['israel', 'idf', 'netanyahu', 'hezbollah', 'tel-aviv'],
    iran: ['iran', 'tehran', 'irgc', 'nuclear', 'sanctions'],
    china: ['china', 'taiwan', 'beijing', 'pla', 'xi-jinping', 'south-china-sea'],
    yemen: ['yemen', 'houthi', 'red-sea', 'saudi'],
    syria: ['syria', 'assad', 'idlib', 'damascus'],
    korea: ['north-korea', 'kim-jong-un', 'pyongyang', 'korean-peninsula']
};
function getSourceConfig(sourceName) {
    return exports.SOURCE_MATRIX[sourceName] || { reliability: 0.5, bias: 'unknown', type: 'unknown' };
}
async function scrapeISW(region = 'ukraine', limit = 10) {
    const reports = [];
    const cheerio = (0, utils_1.getCheerio)();
    try {
        let url;
        if (region === 'russia_ukraine' || region === 'ukraine') {
            url = 'https://www.understandingwar.org/backgrounder/russian-offensive-campaign-assessment';
        }
        else if (region === 'iran') {
            url = 'https://www.understandingwar.org/backgrounder/iran-update';
        }
        else {
            url = 'https://www.understandingwar.org/publications';
        }
        const html = await (0, utils_1.fetchWithTimeout)(url);
        if (!html)
            return reports;
        const $ = cheerio.load(html);
        const selectors = ['.view-content .views-row', '.views-row', 'article', '.node-teaser'];
        for (const selector of selectors) {
            $(selector).each((i, el) => {
                if (reports.length >= limit)
                    return false;
                const $el = $(el);
                const title = $el.find('h2 a, h3 a, .title a, a.title').first().text().trim();
                const link = $el.find('h2 a, h3 a, .title a, a.title').first().attr('href');
                const snippet = $el.find('.field-content, .teaser, .summary, p').first().text().trim();
                const dateStr = $el.find('.date, .field-name-post-date, time').first().text().trim();
                if (title && link) {
                    const fullUrl = link.startsWith('http') ? link : `https://www.understandingwar.org${link}`;
                    reports.push({
                        headline: title,
                        snippet: snippet.substring(0, 500),
                        url: fullUrl,
                        timestamp: (0, utils_1.parseDate)(dateStr) || Date.now(),
                        source: 'ISW',
                        region
                    });
                }
            });
            if (reports.length > 0)
                break;
        }
        firebase_functions_1.logger.info(`ISW scraper found ${reports.length} reports for ${region}`);
    }
    catch (error) {
        firebase_functions_1.logger.error(`ISW scraper error for ${region}:`, error.message);
    }
    return reports;
}
async function scrapeReuters(region = 'ukraine', limit = 10) {
    const reports = [];
    const cheerio = (0, utils_1.getCheerio)();
    try {
        const searchTerms = exports.REGION_SEARCH_TERMS[region] || [region];
        const term = searchTerms[0];
        const url = `https://www.reuters.com/site-search/?query=${encodeURIComponent(term)}&section=world`;
        const html = await (0, utils_1.fetchWithTimeout)(url);
        if (!html)
            return reports;
        const $ = cheerio.load(html);
        $('article, .search-result, [data-testid="SearchResultsListArticle"]').each((i, el) => {
            if (reports.length >= limit)
                return false;
            const $el = $(el);
            const title = $el.find('h3, h2, .title').first().text().trim();
            const link = $el.find('a').first().attr('href');
            const snippet = $el.find('p, .description').first().text().trim();
            if (title && link) {
                const fullUrl = link.startsWith('http') ? link : `https://www.reuters.com${link}`;
                reports.push({
                    headline: title,
                    snippet: snippet.substring(0, 500),
                    url: fullUrl,
                    timestamp: Date.now(),
                    source: 'Reuters',
                    region
                });
            }
        });
        firebase_functions_1.logger.info(`Reuters scraper found ${reports.length} reports for ${region}`);
    }
    catch (error) {
        firebase_functions_1.logger.error(`Reuters scraper error for ${region}:`, error.message);
    }
    return reports;
}
async function scrapeGenericNews(source, url, region, limit = 10) {
    const reports = [];
    const cheerio = (0, utils_1.getCheerio)();
    try {
        const html = await (0, utils_1.fetchWithTimeout)(url);
        if (!html)
            return reports;
        const $ = cheerio.load(html);
        $('article, .article, .post, .news-item').each((i, el) => {
            if (reports.length >= limit)
                return false;
            const $el = $(el);
            const title = $el.find('h1, h2, h3, .headline, .title').first().text().trim();
            const link = $el.find('a').first().attr('href');
            const snippet = $el.find('p, .summary, .excerpt').first().text().trim();
            if (title && link) {
                reports.push({
                    headline: title,
                    snippet: snippet.substring(0, 500),
                    url: link.startsWith('http') ? link : url + link,
                    timestamp: Date.now(),
                    source,
                    region
                });
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error(`${source} scraper error:`, error.message);
    }
    return reports;
}
// ============================================================
// INGESTION
// ============================================================
async function ingestReports(reports) {
    const db = (0, utils_1.getDb)();
    let ingested = 0;
    let errors = 0;
    for (const report of reports) {
        try {
            const packetId = `${report.source}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const packet = {
                id: packetId,
                title: report.headline,
                summary: report.snippet,
                source: report.source,
                sourceType: 'scraper',
                url: report.url,
                region: report.region,
                timestamp: report.timestamp,
                reliability: getSourceConfig(report.source).reliability
            };
            // Save to correct path that frontend reads from
            await db.ref(`osint_packets/${report.region}/packets/${packetId}`).set(packet);
            // Also save to legacy path for backwards compatibility
            await db.ref(`osint/${packetId}`).set(packet);
            ingested++;
        }
        catch (err) {
            firebase_functions_1.logger.error('Failed to ingest report:', err);
            errors++;
        }
    }
    return { ingested, errors };
}
// ============================================================
// SCHEDULED SCRAPERS
// ============================================================
// Run once daily at 6 AM UTC
exports.runDailyScraper = (0, scheduler_1.onSchedule)({
    schedule: '0 6 * * *', // Daily at 6 AM UTC
    memory: '1GiB',
    timeoutSeconds: 540,
    secrets: [OPENAI_API_KEY]
}, async () => {
    firebase_functions_1.logger.info('Starting daily scraper run');
    const results = {};
    for (const region of types_1.REGIONS) {
        if (region === 'global')
            continue;
        try {
            const iswReports = await scrapeISW(region, 5);
            const reutersReports = await scrapeReuters(region, 5);
            const allReports = [...iswReports, ...reutersReports];
            const { ingested, errors } = await ingestReports(allReports);
            results[region] = { scraped: allReports.length, ingested, errors };
            await (0, utils_1.recordIngestionSuccess)(`scraper-${region}`, { packetCount: ingested });
            await (0, utils_1.sleep)(2000);
        }
        catch (error) {
            firebase_functions_1.logger.error(`Scraper failed for ${region}:`, error);
            results[region] = { error: error.message };
            await (0, utils_1.recordIngestionError)(`scraper-${region}`, error);
        }
    }
    firebase_functions_1.logger.info('Scheduled scraper complete', results);
});
// ============================================================
// HTTP TRIGGERS
// ============================================================
exports.runScrapersNow = (0, https_1.onRequest)({
    cors: true,
    memory: '1GiB',
    timeoutSeconds: 540,
    secrets: [OPENAI_API_KEY]
}, async (req, res) => {
    var _a;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    const region = (req.query.region || ((_a = req.body) === null || _a === void 0 ? void 0 : _a.region) || 'ukraine');
    firebase_functions_1.logger.info(`Manual scraper triggered for ${region}`);
    try {
        const iswReports = await scrapeISW(region, 10);
        const reutersReports = await scrapeReuters(region, 10);
        const allReports = [...iswReports, ...reutersReports];
        const { ingested, errors } = await ingestReports(allReports);
        await (0, utils_1.recordIngestionSuccess)(`scraper-${region}-manual`, { packetCount: ingested });
        res.json({
            ok: true,
            region,
            scraped: allReports.length,
            ingested,
            errors
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('runScrapersNow error:', error);
        res.status(500).json({ error: error.message });
    }
});
exports.runISWScraperNow = (0, https_1.onRequest)({
    cors: true,
    memory: '512MiB',
    timeoutSeconds: 300
}, async (req, res) => {
    var _a;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    const region = (req.query.region || ((_a = req.body) === null || _a === void 0 ? void 0 : _a.region) || 'ukraine');
    try {
        const reports = await scrapeISW(region, 15);
        const { ingested, errors } = await ingestReports(reports);
        res.json({
            ok: true,
            source: 'ISW',
            region,
            scraped: reports.length,
            ingested,
            errors
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.getScraperHealth = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const snap = await db.ref('ingestionStatus').once('value');
        const statuses = snap.val() || {};
        const health = [];
        const now = Date.now();
        const oneHourAgo = now - 60 * 60 * 1000;
        const oneDayAgo = now - 24 * 60 * 60 * 1000;
        for (const [sourceId, data] of Object.entries(statuses)) {
            const status = data;
            const lastSuccess = status.lastSuccessAt || 0;
            const lastError = status.lastErrorAt || 0;
            let healthStatus = 'healthy';
            if (lastSuccess < oneDayAgo) {
                healthStatus = 'failed';
            }
            else if (lastSuccess < oneHourAgo && lastError > lastSuccess) {
                healthStatus = 'degraded';
            }
            health.push({
                sourceId,
                lastSuccess,
                lastError,
                status: healthStatus,
                lastErrorMessage: status.lastErrorMessage
            });
        }
        res.json({ scrapers: health, timestamp: now });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.getDataLineage = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const marketId = req.query.marketId;
        if (!marketId) {
            res.status(400).json({ error: 'marketId required' });
            return;
        }
        // Get intel linked to this market
        const intelSnap = await db.ref('osint')
            .orderByChild('linkedMarkets')
            .limitToLast(50)
            .once('value');
        const linkedIntel = [];
        intelSnap.forEach(child => {
            var _a;
            const intel = child.val();
            if ((_a = intel.linkedMarkets) === null || _a === void 0 ? void 0 : _a.includes(marketId)) {
                linkedIntel.push(Object.assign({ id: child.key }, intel));
            }
            return false;
        });
        res.json({
            marketId,
            linkedIntel,
            count: linkedIntel.length
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ============================================================
// INGESTION HEALTH CHECK
// ============================================================
exports.getIngestionStatus = (0, https_1.onRequest)({ cors: true, memory: '256MiB', timeoutSeconds: 30 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const now = Date.now();
        const HOUR = 60 * 60 * 1000;
        const DAY = 24 * HOUR;
        // Check ingestion timestamps
        const ingestionSnap = await db.ref('system/ingestion').once('value');
        const ingestionData = ingestionSnap.val() || {};
        // Check recent intel packets from all regions
        let recentCount = 0;
        let newestIntel = null;
        for (const region of types_1.REGIONS) {
            const packetsSnap = await db.ref(`osint_packets/${region}/packets`)
                .orderByChild('timestamp')
                .startAt(now - DAY)
                .limitToLast(50)
                .once('value');
            const packets = packetsSnap.val() || {};
            recentCount += Object.keys(packets).length;
            for (const p of Object.values(packets)) {
                if (p.timestamp && (!newestIntel || p.timestamp > newestIntel)) {
                    newestIntel = p.timestamp;
                }
            }
        }
        // Build status report
        const sources = Object.entries(ingestionData).map(([name, data]) => ({
            name,
            lastSuccess: data.lastSuccess,
            lastError: data.lastError,
            lastErrorMessage: data.lastErrorMessage,
            packetCount: data.packetCount || 0,
            status: data.lastSuccess && (now - data.lastSuccess) < (6 * HOUR) ? 'healthy' : 'stale'
        }));
        const healthyCount = sources.filter(s => s.status === 'healthy').length;
        const staleCount = sources.filter(s => s.status === 'stale').length;
        res.json({
            ok: true,
            timestamp: now,
            summary: {
                totalSources: sources.length,
                healthy: healthyCount,
                stale: staleCount,
                intelLast24h: recentCount,
                newestIntel: newestIntel ? new Date(newestIntel).toISOString() : null,
                newestIntelAge: newestIntel ? `${Math.round((now - newestIntel) / HOUR)} hours ago` : 'unknown'
            },
            sources: sources.sort((a, b) => (b.lastSuccess || 0) - (a.lastSuccess || 0))
        });
    }
    catch (error) {
        res.status(500).json({ ok: false, error: error.message });
    }
});
async function getIntelByDay(daysBack = 7) {
    const db = (0, utils_1.getDb)();
    const now = Date.now();
    const DAY = 24 * 60 * 60 * 1000;
    const stats = new Map();
    // Initialize all days
    for (let i = 0; i < daysBack; i++) {
        const date = new Date(now - (i * DAY));
        const dateStr = date.toISOString().split('T')[0];
        stats.set(dateStr, { date: dateStr, count: 0, sources: [] });
    }
    // Query intel from all regions
    for (const region of types_1.REGIONS) {
        try {
            const packetsSnap = await db.ref(`osint_packets/${region}/packets`)
                .orderByChild('timestamp')
                .startAt(now - (daysBack * DAY))
                .once('value');
            const packets = packetsSnap.val() || {};
            for (const packet of Object.values(packets)) {
                if (packet.timestamp) {
                    const dateStr = new Date(packet.timestamp).toISOString().split('T')[0];
                    const dayStat = stats.get(dateStr);
                    if (dayStat) {
                        dayStat.count++;
                        if (packet.source && !dayStat.sources.includes(packet.source)) {
                            dayStat.sources.push(packet.source);
                        }
                    }
                }
            }
        }
        catch (err) {
            firebase_functions_1.logger.warn(`Failed to query intel for ${region}:`, err);
        }
    }
    return Array.from(stats.values()).sort((a, b) => b.date.localeCompare(a.date));
}
async function runBackfillScrape(daysBack = 3) {
    const results = [];
    firebase_functions_1.logger.info(`Running backfill scrape for ${daysBack} days`);
    for (const region of types_1.REGIONS) {
        if (region === 'global')
            continue;
        try {
            // Scrape more items to catch older content
            const iswReports = await scrapeISW(region, 15);
            const reutersReports = await scrapeReuters(region, 15);
            const allReports = [...iswReports, ...reutersReports];
            const { ingested, errors } = await ingestReports(allReports);
            results.push({ day: new Date().toISOString().split('T')[0], ingested, errors });
            await (0, utils_1.recordIngestionSuccess)(`backfill-${region}`, { packetCount: ingested });
            await (0, utils_1.sleep)(2000);
        }
        catch (error) {
            firebase_functions_1.logger.error(`Backfill failed for ${region}:`, error);
            await (0, utils_1.recordIngestionError)(`backfill-${region}`, error);
        }
    }
    return results;
}
// Heartbeat runs every 6 hours to check data freshness
exports.intelHeartbeat = (0, scheduler_1.onSchedule)({
    schedule: '0 */6 * * *', // Every 6 hours
    memory: '1GiB',
    timeoutSeconds: 540,
    secrets: [OPENAI_API_KEY]
}, async () => {
    firebase_functions_1.logger.info('Running intel heartbeat check');
    const db = (0, utils_1.getDb)();
    const now = Date.now();
    const HOUR = 60 * 60 * 1000;
    const DAY = 24 * HOUR;
    // Check data for last 7 days
    const dayStats = await getIntelByDay(7);
    // Find gaps (days with < 5 intel items)
    const MIN_DAILY_INTEL = 5;
    const gapDays = dayStats.filter(d => d.count < MIN_DAILY_INTEL);
    // Log current status
    const totalLast7Days = dayStats.reduce((sum, d) => sum + d.count, 0);
    const avgPerDay = Math.round(totalLast7Days / 7);
    firebase_functions_1.logger.info(`Heartbeat status: ${totalLast7Days} intel items in last 7 days (avg ${avgPerDay}/day)`);
    firebase_functions_1.logger.info(`Days with gaps (< ${MIN_DAILY_INTEL} items): ${gapDays.length}`);
    // Record heartbeat
    await db.ref('system/heartbeat/intel').set({
        timestamp: now,
        totalLast7Days,
        avgPerDay,
        gapDays: gapDays.map(d => d.date),
        dayBreakdown: dayStats
    });
    // If we have gaps in recent days (last 3), trigger backfill
    const recentGaps = gapDays.filter(d => {
        const dayAge = (now - new Date(d.date).getTime()) / DAY;
        return dayAge <= 3;
    });
    if (recentGaps.length > 0) {
        firebase_functions_1.logger.warn(`Found ${recentGaps.length} recent gaps, triggering backfill scrape`);
        const backfillResults = await runBackfillScrape(3);
        const totalBackfilled = backfillResults.reduce((sum, r) => sum + r.ingested, 0);
        firebase_functions_1.logger.info(`Backfill complete: ${totalBackfilled} items ingested`);
        await db.ref('system/heartbeat/lastBackfill').set({
            timestamp: now,
            reason: 'gap_detected',
            gapDays: recentGaps.map(d => d.date),
            results: backfillResults
        });
    }
    // Alert if total intel is critically low
    if (totalLast7Days < 20) {
        firebase_functions_1.logger.error(`CRITICAL: Only ${totalLast7Days} intel items in last 7 days - scrapers may be failing`);
        await db.ref('system/alerts/intelCritical').set({
            timestamp: now,
            message: `Only ${totalLast7Days} intel items in last 7 days`,
            severity: 'critical'
        });
    }
    firebase_functions_1.logger.info('Heartbeat check complete');
});
// Manual endpoint to check status and optionally backfill
exports.checkIntelHealth = (0, https_1.onRequest)({ cors: true, memory: '512MiB', timeoutSeconds: 300 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const daysBack = parseInt(req.query.days) || 7;
        const forceBackfill = req.query.backfill === 'true';
        const dayStats = await getIntelByDay(daysBack);
        const totalItems = dayStats.reduce((sum, d) => sum + d.count, 0);
        const avgPerDay = Math.round(totalItems / daysBack);
        const MIN_DAILY_INTEL = 5;
        const gapDays = dayStats.filter(d => d.count < MIN_DAILY_INTEL);
        let backfillResults = null;
        if (forceBackfill && gapDays.length > 0) {
            // Require admin for backfill
            const user = await (0, utils_1.requireAdminUser)(req);
            if (!user) {
                res.status(401).json({ error: 'Admin required for backfill' });
                return;
            }
            backfillResults = await runBackfillScrape(3);
        }
        res.json({
            ok: true,
            summary: {
                daysChecked: daysBack,
                totalItems,
                avgPerDay,
                gapsFound: gapDays.length,
                status: totalItems < 20 ? 'critical' : gapDays.length > 2 ? 'warning' : 'healthy'
            },
            dayBreakdown: dayStats,
            gapDays: gapDays.map(d => d.date),
            backfillResults,
            recommendation: gapDays.length > 0
                ? `Missing data for ${gapDays.length} days. Call with ?backfill=true to trigger scraping.`
                : 'Intel pipeline healthy'
        });
    }
    catch (error) {
        res.status(500).json({ ok: false, error: error.message });
    }
});
// Emergency backfill - no auth required but rate limited
// This runs a full scrape cycle to catch up on missing data
exports.emergencyBackfill = (0, https_1.onRequest)({
    cors: true,
    memory: '1GiB',
    timeoutSeconds: 540,
    secrets: [OPENAI_API_KEY]
}, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const now = Date.now();
        const HOUR = 60 * 60 * 1000;
        // Rate limit: only allow once per hour
        const lastRunSnap = await db.ref('system/emergencyBackfill/lastRun').once('value');
        const lastRun = lastRunSnap.val() || 0;
        if (now - lastRun < HOUR) {
            const waitMinutes = Math.ceil((HOUR - (now - lastRun)) / 60000);
            res.status(429).json({
                error: 'Rate limited',
                message: `Emergency backfill can only run once per hour. Try again in ${waitMinutes} minutes.`,
                lastRun: new Date(lastRun).toISOString()
            });
            return;
        }
        // Record this run
        await db.ref('system/emergencyBackfill/lastRun').set(now);
        firebase_functions_1.logger.info('Emergency backfill triggered');
        const results = {
            rss: { ingested: 0, errors: 0 },
            scrapers: { ingested: 0, errors: 0 },
            telegram: { ingested: 0, errors: 0 }
        };
        // 1. Run RSS ingestion
        try {
            const rssFeeds = [
                { name: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', region: 'global', reliability: 0.9 },
                { name: 'BBC Europe', url: 'https://feeds.bbci.co.uk/news/world/europe/rss.xml', region: 'ukraine', reliability: 0.85 },
                { name: 'BBC Middle East', url: 'https://feeds.bbci.co.uk/news/world/middle_east/rss.xml', region: 'israel', reliability: 0.85 },
                { name: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml', region: 'middle_east', reliability: 0.8 },
                { name: 'NPR World', url: 'https://feeds.npr.org/1004/rss.xml', region: 'global', reliability: 0.9 },
            ];
            for (const feed of rssFeeds) {
                try {
                    const axios = (0, utils_1.getAxios)();
                    const response = await axios.get(feed.url, {
                        timeout: 20000,
                        headers: {
                            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                            'Accept': 'application/rss+xml, application/xml, text/xml, */*',
                        }
                    });
                    const xml = response.data;
                    const itemMatches = xml.match(/<item[^>]*>[\s\S]*?<\/item>/gi) || [];
                    for (const itemXml of itemMatches.slice(0, 10)) {
                        const title = (itemXml.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i) || [])[1] || '';
                        const link = (itemXml.match(/<link[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i) || [])[1] || '';
                        const description = (itemXml.match(/<description[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i) || [])[1] || '';
                        if (title && link) {
                            const packetId = `emergency-rss-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
                            const region = feed.region || 'global';
                            await db.ref(`osint_packets/${region}/packets/${packetId}`).set({
                                id: packetId,
                                title: title.trim().replace(/<[^>]*>/g, ''),
                                summary: description.trim().replace(/<[^>]*>/g, '').substring(0, 500),
                                source: feed.name,
                                sourceType: 'rss',
                                url: link.trim(),
                                region,
                                timestamp: now,
                                reliability: feed.reliability
                            });
                            results.rss.ingested++;
                        }
                    }
                    await (0, utils_1.sleep)(1000);
                }
                catch (feedError) {
                    firebase_functions_1.logger.warn(`Feed ${feed.name} failed:`, feedError.message);
                    results.rss.errors++;
                }
            }
        }
        catch (rssError) {
            firebase_functions_1.logger.error('RSS backfill failed:', rssError);
        }
        // 2. Run scrapers (ISW, Reuters)
        try {
            for (const region of types_1.REGIONS) {
                if (region === 'global')
                    continue;
                try {
                    const iswReports = await scrapeISW(region, 10);
                    const reutersReports = await scrapeReuters(region, 10);
                    for (const report of [...iswReports, ...reutersReports]) {
                        const packetId = `emergency-${report.source}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
                        await db.ref(`osint_packets/${report.region}/packets/${packetId}`).set({
                            id: packetId,
                            title: report.headline,
                            summary: report.snippet,
                            source: report.source,
                            sourceType: 'scraper',
                            url: report.url,
                            region: report.region,
                            timestamp: report.timestamp,
                            reliability: getSourceConfig(report.source).reliability
                        });
                        results.scrapers.ingested++;
                    }
                    await (0, utils_1.sleep)(2000);
                }
                catch (regionError) {
                    firebase_functions_1.logger.warn(`Scraper failed for ${region}:`, regionError.message);
                    results.scrapers.errors++;
                }
            }
        }
        catch (scraperError) {
            firebase_functions_1.logger.error('Scraper backfill failed:', scraperError);
        }
        // 3. Run Telegram (simplified)
        try {
            const telegramChannels = [
                { username: 'bbcrussian', name: 'BBC Russian', region: 'ukraine', reliability: 0.88 },
                { username: 'meduzalive', name: 'Meduza Live', region: 'ukraine', reliability: 0.85 },
                { username: 'wartranslated', name: 'War Translated', region: 'ukraine', reliability: 0.80 },
            ];
            const axios = (0, utils_1.getAxios)();
            for (const channel of telegramChannels) {
                try {
                    const response = await axios.get(`https://t.me/s/${channel.username}`, {
                        timeout: 15000,
                        headers: { 'User-Agent': 'Mozilla/5.0' }
                    });
                    const html = response.data;
                    const messageMatches = html.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/gi) || [];
                    for (const msgHtml of messageMatches.slice(0, 5)) {
                        const text = msgHtml.replace(/<[^>]*>/g, ' ').trim().substring(0, 500);
                        if (text.length > 50) {
                            const packetId = `emergency-telegram-${channel.username}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
                            await db.ref(`osint_packets/${channel.region}/packets/${packetId}`).set({
                                id: packetId,
                                title: text.substring(0, 100) + '...',
                                summary: text,
                                source: `Telegram: ${channel.name}`,
                                sourceType: 'telegram',
                                url: `https://t.me/${channel.username}`,
                                region: channel.region,
                                timestamp: now,
                                reliability: channel.reliability
                            });
                            results.telegram.ingested++;
                        }
                    }
                    await (0, utils_1.sleep)(2000);
                }
                catch (channelError) {
                    firebase_functions_1.logger.warn(`Telegram ${channel.username} failed:`, channelError.message);
                    results.telegram.errors++;
                }
            }
        }
        catch (telegramError) {
            firebase_functions_1.logger.error('Telegram backfill failed:', telegramError);
        }
        const totalIngested = results.rss.ingested + results.scrapers.ingested + results.telegram.ingested;
        // Record results
        await db.ref('system/emergencyBackfill/lastResults').set({
            timestamp: now,
            results,
            totalIngested
        });
        firebase_functions_1.logger.info(`Emergency backfill complete: ${totalIngested} items ingested`);
        res.json({
            ok: true,
            message: `Emergency backfill complete`,
            totalIngested,
            results,
            nextAvailable: new Date(now + HOUR).toISOString()
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('Emergency backfill error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
// Manual backfill endpoint for admin use
exports.backfillIntel = (0, https_1.onRequest)({
    cors: true,
    memory: '1GiB',
    timeoutSeconds: 540,
    secrets: [OPENAI_API_KEY]
}, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    try {
        const daysBack = Math.min(parseInt(req.query.days) || 3, 7);
        firebase_functions_1.logger.info(`Manual backfill triggered for ${daysBack} days`);
        // Get current gaps
        const beforeStats = await getIntelByDay(daysBack);
        const beforeTotal = beforeStats.reduce((sum, d) => sum + d.count, 0);
        // Run backfill
        const results = await runBackfillScrape(daysBack);
        const totalIngested = results.reduce((sum, r) => sum + r.ingested, 0);
        // Get after stats
        const afterStats = await getIntelByDay(daysBack);
        const afterTotal = afterStats.reduce((sum, d) => sum + d.count, 0);
        res.json({
            ok: true,
            daysBackfilled: daysBack,
            before: {
                total: beforeTotal,
                byDay: beforeStats
            },
            after: {
                total: afterTotal,
                byDay: afterStats
            },
            ingested: totalIngested,
            newItems: afterTotal - beforeTotal
        });
    }
    catch (error) {
        res.status(500).json({ ok: false, error: error.message });
    }
});
//# sourceMappingURL=scrapers.js.map