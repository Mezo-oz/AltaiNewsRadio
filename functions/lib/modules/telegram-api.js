"use strict";
/**
 * Telegram API Module
 *
 * Real Telegram API integration for channel scraping.
 *
 * FIXED: Added memory allocation, better error handling, session checking
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.addTelegramChannel = exports.seedTelegramChannels = exports.setupTelegramAuth = exports.checkTelegramSession = exports.manageTelegramChannels = exports.getTelegramStatus = exports.searchTelegramChannel = exports.getTelegramChannelInfo = exports.getTelegramMessages = exports.ingestTelegramNow = exports.ingestTelegramHourly = void 0;
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const normalization_1 = require("./normalization");
const classification_1 = require("./classification");
const telemetry_1 = require("./telemetry");
const canonical_write_1 = require("./canonical-write");
const types_1 = require("./precursor/types");
const TELEGRAM_API_ID = (0, params_1.defineSecret)('TELEGRAM_API_ID');
const TELEGRAM_API_HASH = (0, params_1.defineSecret)('TELEGRAM_API_HASH');
const TELEGRAM_SESSION = (0, params_1.defineSecret)('TELEGRAM_SESSION');
// Cross-region detection keywords
const REGION_KEYWORDS = {
    ukraine: ['ukraine', 'kyiv', 'zelensky', 'donbas', 'crimea', 'kharkiv', 'odesa', 'ukrainian'],
    israel: ['israel', 'idf', 'netanyahu', 'tel aviv', 'jerusalem', 'west bank', 'israeli'],
    gaza: ['gaza', 'hamas', 'palestinian', 'rafah', 'gaza strip'],
    iran: ['iran', 'tehran', 'irgc', 'ayatollah', 'khamenei', 'iranian'],
    china: ['china', 'taiwan', 'beijing', 'pla', 'xi jinping', 'south china sea', 'chinese'],
    yemen: ['yemen', 'houthi', 'sanaa', 'aden', 'yemeni'],
    syria: ['syria', 'assad', 'damascus', 'idlib', 'aleppo', 'syrian'],
    russia: ['russia', 'moscow', 'putin', 'kremlin', 'russian'],
};
/**
 * Detect all relevant regions from text content
 */
