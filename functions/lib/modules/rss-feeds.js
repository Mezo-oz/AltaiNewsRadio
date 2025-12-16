"use strict";
/**
 * RSS Feeds Module
 *
 * News ingestion from RSS feeds.
 */
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.testRSSIngestion = exports.listEmergingRegions = exports.createEmergingRegion = exports.testRSSFeed = exports.updateRSSFeed = exports.addRSSFeed = exports.getRSSStatus = exports.ingestRSSNow = exports.ingestRSSFull = exports.ingestRSSHourly = void 0;
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const types_1 = require("../types");
const normalization_1 = require("./normalization");
const classification_1 = require("./classification");
const telemetry_1 = require("./telemetry");
const OPENAI_API_KEY = (0, params_1.defineSecret)('OPENAI_API_KEY');
// Region keyword mapping for cross-region detection
const REGION_KEYWORDS = {
    ukraine: ['ukraine', 'kyiv', 'zelensky', 'donbas', 'crimea', 'kharkiv', 'odesa', 'ukrainian'],
    israel: ['israel', 'idf', 'netanyahu', 'tel aviv', 'jerusalem', 'west bank', 'israeli'],
    gaza: ['gaza', 'hamas', 'palestinian', 'rafah', 'gaza strip'],
    iran: ['iran', 'tehran', 'irgc', 'ayatollah', 'khamenei', 'iranian', 'persian gulf'],
    china: ['china', 'taiwan', 'beijing', 'pla', 'xi jinping', 'south china sea', 'chinese', 'taipei'],
    yemen: ['yemen', 'houthi', 'sanaa', 'aden', 'yemeni', 'red sea'],
    syria: ['syria', 'assad', 'damascus', 'idlib', 'aleppo', 'syrian'],
    korea: ['north korea', 'kim jong', 'pyongyang', 'korean peninsula', 'dprk', 'south korea'],
    russia: ['russia', 'moscow', 'putin', 'kremlin', 'russian'],
    venezuela: ['venezuela', 'maduro', 'caracas', 'venezuelan'],
    middle_east: ['middle east', 'gulf states', 'arab league'],
};
/**
 * Detect ALL relevant regions from content (cross-region support)
 * Returns array of all matching regions
 */
function detectAllRegions(title, content) {
    const text = `${title} ${content}`.toLowerCase();
    const detectedRegions = [];
    const seenRegions = new Set();
    // Check all existing regions
    for (const [region, keywords] of Object.entries(REGION_KEYWORDS)) {
        if (keywords.some(kw => text.includes(kw))) {
            if (!seenRegions.has(region)) {
                seenRegions.add(region);
                detectedRegions.push({
                    regionId: region,
                    regionName: region.replace('_', ' '),
                    country: region,
                    isEmerging: false
                });
            }
        }
    }
    // Check for emerging conflict keywords
    const hasConflictKeyword = types_1.EMERGING_CONFLICT_KEYWORDS.some(kw => text.includes(kw.toLowerCase()));
    if (hasConflictKeyword) {
        // Try to identify countries from COUNTRY_REGION_MAP
        for (const [country, regionId] of Object.entries(types_1.COUNTRY_REGION_MAP)) {
            if (text.includes(country.toLowerCase()) && !seenRegions.has(regionId)) {
                seenRegions.add(regionId);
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
                detectedRegions.push({
                    regionId,
                    regionName: country.charAt(0).toUpperCase() + country.slice(1),
                    country,
                    isEmerging: true,
                    conflictType
                });
            }
        }
    }
    return detectedRegions;
}
/**
 * Legacy single-region detection (returns first match)
 */
