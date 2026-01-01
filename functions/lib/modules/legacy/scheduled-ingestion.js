"use strict";
/**
 * Scheduled Ingestion with Failure Alerting (HARDENED)
 *
 * Includes:
 * ✅ Minimum text length gate
 * ✅ Heartbeat/lastSuccess tracking
 * ✅ Discord alerts on failure
 * ✅ Health checks every 6 hours
 *
 * Add to: functions/src/modules/scheduled-ingestion.ts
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
exports.triggerIngestion = exports.systemHealthCheck = exports.dailyISWIngestion = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const DISCORD_WEBHOOK = process.env.DISCORD_ALERT_WEBHOOK || '';
const MIN_TEXT_LENGTH = 800;
// ============================================================
// ISW SCRAPING (inline)
// ============================================================
const SCRAPE_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};
async function scrapeISWReports(limit = 15) {
    const reports = [];
    const axios = (0, utils_1.getAxios)();
    const cheerio = (0, utils_1.getCheerio)();
    // ISW Report Types - we want ALL of these
    const ISW_REPORT_TYPES = [
        {
            name: 'Russian Offensive Campaign Assessment',
            pattern: /russian-offensive-campaign-assessment/i,
            defaultRegions: ['ukraine', 'russia']
        },
        {
            name: 'Iran Update',
            pattern: /iran-update/i,
            defaultRegions: ['iran', 'israel', 'gaza', 'yemen']
        },
        {
            name: 'China-Taiwan Weekly Update',
            pattern: /china-taiwan/i,
            defaultRegions: ['china', 'taiwan']
        }
    ];
    // Region detection keywords
    const REGION_KEYWORDS = {
        'ukraine': ['ukraine', 'kyiv', 'zelensky', 'donbas', 'kharkiv', 'crimea', 'pokrovsk', 'bakhmut'],
        'russia': ['russia', 'putin', 'kremlin', 'moscow', 'russian forces', 'russian military'],
        'iran': ['iran', 'tehran', 'irgc', 'khamenei', 'iranian'],
        'israel': ['israel', 'idf', 'netanyahu', 'tel aviv', 'jerusalem', 'israeli'],
        'gaza': ['gaza', 'hamas', 'rafah', 'palestinian', 'khan younis'],
        'yemen': ['yemen', 'houthi', 'houthis', 'sanaa', 'red sea', 'ansar allah'],
        'syria': ['syria', 'assad', 'damascus', 'idlib', 'syrian'],
        'china': ['china', 'beijing', 'pla', 'xi jinping', 'chinese military', 'prc'],
        'taiwan': ['taiwan', 'taipei', 'tsmc', 'cross-strait', 'taiwanese'],
        'korea': ['north korea', 'kim jong', 'pyongyang', 'korean peninsula', 'dprk', 'south korea']
    };
    function detectRegionsFromContent(text, defaultRegions) {
        const textLower = text.toLowerCase();
        const detected = new Set(defaultRegions);
        for (const [region, keywords] of Object.entries(REGION_KEYWORDS)) {
            if (keywords.some(kw => textLower.includes(kw))) {
                detected.add(region);
            }
        }
        return Array.from(detected);
    }
    try {
        // Paginate through /research/ to find ALL reports
        const reportLinks = [];
        let page = 1;
        const maxPages = 5; // Go deeper to get more reports
        while (reportLinks.length < limit && page <= maxPages) {
            const listUrl = page === 1
                ? 'https://www.understandingwar.org/research/'
                : `https://www.understandingwar.org/research/?_paged=${page}`;
            firebase_functions_1.logger.info(`[ISW] Fetching page ${page}: ${listUrl}`);
            const listResponse = await axios.get(listUrl, { timeout: 30000, headers: SCRAPE_HEADERS });
            const $list = cheerio.load(listResponse.data);
            let foundOnPage = 0;
            // Find all report links on this page
            $list('a').each((_, el) => {
                const href = $list(el).attr('href');
                if (!href)
                    return;
                // Check against ALL report types
                for (const reportType of ISW_REPORT_TYPES) {
                    if (reportType.pattern.test(href)) {
                        const fullUrl = href.startsWith('http') ? href : `https://www.understandingwar.org${href}`;
                        // Skip duplicates
                        if (reportLinks.some(r => r.url === fullUrl))
                            return;
                        if (reportLinks.length < limit) {
                            reportLinks.push({
                                url: fullUrl,
                                type: reportType.name,
                                defaultRegions: reportType.defaultRegions
                            });
                            foundOnPage++;
                            firebase_functions_1.logger.info(`[ISW] Found: ${reportType.name} - ${fullUrl}`);
                        }
                    }
                }
            });
            firebase_functions_1.logger.info(`[ISW] Page ${page}: found ${foundOnPage} reports`);
            // If no reports found on this page, stop paginating
            if (foundOnPage === 0)
                break;
            page++;
            await (0, utils_1.sleep)(1500);
        }
        firebase_functions_1.logger.info(`[ISW] Total report links found: ${reportLinks.length}`);
        firebase_functions_1.logger.info(`[ISW] Breakdown: ${ISW_REPORT_TYPES.map(t => {
            const count = reportLinks.filter(r => r.type === t.name).length;
            return `${t.name}: ${count}`;
        }).join(', ')}`);
        // Fetch full text from each report
        for (const reportInfo of reportLinks) {
            try {
                firebase_functions_1.logger.info(`[ISW] Fetching: ${reportInfo.type} - ${reportInfo.url}`);
                const reportResponse = await axios.get(reportInfo.url, { timeout: 30000, headers: SCRAPE_HEADERS });
                const $report = cheerio.load(reportResponse.data);
                // Remove noise
                $report('.sidebar, nav, footer, script, style, .share-buttons, .social, .related').remove();
                const title = $report('h1.page-title, h1').first().text().trim();
                // Extract full text with section awareness
                const paragraphs = [];
                const sectionHeaders = [
                    'Key Takeaways',
                    'Russian Offensive Campaign Assessment',
                    'Ukrainian Counteroffensive',
                    'Russian Main Effort',
                    'Supporting Effort',
                    'Iran Update',
                    'Gaza Strip',
                    'West Bank',
                    'Southern Lebanon',
                    'Syria',
                    'Iraq',
                    'Yemen',
                    'China-Taiwan Weekly Update',
                    'Taiwan',
                    'China'
                ];
                $report('.field-name-body p, .body-content p, article p, .node-content p').each((_, el) => {
                    const text = $report(el).text().trim();
                    if (text && text.length > 30)
                        paragraphs.push(text);
                });
                // Also get text from divs that might contain content
                $report('.field-name-body div, .body-content div').each((_, el) => {
                    const text = $report(el).text().trim();
                    if (text && text.length > 100 && !text.includes('Share') && !text.includes('Print')) {
                        const alreadyCaptured = paragraphs.some(p => text.includes(p) || p.includes(text));
                        if (!alreadyCaptured) {
                            paragraphs.push(text);
                        }
                    }
                });
                const fullText = paragraphs.join('\n\n');
                const wordCount = fullText.split(/\s+/).length;
                // ⚠️ CRITICAL: Reject if too short (ISW reports should be 1000+ words)
                if (fullText.length < 1200) {
                    firebase_functions_1.logger.warn(`[ISW] Rejected: Too short (${fullText.length} chars, ${wordCount} words) - ${reportInfo.url}`);
                    continue;
                }
                // Detect ALL regions mentioned in the content
                const regions = detectRegionsFromContent(fullText, reportInfo.defaultRegions);
                // Split into sections for structured storage
                let structuredText = fullText;
                for (const header of sectionHeaders) {
                    const regex = new RegExp(`(${header})`, 'gi');
                    structuredText = structuredText.replace(regex, '\n\n### $1\n');
                }
                // Create a report entry for EACH detected region
                for (const region of regions) {
                    reports.push({
                        title,
                        url: reportInfo.url,
                        snippet: fullText.substring(0, 500),
                        fullText: structuredText,
                        timestamp: Date.now(),
                        source: 'ISW',
                        region, // One entry per region
                        wordCount
                    });
                }
                firebase_functions_1.logger.info(`[ISW] ✅ Extracted: "${title}" - ${wordCount} words - Regions: ${regions.join(', ')}`);
                await (0, utils_1.sleep)(2000); // Be nice to ISW servers
            }
            catch (err) {
                firebase_functions_1.logger.error(`[ISW] Failed to fetch report ${reportInfo.url}:`, err.message);
            }
        }
        firebase_functions_1.logger.info(`[ISW] Extracted ${reports.length} total packets (across all regions)`);
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ISW] Scrape error:`, error.message);
    }
    return reports;
}
async function ingestReportsToFirebase(reports) {
    const rtdb = (0, utils_1.getDb)();
    let ingested = 0;
    let errors = 0;
    for (const report of reports) {
        try {
            const packetId = `isw-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const packet = {
                id: packetId,
                title: report.title,
                summary: report.snippet,
                fullText: report.fullText, // FULL TEXT!
                source: report.source,
                sourceType: 'analysis',
                reliabilityTier: 'tier1',
                url: report.url,
                region: report.region,
                timestamp: report.timestamp,
                reliability: 0.90,
                quality: report.wordCount > 500 ? 'high' : 'medium',
                wordCount: report.wordCount,
                normalized: true,
            };
            await rtdb.ref(`osint_packets/${report.region}/packets/${packetId}`).set(packet);
            // Also store in raw_articles for auditing
            await rtdb.ref(`raw_articles/isw/${packetId}`).set(Object.assign(Object.assign({}, packet), { fetchedAt: Date.now() }));
            ingested++;
        }
        catch (err) {
            firebase_functions_1.logger.error('[Ingest] Failed:', err.message);
            errors++;
        }
    }
    return { ingested, errors };
}
// ============================================================
// DAILY ISW INGESTION - 8 AM UTC
// ============================================================
exports.dailyISWIngestion = (0, scheduler_1.onSchedule)({
    schedule: '0 8 * * *',
    timeZone: 'UTC',
    memory: '1GiB',
    timeoutSeconds: 540, // 9 minutes - need more time for all reports
    retryCount: 3,
}, async () => {
    firebase_functions_1.logger.info('[Scheduled] Starting daily ISW ingestion (ALL REGIONS)...');
    const startTime = Date.now();
    let success = false;
    let errorMessage = '';
    let totalIngested = 0;
    let totalWordCount = 0;
    const regionCounts = {};
    try {
        // Scrape ALL ISW report types (Russia, Iran/Middle East, China/Asia)
        const reports = await scrapeISWReports(15); // Get up to 15 unique reports
        const { ingested } = await ingestReportsToFirebase(reports);
        totalIngested = ingested;
        totalWordCount = reports.reduce((sum, r) => sum + r.wordCount, 0);
        // Count by region
        for (const report of reports) {
            regionCounts[report.region] = (regionCounts[report.region] || 0) + 1;
        }
        success = totalIngested > 0;
        firebase_functions_1.logger.info(`[Scheduled] ISW ingestion complete: ${totalIngested} packets, ${totalWordCount} total words`);
        firebase_functions_1.logger.info(`[Scheduled] Region breakdown: ${JSON.stringify(regionCounts)}`);
    }
    catch (error) {
        errorMessage = error.message || 'Unknown error';
        firebase_functions_1.logger.error('[Scheduled] ISW ingestion FAILED:', error);
        success = false;
    }
    const rtdb = (0, utils_1.getDb)();
    // Log result
    await rtdb.ref(`ingestion_logs/isw/${Date.now()}`).set({
        type: 'isw_ingestion',
        success,
        reportsIngested: totalIngested,
        totalWordCount,
        regionCounts,
        errorMessage: errorMessage || null,
        duration: Date.now() - startTime,
        timestamp: Date.now(),
    });
    // ✅ HEARTBEAT: Update status
    await rtdb.ref('ingestion_status/isw').update({
        lastRun: Date.now(),
        lastSuccess: success ? Date.now() : null,
        lastError: success ? null : errorMessage,
        reportsIngested: totalIngested,
        totalWordCount,
        regionCounts
    });
    // ✅ HEARTBEAT: Global system heartbeat
    if (success) {
        await rtdb.ref('system/ingestion/lastSuccess').set({
            job: 'dailyISWIngestion',
            timestamp: Date.now(),
            reportsIngested: totalIngested,
            regionCounts
        });
        await rtdb.ref('ingestion_status/isw/consecutiveFailures').set(0);
    }
    else {
        const failSnap = await rtdb.ref('ingestion_status/isw/consecutiveFailures').once('value');
        const currentFailures = failSnap.val() || 0;
        await rtdb.ref('ingestion_status/isw/consecutiveFailures').set(currentFailures + 1);
        await sendAlert('ISW Ingestion Failed', errorMessage);
    }
});
// ============================================================
// HEALTH CHECK - Every 6 hours
// ============================================================
exports.systemHealthCheck = (0, scheduler_1.onSchedule)({
    schedule: '0 */6 * * *',
    timeZone: 'UTC',
    memory: '256MiB',
    timeoutSeconds: 60,
}, async () => {
    var _a;
    firebase_functions_1.logger.info('[Scheduled] Running system health check...');
    const rtdb = (0, utils_1.getDb)();
    const now = Date.now();
    const issues = [];
    // Check ISW ingestion
    const iswStatus = await rtdb.ref('ingestion_status/isw').once('value');
    const iswData = iswStatus.val();
    if (!(iswData === null || iswData === void 0 ? void 0 : iswData.lastSuccess)) {
        issues.push('❌ ISW has never successfully run');
    }
    else if (now - iswData.lastSuccess > 48 * 60 * 60 * 1000) {
        const hoursAgo = Math.round((now - iswData.lastSuccess) / 3600000);
        issues.push(`⚠️ ISW hasn't succeeded in ${hoursAgo} hours`);
    }
    if ((iswData === null || iswData === void 0 ? void 0 : iswData.consecutiveFailures) >= 3) {
        issues.push(`🚨 ISW has ${iswData.consecutiveFailures} consecutive failures`);
    }
    // Check full-text ingestion
    const fullTextStatus = await rtdb.ref('ingestion_status/full_text').once('value');
    const fullTextData = fullTextStatus.val();
    if ((fullTextData === null || fullTextData === void 0 ? void 0 : fullTextData.lastSuccess) && now - fullTextData.lastSuccess > 48 * 60 * 60 * 1000) {
        const hoursAgo = Math.round((now - fullTextData.lastSuccess) / 3600000);
        issues.push(`⚠️ Full-text ingestion hasn't succeeded in ${hoursAgo} hours`);
    }
    // Check OSINT freshness
    const osintSnap = await rtdb.ref('osint_packets/ukraine/packets')
        .orderByChild('timestamp')
        .limitToLast(1)
        .once('value');
    const latestOsint = osintSnap.val();
    if (latestOsint) {
        const packets = Object.values(latestOsint);
        const latestTimestamp = (_a = packets[0]) === null || _a === void 0 ? void 0 : _a.timestamp;
        if (latestTimestamp && now - latestTimestamp > 24 * 60 * 60 * 1000) {
            issues.push('⚠️ No new Ukraine OSINT in 24 hours');
        }
    }
    else {
        issues.push('❌ No Ukraine OSINT data found');
    }
    // Check for full-text vs summary ratio
    const recentPackets = await rtdb.ref('osint_packets/ukraine/packets')
        .orderByChild('timestamp')
        .limitToLast(20)
        .once('value');
    if (recentPackets.exists()) {
        const packets = Object.values(recentPackets.val());
        const withFullText = packets.filter((p) => p.fullText && p.fullText.length > 500).length;
        const fullTextRatio = withFullText / packets.length;
        if (fullTextRatio < 0.3) {
            issues.push(`⚠️ Only ${Math.round(fullTextRatio * 100)}% of recent OSINT has full text`);
        }
    }
    // Log health check result
    await rtdb.ref('system_health/latest').set({
        timestamp: now,
        healthy: issues.length === 0,
        issues,
        checksRun: ['isw_status', 'full_text_status', 'osint_freshness', 'full_text_ratio']
    });
    // Add to history
    await rtdb.ref(`system_health/history/${now}`).set({
        healthy: issues.length === 0,
        issueCount: issues.length,
        timestamp: now
    });
    // Send alert if there are issues
    if (issues.length > 0) {
        await sendAlert('System Health Issues Detected', issues.join('\n'));
    }
    firebase_functions_1.logger.info(`[Scheduled] Health check complete. Issues: ${issues.length}`);
});
// ============================================================
// MANUAL TRIGGER ENDPOINT
// ============================================================
exports.triggerIngestion = (0, https_1.onRequest)({ cors: true, memory: '1GiB', timeoutSeconds: 540 }, async (req, res) => {
    const apiKey = req.headers['x-api-key'] || req.query.key;
    const expectedKey = process.env.INGESTION_API_KEY;
    if (expectedKey && apiKey !== expectedKey) {
        res.status(401).json({ error: 'Unauthorized - provide ?key=YOUR_API_KEY' });
        return;
    }
    const type = req.query.type || 'isw';
    const limitParam = parseInt(req.query.limit) || 10;
    firebase_functions_1.logger.info(`[Manual] Trigger received: type=${type}, limit=${limitParam}`);
    try {
        let result = {};
        switch (type) {
            case 'isw': {
                const reports = await scrapeISWReports(limitParam);
                const { ingested, errors } = await ingestReportsToFirebase(reports);
                const totalWords = reports.reduce((sum, r) => sum + r.wordCount, 0);
                // Count by region
                const regionCounts = {};
                for (const report of reports) {
                    regionCounts[report.region] = (regionCounts[report.region] || 0) + 1;
                }
                result = {
                    scraped: reports.length,
                    ingested,
                    errors,
                    totalWords,
                    regionCounts,
                    reportTypes: {
                        russia: reports.filter(r => r.url.includes('russian-offensive')).length,
                        iran: reports.filter(r => r.url.includes('iran-update')).length,
                        china: reports.filter(r => r.url.includes('china-taiwan')).length
                    }
                };
                break;
            }
            case 'health': {
                const rtdb = (0, utils_1.getDb)();
                const healthSnap = await rtdb.ref('system_health/latest').once('value');
                result = healthSnap.val() || { message: 'No health data yet' };
                break;
            }
            case 'status': {
                const rtdb = (0, utils_1.getDb)();
                const [iswSnap, fullTextSnap, heartbeatSnap] = await Promise.all([
                    rtdb.ref('ingestion_status/isw').once('value'),
                    rtdb.ref('ingestion_status/full_text').once('value'),
                    rtdb.ref('system/ingestion/lastSuccess').once('value'),
                ]);
                result = {
                    isw: iswSnap.val(),
                    fullText: fullTextSnap.val(),
                    lastHeartbeat: heartbeatSnap.val()
                };
                break;
            }
            default:
                res.status(400).json({ error: 'Unknown type. Use: isw, health, status' });
                return;
        }
        res.json({ success: true, type, result, timestamp: Date.now() });
    }
    catch (error) {
        firebase_functions_1.logger.error(`[Manual] ${type} failed:`, error);
        res.status(500).json({ error: error.message });
    }
});
// ============================================================
// ALERT FUNCTION
// ============================================================
async function sendAlert(title, message) {
    const timestamp = new Date().toISOString();
    const rtdb = (0, utils_1.getDb)();
    firebase_functions_1.logger.error(`[ALERT] ${title}: ${message}`);
    await rtdb.ref(`alerts/${Date.now()}`).set({
        title,
        message,
        timestamp: Date.now(),
        acknowledged: false,
    });
    if (DISCORD_WEBHOOK) {
        try {
            const fetch = (await Promise.resolve().then(() => __importStar(require('node-fetch')))).default;
            await fetch(DISCORD_WEBHOOK, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    embeds: [{
                            title: `🚨 ${title}`,
                            description: message,
                            color: 0xFF0000,
                            timestamp,
                            footer: { text: 'ALTAI System Alert' }
                        }]
                })
            });
            firebase_functions_1.logger.info('[Alert] Sent to Discord');
        }
        catch (error) {
            firebase_functions_1.logger.error('[Alert] Failed to send Discord alert:', error);
        }
    }
}
//# sourceMappingURL=scheduled-ingestion.js.map