function detectCrossRegions(text, primaryRegion) {
    const lowerText = text.toLowerCase();
    const regions = new Set([primaryRegion]);
    for (const [region, keywords] of Object.entries(REGION_KEYWORDS)) {
        if (keywords.some(kw => lowerText.includes(kw))) {
            regions.add(region);
        }
    }
    return Array.from(regions);
}
// ============================================================
// DEFAULT CHANNELS - Used if database has none configured
// ============================================================
const DEFAULT_CHANNELS = [
    // Ukraine - High priority
    { id: 'rybar', username: 'rybar', name: 'Рыбарь', region: 'ukraine', reliability: 0.70, active: true },
    { id: 'deepstate', username: 'DeepStateUA', name: 'DeepState', region: 'ukraine', reliability: 0.78, active: true },
    { id: 'wartranslated', username: 'wartranslated', name: 'War Translated', region: 'ukraine', reliability: 0.80, active: true },
    { id: 'meduzalive', username: 'meduzalive', name: 'Meduza Live', region: 'ukraine', reliability: 0.85, active: true },
    { id: 'bbcrussian', username: 'bbcrussian', name: 'BBC Russian', region: 'ukraine', reliability: 0.88, active: true },
    { id: 'ukraine_now', username: 'ukraine_now', name: 'Украина Сейчас', region: 'ukraine', reliability: 0.75, active: true },
    // Middle East
    { id: 'middle_east_spectator', username: 'Middle_East_Spectator', name: 'Middle East Spectator', region: 'israel', reliability: 0.72, active: true },
    { id: 'israelradar', username: 'israelradar', name: 'Israel Radar', region: 'israel', reliability: 0.75, active: true },
    // Iran
    { id: 'bbcpersian', username: 'bbcpersian', name: 'BBC Persian', region: 'iran', reliability: 0.85, active: true },
    // China
    { id: 'scmpnews', username: 'scaborubaetnews', name: 'SCMP', region: 'china', reliability: 0.80, active: false }, // May not exist
];
// ============================================================
// TELEGRAM API HELPERS
// ============================================================
async function fetchChannelMessages(channelUsername, limit = 20) {
    const axios = (0, utils_1.getAxios)();
    try {
        // Using public Telegram channel API endpoint (web scraping fallback)
        const url = `https://t.me/s/${channelUsername}`;
        const response = await axios.get(url, {
            timeout: 15000,
            headers: { 'User-Agent': 'Mozilla/5.0' }
        });
        const html = response.data;
        const messages = [];
        // Parse messages from HTML
        const messageMatches = html.match(/<div class="tgme_widget_message[^"]*"[^>]*>[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/gi) || [];
        for (const msgHtml of messageMatches.slice(0, limit)) {
            const textMatch = msgHtml.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
            const viewsMatch = msgHtml.match(/(\d+(?:\.\d+)?[KM]?)\s*views/i);
            const dateMatch = msgHtml.match(/datetime="([^"]+)"/i);
            const idMatch = msgHtml.match(/data-post="[^/]+\/(\d+)"/i);
            if (textMatch) {
                const text = textMatch[1].replace(/<[^>]*>/g, ' ').trim();
                let views = 0;
                if (viewsMatch) {
                    const viewStr = viewsMatch[1];
                    if (viewStr.includes('K'))
                        views = parseFloat(viewStr) * 1000;
                    else if (viewStr.includes('M'))
                        views = parseFloat(viewStr) * 1000000;
                    else
                        views = parseInt(viewStr);
                }
                messages.push({
                    id: idMatch ? idMatch[1] : `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    channelId: channelUsername,
                    text,
                    timestamp: dateMatch ? new Date(dateMatch[1]).getTime() : Date.now(),
                    views
                });
            }
        }
        return messages;
    }
    catch (error) {
        firebase_functions_1.logger.error(`Failed to fetch Telegram messages from ${channelUsername}:`, error.message);
        return [];
    }
}
async function ingestTelegramMessages(channel, messages) {
    const db = (0, utils_1.getDb)();
    let ingested = 0;
    let skipped = 0;
    for (const msg of messages) {
        try {
            // Check for duplicates
            const existingSnap = await db.ref(`telegram/messages/${channel.username}/${msg.id}`).once('value');
            if (existingSnap.exists()) {
                skipped++;
                continue;
            }
            // Save message
            await db.ref(`telegram/messages/${channel.username}/${msg.id}`).set(msg);
            // Create OSINT packet with normalized text
            const packetId = `telegram-${channel.username}-${msg.id}`;
            const primaryRegion = channel.region || 'global';
            // Normalize the Telegram message text
            const normalizedText = (0, normalization_1.normalizeTelegramMessage)(msg.text);
            const normalizedTitle = (0, normalization_1.normalizeTitle)(msg.text.substring(0, 150));
            // Log normalization stats
            (0, normalization_1.logNormalizationStats)(msg.text, normalizedText, `Telegram: ${channel.username}`);
            // Score quality and skip very low quality
            const quality = (0, normalization_1.scoreTextQuality)(normalizedText);
            if (quality < 0.15) {
                firebase_functions_1.logger.debug(`Skipping low-quality Telegram message from ${channel.username} (quality: ${quality.toFixed(2)})`);
                skipped++;
                continue;
            }
            // Classify the intel
            const classification = (0, classification_1.classifyIntel)(normalizedText, channel.reliability);
            // Check if should be filtered (propaganda, low credibility)
            const filterCheck = (0, classification_1.shouldFilterPacket)(classification);
            if (filterCheck.shouldFilter) {
                firebase_functions_1.logger.debug(`Filtering Telegram: "${normalizedTitle.substring(0, 40)}..." (reasons: ${filterCheck.reasons.join(', ')})`);
                skipped++;
                continue;
            }
            // Check for duplicates (non-blocking)
            try {
                const dupCheck = await (0, classification_1.checkDuplicate)(normalizedText, primaryRegion, 6);
                if (dupCheck.isDuplicate) {
                    firebase_functions_1.logger.debug(`Skipping duplicate Telegram: "${normalizedTitle.substring(0, 30)}..."`);
                    skipped++;
                    continue;
                }
            }
            catch (_a) {
                // Continue on failure
            }
            // CROSS-REGION: Detect all relevant regions from message text
            const allRegions = detectCrossRegions(normalizedText, primaryRegion);
            // DATA HYGIENE: Normalize source at write time
            const normalizedSource = (0, types_1.resolvePacketSource)({
                source: `Telegram: ${channel.name || channel.username}`,
                channel: channel.username,
                channelId: channel.id,
            });
            const packet = Object.assign({ id: packetId, title: normalizedTitle.substring(0, 100) + (normalizedTitle.length > 100 ? '...' : ''), summary: normalizedText.substring(0, 500), source: normalizedSource, sourceType: 'telegram', url: `https://t.me/${channel.username}/${msg.id}`, region: primaryRegion, timestamp: msg.timestamp, reliability: channel.reliability, quality: quality, normalized: true, classification: {
                    eventType: classification.eventType,
                    severity: classification.severity,
                    credibilityScore: classification.credibilityScore,
                    relevanceScore: classification.relevanceScore
                } }, (allRegions.length > 1 && { crossRegions: allRegions }));
            // CROSS-REGION: Store in all detected regions
            const startTime = Date.now();
            for (const region of allRegions) {
                const regionPacketId = allRegions.length > 1
                    ? `${packetId}-${region}` // Multi-region: add suffix
                    : packetId; // Single region: use base id
                await (0, canonical_write_1.writeCanonicalPacket)(region, regionPacketId, Object.assign(Object.assign({}, packet), { region: region }));
            }
            // Log cross-region if multiple
            if (allRegions.length > 1) {
                firebase_functions_1.logger.info(`Cross-region Telegram intel: "${normalizedTitle.substring(0, 40)}..." → [${allRegions.join(', ')}]`);
            }
            // Record telemetry
            const latencyMs = Date.now() - startTime;
            (0, telemetry_1.recordIngestion)(primaryRegion, `Telegram: ${channel.username}`, 'telegram', true, latencyMs, quality).catch(() => { });
            ingested++;
        }
        catch (err) {
            firebase_functions_1.logger.error(`Error processing Telegram message ${msg.id}:`, err.message);
            skipped++;
        }
    }
    return { ingested, skipped };
}
// ============================================================
// GET CHANNELS HELPER - Returns database channels or defaults
// ============================================================
async function getChannels(region) {
    const db = (0, utils_1.getDb)();
    try {
        // Read from telegram_channels (the one with full data)
        const channelsSnap = await db.ref('telegram_channels').once('value');
        const channelsData = channelsSnap.val();
        if (channelsData && Object.keys(channelsData).length > 0) {
            let channels = Object.entries(channelsData).map(([key, val]) => ({
                id: key,
                username: val.username || key,
                name: val.username || key,
                region: val.region || 'ukraine',
                reliability: val.reliability || 0.5,
                active: val.active !== false,
                bias: val.bias,
                lastScraped: val.lastScraped,
                lastMessageId: val.lastMessageId
            }));
            if (region) {
                channels = channels.filter(c => c.region === region);
            }
            return channels;
        }
    }
    catch (error) {
        firebase_functions_1.logger.warn('Failed to fetch channels from DB:', error.message);
    }
    return DEFAULT_CHANNELS;
}
// ============================================================
// SCHEDULED INGESTION
// ============================================================
exports.ingestTelegramHourly = (0, scheduler_1.onSchedule)({
    schedule: '30 * * * *',
    memory: '1GiB',
    timeoutSeconds: 540,
    secrets: [TELEGRAM_SESSION]
}, async () => {
    firebase_functions_1.logger.info('Starting hourly Telegram ingestion');
    const db = (0, utils_1.getDb)();
    const channels = await getChannels();
    const stats = { total: 0, ingested: 0, skipped: 0, errors: 0 };
    for (const channel of channels.filter(c => c.active !== false)) {
        try {
            const messages = await fetchChannelMessages(channel.username, 20);
            stats.total += messages.length;
            if (messages.length > 0) {
                const result = await ingestTelegramMessages(channel, messages);
                stats.ingested += result.ingested;
                stats.skipped += result.skipped;
                // Update channel last scraped
                await db.ref(`telegram/channels/${channel.id}/lastScraped`).set(Date.now());
            }
        }
        catch (err) {
            firebase_functions_1.logger.error(`Error scraping ${channel.username}:`, err.message);
            stats.errors++;
        }
        // Rate limiting
        await (0, utils_1.sleep)(2000);
    }
    // Record scraper run
    await db.ref('scraperRuns/telegram').push({
        timestamp: Date.now(),
        reports: stats.ingested,
        indicators: stats.skipped,
        errors: stats.errors
    });
    firebase_functions_1.logger.info('Telegram ingestion complete:', stats);
});
// ============================================================
// HTTP ENDPOINTS - With increased memory
// ============================================================
exports.ingestTelegramNow = (0, https_1.onRequest)({
    cors: true,
    memory: '1GiB',
    timeoutSeconds: 300,
    secrets: [TELEGRAM_SESSION]
}, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    try {
        const region = req.query.region;
        const channels = await getChannels(region);
        if (channels.length === 0) {
            res.status(404).json({ error: 'No channels found' });
            return;
        }
        const results = {};
        for (const channel of channels.filter(c => c.active !== false)) {
            try {
                const messages = await fetchChannelMessages(channel.username, 20);
                const { ingested, skipped } = await ingestTelegramMessages(channel, messages);
                results[channel.username] = { messages: messages.length, ingested, skipped, success: true };
            }
            catch (err) {
                results[channel.username] = { success: false, error: err.message };
            }
            await (0, utils_1.sleep)(1000);
        }
        res.json({ ok: true, channelsProcessed: Object.keys(results).length, results });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.getTelegramMessages = (0, https_1.onRequest)({ cors: true, memory: '512MiB' }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const channel = req.query.channel;
        const limit = parseInt(req.query.limit) || 50;
        if (!channel) {
            res.status(400).json({ error: 'channel required' });
            return;
        }
        const snap = await db.ref(`telegram/messages/${channel}`)
            .orderByChild('timestamp')
            .limitToLast(limit)
            .once('value');
        const messages = [];
        snap.forEach(child => {
            messages.push(child.val());
            return false;
        });
        res.json({ messages: messages.reverse() });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.getTelegramChannelInfo = (0, https_1.onRequest)({ cors: true, memory: '256MiB', timeoutSeconds: 30 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const username = req.query.username;
        if (!username) {
            res.status(400).json({ error: 'username required' });
            return;
        }
        const axios = (0, utils_1.getAxios)();
        const response = await axios.get(`https://t.me/${username}`, { timeout: 10000 });
        const html = response.data;
        const titleMatch = html.match(/<meta property="og:title" content="([^"]+)"/i);
        const descMatch = html.match(/<meta property="og:description" content="([^"]+)"/i);
        const imageMatch = html.match(/<meta property="og:image" content="([^"]+)"/i);
        res.json({
            username,
            title: titleMatch ? titleMatch[1] : username,
            description: descMatch ? descMatch[1] : '',
            image: imageMatch ? imageMatch[1] : null
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.searchTelegramChannel = (0, https_1.onRequest)({ cors: true, memory: '256MiB' }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const query = req.query.q;
        if (!query) {
            res.status(400).json({ error: 'query required' });
            return;
        }
        // Note: Telegram doesn't have a public search API
        // This would require integration with Telegram's API
        res.json({ message: 'Telegram search requires API integration', query });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ============================================================
// STATUS & CHANNELS LIST - FIXED with memory and fallbacks
// ============================================================
exports.getTelegramStatus = (0, https_1.onRequest)({ cors: true, memory: '512MiB', timeoutSeconds: 30 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const channels = await getChannels();
        const now = Date.now();
        const oneHourAgo = now - 60 * 60 * 1000;
        const status = channels.map(c => ({
            id: c.id,
            username: c.username,
            name: c.name || c.username,
            title: c.title || c.name || c.username,
            region: c.region,
            reliability: c.reliability || 0.5,
            active: c.active !== false,
            lastScraped: c.lastScraped || null,
            isRecent: (c.lastScraped || 0) > oneHourAgo,
            messageCount: c.messageCount || 0
        }));
        res.json({
            channels: status,
            total: channels.length,
            active: channels.filter(c => c.active !== false).length,
            usingDefaults: status.length === DEFAULT_CHANNELS.length && channels.every(c => DEFAULT_CHANNELS.some(d => d.id === c.id))
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('getTelegramStatus error:', error);
        // Return defaults on error so frontend doesn't break
        res.json({
            channels: DEFAULT_CHANNELS.map(c => ({
                id: c.id,
                username: c.username,
                name: c.name,
                title: c.name,
                region: c.region,
                reliability: c.reliability,
                active: c.active,
                lastScraped: null,
                isRecent: false,
                messageCount: 0
            })),
            total: DEFAULT_CHANNELS.length,
            active: DEFAULT_CHANNELS.filter(c => c.active).length,
            usingDefaults: true,
            error: error.message
        });
    }
});
// ============================================================
// ACTIVE CHANNELS LIST - New endpoint for admin panel
// ============================================================
exports.manageTelegramChannels = (0, https_1.onRequest)({ cors: true, memory: '512MiB', timeoutSeconds: 30 }, async (req, res) => {
    var _a;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        // Read action from query params OR body (for POST requests)
        const action = req.query.action || ((_a = req.body) === null || _a === void 0 ? void 0 : _a.action);
        const region = req.query.region;
        // Handle LIST action
        if (action === 'list' || !action) {
            const channels = await getChannels(region);
            const channelList = channels.map(c => ({
                id: c.id,
                username: c.username,
                name: c.name || c.username,
                region: c.region,
                reliability: c.reliability || 0.5,
                importance: c.importance || 0.5,
                bias: c.bias || 'unknown',
                active: c.active !== false,
                lastScraped: c.lastScraped || null
            }));
            res.json({
                channels: channelList,
                count: channelList.length,
                region: region || 'all'
            });
            return;
        }
        // Handle ADD action
        if (action === 'add' && req.method === 'POST') {
            const { username, config } = req.body || {};
            if (!username) {
                res.status(400).json({ error: 'username is required' });
                return;
            }
            // Extract from config object (frontend sends nested) or fallback to flat body
            const channelConfig = config || req.body;
            const channelRegion = channelConfig.region || 'global';
            // Clean username (remove @ if present)
            const cleanUsername = username.replace(/^@/, '');
            const channelId = cleanUsername.toLowerCase();
            const channel = {
                id: channelId,
                username: cleanUsername,
                name: channelConfig.name || cleanUsername,
                region: channelRegion,
                reliability: parseFloat(channelConfig.reliability) || 0.5,
                importance: parseFloat(channelConfig.importance) || 0.5,
                bias: channelConfig.bias || 'unknown',
                biasDirection: channelConfig.biasDirection || 'neutral',
                category: channelConfig.category || 'news',
                language: channelConfig.language || 'en',
                active: channelConfig.active !== false
            };
            await db.ref(`telegram_channels/${channelId}`).set(channel);
            firebase_functions_1.logger.info(`Added Telegram channel: @${cleanUsername}`, { channel });
            res.json({
                ok: true,
                message: `Added channel @${cleanUsername}`,
                channel
            });
            return;
        }
        // Handle DELETE/REMOVE action
        if ((action === 'delete' || action === 'remove') && req.method === 'POST') {
            const { username } = req.body || {};
            if (!username) {
                res.status(400).json({ error: 'username is required' });
                return;
            }
            const channelId = username.replace(/^@/, '').toLowerCase();
            await db.ref(`telegram_channels/${channelId}`).remove();
            firebase_functions_1.logger.info(`Deleted Telegram channel: ${channelId}`);
            res.json({
                ok: true,
                message: `Deleted channel @${channelId}`
            });
            return;
        }
        res.status(400).json({ error: `Unknown action: ${action}` });
    }
    catch (error) {
        firebase_functions_1.logger.error('manageTelegramChannels error:', error);
        res.status(500).json({
            error: error.message,
            channels: [],
            count: 0
        });
    }
});
// ============================================================
// SESSION CONFIGURATION - New endpoint for admin panel
// ============================================================
exports.checkTelegramSession = (0, https_1.onRequest)({ cors: true, memory: '256MiB', secrets: [TELEGRAM_SESSION, TELEGRAM_API_ID, TELEGRAM_API_HASH] }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        // Check if secrets are configured
        const hasApiId = !!process.env.TELEGRAM_API_ID || TELEGRAM_API_ID.value();
        const hasApiHash = !!process.env.TELEGRAM_API_HASH || TELEGRAM_API_HASH.value();
        const hasSession = !!process.env.TELEGRAM_SESSION || TELEGRAM_SESSION.value();
        res.json({
            configured: hasApiId && hasApiHash,
            hasSession: hasSession,
            method: hasSession ? 'mtproto' : 'web_scraping',
            status: hasSession ? 'active' : 'limited',
            note: hasSession
                ? 'Full MTProto session available'
                : 'Using public web scraping (limited rate)'
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('checkTelegramSession error:', error);
        res.json({
            configured: false,
            hasSession: false,
            method: 'web_scraping',
            status: 'limited',
            error: error.message
        });
    }
});
exports.setupTelegramAuth = (0, https_1.onRequest)({ cors: true, memory: '256MiB', secrets: [TELEGRAM_API_ID, TELEGRAM_API_HASH] }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    // This would set up Telegram MTProto authentication
    // For now, we're using the public web scraping method
    res.json({
        message: 'Telegram auth setup would configure MTProto session',
        note: 'Currently using public web scraping method'
    });
});
// ============================================================
// SEED DEFAULT CHANNELS
// ============================================================
exports.seedTelegramChannels = (0, https_1.onRequest)({ cors: true, memory: '256MiB' }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    try {
        const db = (0, utils_1.getDb)();
        const forceOverwrite = req.query.force === 'true';
        // Check existing channels
        const existingSnap = await db.ref('telegram/channels').once('value');
        const existing = existingSnap.val() || {};
        const existingCount = Object.keys(existing).length;
        if (existingCount > 0 && !forceOverwrite) {
            res.json({
                ok: false,
                message: `${existingCount} channels already exist. Use ?force=true to overwrite.`,
                existingChannels: Object.keys(existing)
            });
            return;
        }
        // Seed default channels
        const updates = {};
        for (const channel of DEFAULT_CHANNELS) {
            updates[channel.id] = channel;
        }
        await db.ref('telegram/channels').set(updates);
        res.json({
            ok: true,
            message: `Seeded ${DEFAULT_CHANNELS.length} channels`,
            channels: DEFAULT_CHANNELS.map(c => ({ id: c.id, username: c.username, region: c.region }))
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ============================================================
// ADD/UPDATE CHANNEL - For admin panel
// ============================================================
exports.addTelegramChannel = (0, https_1.onRequest)({ cors: true, memory: '256MiB' }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    try {
        const db = (0, utils_1.getDb)();
        const { username, region, reliability } = req.body || {};
        if (!username || !region) {
            res.status(400).json({ error: 'username and region are required' });
            return;
        }
        // Clean username (remove @ if present)
        const cleanUsername = username.replace(/^@/, '');
        const channelId = cleanUsername.toLowerCase();
        const channel = {
            id: channelId,
            username: cleanUsername,
            name: cleanUsername,
            region: region,
            reliability: parseFloat(reliability) || 0.5,
            active: true
        };
        await db.ref(`telegram/channels/${channelId}`).set(channel);
        res.json({
            ok: true,
            message: `Added channel @${cleanUsername}`,
            channel
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=telegram-api.js.map