function detectRegionFromContent(title, content) {
    const regions = detectAllRegions(title, content);
    return regions.length > 0 ? regions[0] : null;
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
// DEFAULT FEEDS
// ============================================================
const DEFAULT_FEEDS = [
    // Global sources - highly reliable
    { name: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', region: 'global', reliability: 0.9 },
    { name: 'NPR World', url: 'https://feeds.npr.org/1004/rss.xml', region: 'global', reliability: 0.9 },
    { name: 'Guardian World', url: 'https://www.theguardian.com/world/rss', region: 'global', reliability: 0.85 },
    // Breaking news for emerging conflicts
    { name: 'BBC Africa', url: 'https://feeds.bbci.co.uk/news/world/africa/rss.xml', region: 'emerging', reliability: 0.85 },
    { name: 'BBC Latin America', url: 'https://feeds.bbci.co.uk/news/world/latin_america/rss.xml', region: 'emerging', reliability: 0.85 },
    { name: 'Reuters World', url: 'https://www.reutersagency.com/feed/?taxonomy=best-topics&post_type=best', region: 'global', reliability: 0.92 },
    // Ukraine focused
    { name: 'BBC Europe', url: 'https://feeds.bbci.co.uk/news/world/europe/rss.xml', region: 'ukraine', reliability: 0.85 },
    { name: 'Euromaidan Press', url: 'https://euromaidanpress.com/feed/', region: 'ukraine', reliability: 0.75 },
    // Middle East focused
    { name: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml', region: 'middle_east', reliability: 0.8 },
    { name: 'BBC Middle East', url: 'https://feeds.bbci.co.uk/news/world/middle_east/rss.xml', region: 'israel', reliability: 0.85 },
    // Asia focused  
    { name: 'BBC Asia', url: 'https://feeds.bbci.co.uk/news/world/asia/rss.xml', region: 'china', reliability: 0.85 },
    { name: 'SCMP', url: 'https://www.scmp.com/rss/91/feed', region: 'china', reliability: 0.75 },
];
async function parseRSSFeed(url) {
    var _a;
    const axios = (0, utils_1.getAxios)();
    try {
        const response = await axios.get(url, {
            timeout: 20000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'application/rss+xml, application/xml, text/xml, */*',
                'Accept-Language': 'en-US,en;q=0.9',
            },
            maxRedirects: 5,
            validateStatus: (status) => status < 400,
        });
        const xml = response.data;
        const items = [];
        // Handle both RSS 2.0 (<item>) and Atom (<entry>) formats
        const itemMatches = xml.match(/<item[^>]*>[\s\S]*?<\/item>/gi) ||
            xml.match(/<entry[^>]*>[\s\S]*?<\/entry>/gi) || [];
        for (const itemXml of itemMatches.slice(0, 20)) {
            // RSS 2.0 style
            let title = (itemXml.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i) || [])[1] || '';
            let link = (itemXml.match(/<link[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i) || [])[1] || '';
            // Atom style link (href attribute)
            if (!link) {
                link = (itemXml.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i) || [])[1] || '';
            }
            const description = (itemXml.match(/<description[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i) ||
                itemXml.match(/<summary[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/summary>/i) ||
                itemXml.match(/<content[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/content>/i) || [])[1] || '';
            const pubDate = (itemXml.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) ||
                itemXml.match(/<published[^>]*>([\s\S]*?)<\/published>/i) ||
                itemXml.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i) || [])[1] || '';
            if (title && link) {
                items.push({
                    title: title.trim().replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'),
                    link: link.trim(),
                    description: description.trim().replace(/<[^>]*>/g, '').substring(0, 500),
                    pubDate: pubDate.trim()
                });
            }
        }
        firebase_functions_1.logger.info(`Parsed ${items.length} items from ${url}`);
        return items;
    }
    catch (error) {
        const status = (_a = error === null || error === void 0 ? void 0 : error.response) === null || _a === void 0 ? void 0 : _a.status;
        const message = (error === null || error === void 0 ? void 0 : error.message) || 'Unknown error';
        firebase_functions_1.logger.warn(`RSS feed ${url} failed: ${status ? `HTTP ${status}` : message}`);
        return [];
    }
}
async function ingestFeedItems(feed, items) {
    const db = (0, utils_1.getDb)();
    let ingested = 0;
    let skipped = 0;
    for (const item of items) {
        try {
            // Check for duplicates by URL in both locations
            const existingSnap = await db.ref('osint')
                .orderByChild('url')
                .equalTo(item.link)
                .limitToFirst(1)
                .once('value');
            if (existingSnap.exists()) {
                skipped++;
                continue;
            }
            const packetId = `rss-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            // CROSS-REGION: Detect ALL relevant regions
            let regions = [];
            let primaryRegion = feed.region || 'global';
            if (primaryRegion === 'global' || primaryRegion === 'emerging') {
                regions = detectAllRegions(item.title, item.description);
                // Create any emerging regions that don't exist
                for (const detected of regions) {
                    if (detected.isEmerging) {
                        await ensureRegionExists(detected.regionId, detected.regionName, detected.conflictType);
                        firebase_functions_1.logger.info(`Detected emerging conflict: ${detected.regionName} (${detected.conflictType})`);
                    }
                }
                // If we detected regions, use the first as primary
                if (regions.length > 0) {
                    primaryRegion = regions[0].regionId;
                }
            }
            else {
                // Feed has specific region - still check for cross-region relevance
                regions = detectAllRegions(item.title, item.description);
                // Ensure primary region is included
                if (!regions.find(r => r.regionId === primaryRegion)) {
                    regions.unshift({
                        regionId: primaryRegion,
                        regionName: primaryRegion,
                        country: primaryRegion,
                        isEmerging: false
                    });
                }
            }
            // Build the packet with normalized text
            const allRegionIds = regions.map(r => r.regionId);
            const hasEmerging = regions.some(r => r.isEmerging);
            // Normalize intel text for better embedding quality
            const normalizedTitle = (0, normalization_1.normalizeTitle)(item.title);
            const normalizedSummary = (0, normalization_1.normalizeSummary)(item.description);
            const fullText = normalizedTitle + ' ' + normalizedSummary;
            // Log normalization stats for telemetry
            (0, normalization_1.logNormalizationStats)(item.title + ' ' + item.description, fullText, feed.name);
            // Skip very low quality content
            const quality = (0, normalization_1.scoreTextQuality)(fullText);
            if (quality < 0.2) {
                firebase_functions_1.logger.debug(`Skipping low-quality RSS item: "${normalizedTitle.substring(0, 50)}..." (quality: ${quality.toFixed(2)})`);
                skipped++;
                continue;
            }
            // Classify the intel
            const classification = (0, classification_1.classifyIntel)(fullText, feed.reliability);
            // Check if should be filtered
            const filterCheck = (0, classification_1.shouldFilterPacket)(classification);
            if (filterCheck.shouldFilter) {
                firebase_functions_1.logger.debug(`Filtering RSS item: "${normalizedTitle.substring(0, 50)}..." (reasons: ${filterCheck.reasons.join(', ')})`);
                skipped++;
                continue;
            }
            // Check for duplicates (non-blocking)
            let isDuplicate = false;
            try {
                const dupCheck = await (0, classification_1.checkDuplicate)(fullText, primaryRegion, 12);
                isDuplicate = dupCheck.isDuplicate;
                if (isDuplicate) {
                    firebase_functions_1.logger.debug(`Skipping duplicate: "${normalizedTitle.substring(0, 40)}..." (similar to ${dupCheck.duplicateOf})`);
                    skipped++;
                    continue;
                }
            }
            catch (_a) {
                // Continue on duplicate check failure
            }
            const packet = Object.assign(Object.assign({ id: packetId, title: normalizedTitle, summary: normalizedSummary, source: feed.name || feed.id || 'Unknown RSS', sourceType: 'rss', url: item.link, region: primaryRegion, timestamp: item.pubDate ? new Date(item.pubDate).getTime() : Date.now(), reliability: feed.reliability, quality: quality, normalized: true, classification: {
                    eventType: classification.eventType,
                    severity: classification.severity,
                    credibilityScore: classification.credibilityScore,
                    relevanceScore: classification.relevanceScore
                } }, (hasEmerging && { isEmerging: true })), (allRegionIds.length > 1 && { crossRegions: allRegionIds }));
            // CROSS-REGION: Store in ALL detected regions
            const startTime = Date.now();
            if (regions.length > 0) {
                for (const reg of regions) {
                    await db.ref(`osint_packets/${reg.regionId}/packets/${packetId}`).set(Object.assign(Object.assign({}, packet), { region: reg.regionId // Set correct region for each copy
                     }));
                }
                // Log cross-region if multiple
                if (regions.length > 1) {
                    firebase_functions_1.logger.info(`Cross-region intel: "${normalizedTitle.substring(0, 50)}..." → [${allRegionIds.join(', ')}]`);
                }
            }
            else {
                // No regions detected, store in global
                await db.ref(`osint_packets/global/packets/${packetId}`).set(packet);
            }
            // Also save to legacy path for backwards compatibility
            await db.ref(`osint/${packetId}`).set(packet);
            // Record telemetry
            const latencyMs = Date.now() - startTime;
            (0, telemetry_1.recordIngestion)(primaryRegion, feed.name, 'rss', true, latencyMs, quality).catch(() => { });
            ingested++;
        }
        catch (err) {
            firebase_functions_1.logger.error('Failed to ingest RSS item:', err);
        }
    }
    return { ingested, skipped };
}
// ============================================================
// SCHEDULED INGESTION
// ============================================================
exports.ingestRSSHourly = (0, scheduler_1.onSchedule)({ schedule: '0 * * * *', memory: '512MiB', timeoutSeconds: 540 }, async () => {
    firebase_functions_1.logger.info('Running hourly RSS ingestion');
    const db = (0, utils_1.getDb)();
    const feedsSnap = await db.ref('rssFeeds').once('value');
    let feeds = [];
    if (feedsSnap.val()) {
        feeds = Object.entries(feedsSnap.val()).map(([key, val]) => (Object.assign(Object.assign({}, val), { id: key, name: val.name || key, reliability: val.reliability || 0.8 // Add default reliability
         })));
    }
    // Use defaults if no feeds configured
    if (feeds.length === 0) {
        feeds = DEFAULT_FEEDS;
    }
    const activeFeeds = feeds.filter(f => f.active !== false);
    let totalIngested = 0;
    for (const feed of activeFeeds) {
        try {
            const items = await parseRSSFeed(feed.url);
            const { ingested } = await ingestFeedItems(feed, items);
            totalIngested += ingested;
            await db.ref(`rssFeeds/${feed.id || feed.name}/lastFetched`).set(Date.now());
            await (0, utils_1.recordIngestionSuccess)(`rss-${feed.name}`, { packetCount: ingested });
            await (0, utils_1.sleep)(1000); // Rate limit
        }
        catch (error) {
            firebase_functions_1.logger.error(`RSS feed ${feed.name} failed:`, error);
            await (0, utils_1.recordIngestionError)(`rss-${feed.name}`, error);
        }
    }
    firebase_functions_1.logger.info(`RSS ingestion complete: ${totalIngested} items from ${activeFeeds.length} feeds`);
});
exports.ingestRSSFull = (0, scheduler_1.onSchedule)({ schedule: '0 4 * * *', memory: '1GiB', timeoutSeconds: 900, secrets: [OPENAI_API_KEY] }, async () => {
    firebase_functions_1.logger.info('Running full RSS ingestion');
    // Same as hourly but with more items per feed
    // Implementation similar to ingestRSSHourly
});
// ============================================================
// HTTP ENDPOINTS
// ============================================================
exports.ingestRSSNow = (0, https_1.onRequest)({ cors: true, memory: '512MiB', timeoutSeconds: 300 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    try {
        const db = (0, utils_1.getDb)();
        const feedName = req.query.feed;
        let feeds;
        if (feedName) {
            const snap = await db.ref(`rssFeeds/${feedName}`).once('value');
            feeds = snap.exists() ? [Object.assign(Object.assign({}, snap.val()), { id: feedName, name: snap.val().name || feedName, reliability: snap.val().reliability || 0.8 })] : [];
        }
        else {
            const snap = await db.ref('rssFeeds').once('value');
            if (snap.val()) {
                feeds = Object.entries(snap.val()).map(([key, val]) => (Object.assign(Object.assign({}, val), { id: key, name: val.name || key, reliability: val.reliability || 0.8 })));
            }
            else {
                feeds = DEFAULT_FEEDS;
            }
        }
        const results = {};
        for (const feed of feeds) {
            const items = await parseRSSFeed(feed.url);
            const { ingested, skipped } = await ingestFeedItems(feed, items);
            results[feed.name] = { items: items.length, ingested, skipped };
        }
        res.json({ ok: true, results });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.getRSSStatus = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const feedsSnap = await db.ref('rssFeeds').once('value');
        const feeds = feedsSnap.val() || {};
        const status = Object.entries(feeds).map(([id, feed]) => ({
            id,
            name: feed.name,
            url: feed.url,
            region: feed.region,
            active: feed.active !== false,
            lastFetched: feed.lastFetched,
            articleCount: feed.articleCount || 0
        }));
        res.json({ feeds: status });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.addRSSFeed = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    try {
        const db = (0, utils_1.getDb)();
        const { name, url, region, reliability } = req.body || {};
        if (!name || !url) {
            res.status(400).json({ error: 'name and url required' });
            return;
        }
        const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const feed = {
            id,
            name,
            url,
            region: region || 'global',
            reliability: reliability || 0.7,
            active: true
        };
        await db.ref(`rssFeeds/${id}`).set(feed);
        res.json({ ok: true, feed });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.updateRSSFeed = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    try {
        const db = (0, utils_1.getDb)();
        const _a = req.body || {}, { id } = _a, updates = __rest(_a, ["id"]);
        if (!id) {
            res.status(400).json({ error: 'id required' });
            return;
        }
        await db.ref(`rssFeeds/${id}`).update(updates);
        res.json({ ok: true });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.testRSSFeed = (0, https_1.onRequest)({ cors: true, timeoutSeconds: 30 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const url = req.query.url;
        if (!url) {
            res.status(400).json({ error: 'url required' });
            return;
        }
        const items = await parseRSSFeed(url);
        res.json({
            ok: true,
            itemCount: items.length,
            sample: items.slice(0, 3)
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ============================================================
// CREATE EMERGING REGION
// ============================================================
exports.createEmergingRegion = (0, https_1.onRequest)({ cors: true, memory: '512MiB', timeoutSeconds: 120 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const { regionId, // e.g., 'benin'
        regionName, // e.g., 'Benin'
        conflictType, // e.g., 'coup', 'civil_war', 'insurgency'
        searchTerms, // e.g., ['benin', 'cotonou', 'porto-novo']
        lat, // optional center latitude
        lng // optional center longitude
         } = req.body || req.query || {};
        if (!regionId || !regionName) {
            res.status(400).json({ error: 'regionId and regionName required' });
            return;
        }
        const db = (0, utils_1.getDb)();
        const normalizedId = regionId.toLowerCase().replace(/\s+/g, '_');
        // Create the region
        await ensureRegionExists(normalizedId, regionName, conflictType || 'emerging');
        // Update with coordinates if provided
        if (lat && lng) {
            await db.ref(`regions/${normalizedId}`).update({
                center: { lat: parseFloat(lat), lng: parseFloat(lng) }
            });
        }
        // Store search terms for future scraping
        if (searchTerms && Array.isArray(searchTerms)) {
            await db.ref(`regions/${normalizedId}/searchTerms`).set(searchTerms);
        }
        // Immediately scrape relevant news
        const axios = (0, utils_1.getAxios)();
        const newsFeeds = [
            'https://feeds.bbci.co.uk/news/world/africa/rss.xml',
            'https://feeds.bbci.co.uk/news/world/rss.xml',
            'https://www.aljazeera.com/xml/rss/all.xml'
        ];
        const terms = searchTerms || [regionName.toLowerCase()];
        let ingestedCount = 0;
        for (const feedUrl of newsFeeds) {
            try {
                const items = await parseRSSFeed(feedUrl);
                // Filter items that mention the region
                const relevantItems = items.filter(item => {
                    const text = `${item.title} ${item.description}`.toLowerCase();
                    return terms.some((term) => text.includes(term.toLowerCase()));
                });
                for (const item of relevantItems.slice(0, 10)) {
                    const packetId = `emerging-${normalizedId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
                    // Normalize intel text
                    const normalizedTitle = (0, normalization_1.normalizeTitle)(item.title);
                    const normalizedSummary = (0, normalization_1.normalizeSummary)(item.description);
                    const quality = (0, normalization_1.scoreTextQuality)(normalizedTitle + ' ' + normalizedSummary);
                    // Skip low quality
                    if (quality < 0.2)
                        continue;
                    const packet = {
                        id: packetId,
                        title: normalizedTitle,
                        summary: normalizedSummary,
                        source: feedUrl.includes('bbc') ? 'BBC' : 'Al Jazeera',
                        sourceType: 'rss',
                        url: item.link,
                        region: normalizedId,
                        timestamp: item.pubDate ? new Date(item.pubDate).getTime() : Date.now(),
                        reliability: 0.85,
                        quality: quality,
                        normalized: true,
                        isEmerging: true,
                        conflictType: conflictType || 'emerging'
                    };
                    await db.ref(`osint_packets/${normalizedId}/packets/${packetId}`).set(packet);
                    await db.ref(`osint/${packetId}`).set(packet);
                    ingestedCount++;
                }
                await (0, utils_1.sleep)(500);
            }
            catch (feedErr) {
                firebase_functions_1.logger.warn(`Feed ${feedUrl} failed for emerging region:`, feedErr.message);
            }
        }
        // Create alert for new region
        await db.ref(`system/alerts/emergingRegion_${normalizedId}`).set({
            type: 'emerging_region_created',
            regionId: normalizedId,
            regionName,
            conflictType: conflictType || 'emerging',
            timestamp: Date.now(),
            ingestedCount,
            message: `New emerging conflict region created: ${regionName}`,
            severity: 'info'
        });
        firebase_functions_1.logger.info(`Created emerging region ${normalizedId} with ${ingestedCount} intel items`);
        res.json({
            ok: true,
            regionId: normalizedId,
            regionName,
            conflictType: conflictType || 'emerging',
            ingestedCount,
            message: `Region "${regionName}" created. ${ingestedCount} relevant news items ingested.`
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('Create emerging region failed:', error);
        res.status(500).json({ error: error.message });
    }
});
// Get list of all emerging/dynamic regions
exports.listEmergingRegions = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const regionsSnap = await db.ref('regions').once('value');
        const regions = regionsSnap.val() || {};
        const emergingRegions = Object.entries(regions)
            .filter(([_, data]) => data.isEmerging === true)
            .map(([id, data]) => ({
            id,
            name: data.name || data.displayName,
            conflictType: data.conflictType,
            createdAt: data.createdAt,
            active: data.active
        }));
        res.json({
            ok: true,
            count: emergingRegions.length,
            regions: emergingRegions
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ============================================================
// TEST ENDPOINT (No Auth - Rate Limited)
// ============================================================
exports.testRSSIngestion = (0, https_1.onRequest)({ cors: true, memory: '512MiB', timeoutSeconds: 120 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const db = (0, utils_1.getDb)();
    // Rate limit: 5 minute cooldown
    const rateLimitRef = db.ref('system/rateLimit/testRSSIngestion');
    const lastRun = (await rateLimitRef.once('value')).val();
    if (lastRun && Date.now() - lastRun < 5 * 60 * 1000) {
        const waitTime = Math.ceil((5 * 60 * 1000 - (Date.now() - lastRun)) / 1000);
        res.status(429).json({
            error: 'Rate limited',
            message: `Please wait ${waitTime} seconds before testing again`
        });
        return;
    }
    await rateLimitRef.set(Date.now());
    try {
        // Get first 2 feeds to test
        const feedsSnap = await db.ref('rssFeeds').limitToFirst(2).once('value');
        const feedsData = feedsSnap.val() || {};
        const feeds = Object.values(feedsData);
        if (feeds.length === 0) {
            res.json({ ok: false, error: 'No RSS feeds configured' });
            return;
        }
        let totalIngested = 0;
        let totalSkipped = 0;
        const results = [];
        for (const feed of feeds) {
            try {
                const items = await parseRSSFeed(feed.url);
                const { ingested, skipped } = await ingestFeedItems(feed, items);
                totalIngested += ingested;
                totalSkipped += skipped;
                results.push({ feed: feed.name, ingested, skipped, itemsFound: items.length, status: 'ok' });
            }
            catch (err) {
                results.push({ feed: feed.name, error: err.message, status: 'error' });
            }
        }
        res.json({
            ok: true,
            message: `Test ingestion complete`,
            totalIngested,
            totalSkipped,
            feedsTested: feeds.length,
            results
        });
    }
    catch (error) {
        res.status(500).json({ ok: false, error: error.message });
    }
});
//# sourceMappingURL=rss-feeds.js.map