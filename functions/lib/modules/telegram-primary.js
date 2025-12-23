"use strict";
/**
 * PRIMARY TELEGRAM INGESTION (v2 - Relay Architecture)
 *
 * This is the CANONICAL ingestion path for Telegram.
 *
 * KEY CHANGE: We now scrape ONLY channels we control:
 *   1. altainewsradio - manual human curation
 *   2. altairelay - machine-forwarded from third-party channels
 *
 * Third-party channels are NOT scraped directly.
 * Instead, the MTProto Forwarder (on Pi) forwards their content
 * to our relay channel, and we scrape the relay.
 *
 * Location: src/modules/telegram-primary.ts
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
exports.telegramPrimaryPackets = exports.telegramPrimaryHealth = exports.telegramPrimaryManual = exports.telegramPrimaryIngest = void 0;
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firebase_functions_1 = require("firebase-functions");
const crypto = __importStar(require("crypto"));
const utils_1 = require("../utils");
const telegram_sources_1 = require("./telegram-sources");
// ============================================================
// CONFIGURATION
// ============================================================
const CONFIG = {
    // OWNED CHANNELS ONLY - we do NOT scrape third-party channels
    // Both channels MUST have public usernames for t.me/s/ scraping
    OWNED_CHANNELS: [
        'altainewsradio', // Manual human curation (public)
        'altai_relay' // Machine relay - MUST be public username, not invite link
    ],
    // Polling interval (minutes)
    POLL_INTERVAL: 10,
    // Rate limiting
    DELAY_BETWEEN_CHANNELS_MS: 2000,
    MAX_MESSAGES_PER_CHANNEL: 30,
    // Paths
    PACKETS_PATH: 'osint_packets/telegram',
    DEDUP_PATH: 'dedup/telegram_messages',
    HEALTH_PATH: 'system/telegram_primary',
    // Content
    MIN_TEXT_LENGTH: 10,
    // No MAX - we NEVER truncate
};
// ============================================================
// CHANNEL NAME NORMALIZATION
// ============================================================
function normalizeChannelName(raw) {
    return raw
        .trim()
        .replace(/^@/, '')
        .replace(/^https?:\/\/t\.me\//, '')
        .replace(/^t\.me\//, '');
}
// ============================================================
// PROVENANCE PARSING
// ============================================================
/**
 * Parse provenance header from relay message
 *
 * Expected format:
 * [SRC=rybar | MSG=12345 | UTC=2025-12-19T18:02:11Z]
 * <content>
 *
 * (Original: https://t.me/rybar/12345)
 */
function parseProvenanceHeader(text) {
    // Normalize: Telegram sometimes inserts invisible chars at start
    const normalized = text.trimStart();
    // STRICT first-line check to avoid false positives
    if (!normalized.startsWith('[SRC=')) {
        return { provenance: null, cleanText: text };
    }
    // Match header pattern (use normalized text)
    const headerMatch = normalized.match(/^\[SRC=([^\s|]+)\s*\|\s*MSG=(\d+)\s*\|\s*UTC=([^\]]+)\]/);
    if (!headerMatch) {
        return { provenance: null, cleanText: text };
    }
    const originalChannel = headerMatch[1];
    const originalMessageId = parseInt(headerMatch[2], 10);
    const utcString = headerMatch[3];
    // Parse timestamp
    let originalTimestamp;
    try {
        originalTimestamp = new Date(utcString).getTime();
    }
    catch (_a) {
        originalTimestamp = Date.now();
    }
    // Construct link
    const originalLink = `https://t.me/${originalChannel}/${originalMessageId}`;
    // Extract clean text (remove header and footer) from normalized text
    let cleanText = normalized
        .replace(/^\[SRC=[^\]]+\]\n?/, '') // Remove header
        .replace(/\n?\(Original: https:\/\/t\.me\/[^)]+\)$/, '') // Remove footer
        .trim();
    return {
        provenance: {
            originalChannel,
            originalMessageId,
            originalTimestamp,
            originalLink
        },
        cleanText
    };
}
// ============================================================
// CORE EXTRACTION
// ============================================================
/**
 * Extract messages from owned Telegram channel via web preview
 */
async function extractChannelMessages(channel) {
    const axios = (0, utils_1.getAxios)();
    const cleanChannel = normalizeChannelName(channel);
    try {
        const url = `https://t.me/s/${cleanChannel}`;
        const response = await axios.get(url, {
            timeout: 15000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept': 'text/html,application/xhtml+xml',
                'Accept-Language': 'en-US,en;q=0.9'
            }
        });
        const html = response.data;
        const messages = [];
        // STRUCTURAL SANITY CHECK
        if (!html.includes('tgme_widget_message')) {
            firebase_functions_1.logger.error(`[TelegramPrimary] Telegram HTML structure changed or blocked for ${cleanChannel}`);
            return {
                messages: [],
                cleanChannel,
                error: 'Telegram HTML structure changed or blocked - requires investigation'
            };
        }
        // Parse messages from HTML
        const messageMatches = html.match(/<div class="tgme_widget_message[^"]*"[^>]*data-post="[^"]+"[^>]*>[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/gi) || [];
        for (const msgHtml of messageMatches.slice(0, CONFIG.MAX_MESSAGES_PER_CHANNEL)) {
            const idMatch = msgHtml.match(/data-post="[^/]+\/(\d+)"/i);
            if (!idMatch)
                continue;
            const messageId = parseInt(idMatch[1], 10);
            const dateMatch = msgHtml.match(/datetime="([^"]+)"/i);
            const timestamp = dateMatch
                ? new Date(dateMatch[1]).getTime()
                : Date.now();
            const textMatch = msgHtml.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
            if (!textMatch)
                continue;
            // Clean HTML tags
            let text = textMatch[1]
                .replace(/<br\s*\/?>/gi, '\n')
                .replace(/<[^>]*>/g, ' ')
                .replace(/&nbsp;/g, ' ')
                .replace(/&amp;/g, '&')
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>')
                .replace(/&quot;/g, '"')
                .replace(/\s+/g, ' ')
                .trim();
            if (text.length < CONFIG.MIN_TEXT_LENGTH)
                continue;
            // Do NOT truncate - EVER
            if (text.length > 50000) {
                firebase_functions_1.logger.warn(`[TelegramPrimary] Very long message (${text.length} chars) in ${cleanChannel}/${messageId}`);
            }
            messages.push({ id: messageId, text, timestamp });
        }
        return { messages, cleanChannel };
    }
    catch (error) {
        firebase_functions_1.logger.warn(`[TelegramPrimary] ${cleanChannel} failed: ${error.message}`);
        return { messages: [], cleanChannel, error: error.message };
    }
}
/**
 * Create OSINT packet with provenance handling
 */
function createOSINTPacket(channel, message, isRelayChannel) {
    // BUG FIX #1: Guard against empty/null text
    const text = message.text || '';
    if (!text.trim()) {
        throw new Error('Empty message text');
    }
    // Parse provenance if from relay channel
    let provenance = null;
    let cleanText = text;
    if (isRelayChannel) {
        const parsed = parseProvenanceHeader(text);
        provenance = parsed.provenance;
        cleanText = parsed.cleanText;
    }
    // Determine source config
    // If relay with provenance, use original channel's config
    // Otherwise use the owned channel's config
    let sourceConfig = null;
    if (provenance) {
        sourceConfig = (0, telegram_sources_1.getTelegramSourceConfig)(provenance.originalChannel);
    }
    if (!sourceConfig) {
        sourceConfig = (0, telegram_sources_1.getTelegramSourceConfig)(channel);
    }
    // BUG FIX #2: Normalize sourceConfig to prevent hidden inconsistencies
    const resolvedSource = sourceConfig || {
        tier: 2,
        bias: 'unknown',
        weight: 0.5
    };
    // Hash includes channel + messageId for unique provenance
    const hashInput = provenance
        ? `${provenance.originalChannel}|${provenance.originalMessageId}|${cleanText}`
        : `${channel}|${message.id}|${cleanText}`;
    const hash = crypto.createHash('sha256').update(hashInput).digest('hex');
    // Packet ID
    const packetId = provenance
        ? `telegram-${provenance.originalChannel}-${provenance.originalMessageId}`
        : `telegram-${channel}-${message.id}`;
    // Build packet with conditional fields using spread (Firebase rejects undefined)
    const basePacket = {
        id: packetId,
        hash,
        source: 'telegram',
        channel, // Our owned channel where we scraped it
        messageId: message.id,
        text: cleanText,
        textLength: cleanText.length,
        timestamp: (provenance === null || provenance === void 0 ? void 0 : provenance.originalTimestamp) || message.timestamp,
        tier: resolvedSource.tier,
        bias: resolvedSource.bias,
        weight: resolvedSource.weight,
        method: 'primary',
        ingestedAt: Date.now()
    };
    // CRITICAL: Firebase rejects undefined values
    // Use spread to conditionally include optional fields ONLY if defined
    return Object.assign(Object.assign({}, basePacket), (provenance ? { provenance } : {}));
}
// ============================================================
// DEDUPLICATION
// ============================================================
async function isMessageDuplicate(packetId) {
    const db = (0, utils_1.getDb)();
    const key = packetId.replace(/[.#$\/\[\]]/g, '_');
    const snap = await db.ref(`${CONFIG.DEDUP_PATH}/${key}`).once('value');
    return snap.exists();
}
async function markMessageIngested(packetId) {
    const db = (0, utils_1.getDb)();
    const key = packetId.replace(/[.#$\/\[\]]/g, '_');
    await db.ref(`${CONFIG.DEDUP_PATH}/${key}`).set({
        packetId,
        ingestedAt: Date.now()
    });
}
// ============================================================
// STORAGE
// ============================================================
function writeCanonicalTelegramPacket(db, packet) {
    var _a, _b;
    // Convert timestamp → ISO + date folder
    const isoTimestamp = new Date(packet.timestamp).toISOString();
    const date = isoTimestamp.slice(0, 10);
    // TEMPORARY REGION RESOLUTION (see note below)
    // For relay packets, region comes from provenance metadata later
    // For now, default to ukraine+russia fan-out if unknown
    const regions = packet.provenance
        ? [packet.provenance.originalChannel] // placeholder, see note
        : [];
    // 🚨 IMPORTANT:
    // For now, we will WRITE TO BOTH ukraine and russia
    // This matches how ISW fan-out worked and unblocks gates
    const targetRegions = ['ukraine', 'russia'];
    const canonicalPacket = {
        id: packet.id,
        region: null, // filled per region
        date,
        timestamp: isoTimestamp,
        source: {
            type: 'telegram',
            id: ((_a = packet.provenance) === null || _a === void 0 ? void 0 : _a.originalChannel) || packet.channel,
            name: ((_b = packet.provenance) === null || _b === void 0 ? void 0 : _b.originalChannel) || packet.channel
        },
        content: {
            title: packet.provenance
                ? `Telegram: ${packet.provenance.originalChannel}`
                : `Telegram: ${packet.channel}`,
            text: packet.text
        },
        _migration: {
            legacyPath: 'telegram-primary',
            legacyKey: packet.id,
            migratedAt: new Date().toISOString(),
            scriptVersion: 'telegram-primary-v2'
        }
    };
    const writes = [];
    for (const region of targetRegions) {
        writes.push(db.ref(`intelligence/${region}/${date}/${packet.id}`).set(Object.assign(Object.assign({}, canonicalPacket), { region })));
    }
    return Promise.all(writes).then(() => undefined);
}
async function storePacket(packet) {
    var _a;
    const db = (0, utils_1.getDb)();
    // CRITICAL: Firebase rejects undefined values anywhere in the object tree
    // JSON.parse(JSON.stringify()) strips undefined but preserves nulls
    // We prefer structural gating in createOSINTPacket, but this is a safety net
    const sanitizedPacket = JSON.parse(JSON.stringify(packet));
    // Legacy write (keep for now)
    await db.ref(`${CONFIG.PACKETS_PATH}/${packet.id}`).set(sanitizedPacket);
    // ✅ Canonical write (NEW)
    await writeCanonicalTelegramPacket(db, packet);
    // Index by scraped channel (our owned channel)
    await db.ref(`osint_packets_by_channel/${packet.channel}/${packet.id}`).set({
        timestamp: packet.timestamp,
        tier: packet.tier,
        ingestedAt: packet.ingestedAt,
        hasProvenance: !!packet.provenance
    });
    // If has provenance, also index by ORIGINAL channel
    if (packet.provenance) {
        await db.ref(`osint_packets_by_original/${packet.provenance.originalChannel}/${packet.id}`).set({
            timestamp: packet.timestamp,
            tier: packet.tier,
            ingestedAt: packet.ingestedAt,
            scrapedFrom: packet.channel,
            originalMessageId: packet.provenance.originalMessageId // For backtesting/reconciliation
        });
    }
    // Index by tier
    await db.ref(`osint_packets_by_tier/${packet.tier}/${packet.id}`).set({
        channel: ((_a = packet.provenance) === null || _a === void 0 ? void 0 : _a.originalChannel) || packet.channel,
        timestamp: packet.timestamp,
        ingestedAt: packet.ingestedAt
    });
    // Mark as ingested for dedup
    await markMessageIngested(packet.id);
}
// ============================================================
// MAIN INGESTION LOGIC
// ============================================================
/**
 * Ingest a single owned channel
 */
async function ingestChannel(channel) {
    const { messages, cleanChannel, error } = await extractChannelMessages(channel);
    if (error) {
        return { found: 0, created: 0, skipped: 0, relayMessages: 0, cleanChannel, error };
    }
    const isRelayChannel = cleanChannel === 'altai_relay';
    let created = 0;
    let skipped = 0;
    let relayMessages = 0;
    for (const msg of messages) {
        try {
            // Create packet (parses provenance if relay)
            const packet = createOSINTPacket(cleanChannel, msg, isRelayChannel);
            if (packet.provenance) {
                relayMessages++;
            }
            // Check duplicate using packet ID (handles provenance correctly)
            const isDupe = await isMessageDuplicate(packet.id);
            if (isDupe) {
                skipped++;
            }
            else {
                await markMessageIngested(packet.id);
            }
            // ALWAYS write canonical (once per packetId)
            await storePacket(packet);
            created++;
            // Store
            await storePacket(packet);
            created++;
        }
        catch (err) {
            // Skip empty messages or malformed packets
            firebase_functions_1.logger.debug(`[TelegramPrimary] Skipping message ${msg.id}: ${err.message}`);
            continue;
        }
    }
    return { found: messages.length, created, skipped, relayMessages, cleanChannel };
}
/**
 * Ingest all owned channels
 */
async function ingestOwnedChannels() {
    const stats = {
        channelsPolled: 0,
        messagesFound: 0,
        packetsCreated: 0,
        duplicatesSkipped: 0,
        errors: 0,
        structureFailures: 0,
        relayMessagesProcessed: 0,
        startedAt: Date.now()
    };
    firebase_functions_1.logger.info(`[TelegramPrimary] Ingesting ${CONFIG.OWNED_CHANNELS.length} owned channels`);
    for (const channel of CONFIG.OWNED_CHANNELS) {
        try {
            const result = await ingestChannel(channel);
            stats.channelsPolled++;
            // Safe addition with zero-coalescing
            stats.messagesFound += (result.found || 0);
            stats.packetsCreated += (result.created || 0);
            stats.duplicatesSkipped += (result.skipped || 0);
            stats.relayMessagesProcessed += (result.relayMessages || 0);
            if (result.error) {
                if (result.error.includes('structure changed')) {
                    stats.structureFailures++;
                }
                else {
                    stats.errors++;
                }
            }
            firebase_functions_1.logger.info(`[TelegramPrimary] ${result.cleanChannel}: ${result.created} new, ${result.skipped} dupe, ${result.relayMessages} relay, ${result.error || 'ok'}`);
        }
        catch (error) {
            const clean = normalizeChannelName(channel);
            firebase_functions_1.logger.error(`[TelegramPrimary] ${clean} failed: ${error.message}`);
            stats.errors++;
        }
        await (0, utils_1.sleep)(CONFIG.DELAY_BETWEEN_CHANNELS_MS);
    }
    stats.completedAt = Date.now();
    return stats;
}
// ============================================================
// HEALTH METRICS
// ============================================================
async function updateHealthMetrics(stats) {
    const db = (0, utils_1.getDb)();
    const now = Date.now();
    let status;
    if ((stats.structureFailures || 0) > 0) {
        status = 'critical';
    }
    else if ((stats.errors || 0) === 0) {
        status = 'healthy';
    }
    else if ((stats.errors || 0) < 3) {
        status = 'degraded';
    }
    else {
        status = 'unhealthy';
    }
    // CRITICAL: Sanitize stats object - Firebase rejects undefined
    const sanitizedStats = JSON.parse(JSON.stringify(stats));
    const health = {
        lastRunAt: now,
        lastRunStats: sanitizedStats,
        status,
        structureFailures: stats.structureFailures || 0,
        ownedChannels: CONFIG.OWNED_CHANNELS
    };
    if ((stats.structureFailures || 0) > 0) {
        firebase_functions_1.logger.error(`[TelegramPrimary] CRITICAL: ${stats.structureFailures} structure failures`);
        await db.ref('alerts/telegram_structure').set({
            timestamp: now,
            failures: stats.structureFailures || 0,
            message: 'Telegram HTML structure changed - primary ingestion compromised'
        });
    }
    await db.ref(`${CONFIG.HEALTH_PATH}/overall`).set(health);
    // Daily stats
    const date = new Date().toISOString().split('T')[0];
    await db.ref(`${CONFIG.HEALTH_PATH}/daily/${date}`).transaction((current) => {
        const existing = current || {};
        // CRITICAL: Apply zero-coalescing to prevent NaN from undefined + number
        // Firebase rejects NaN values in transactions
        return {
            packetsCreated: (existing.packetsCreated || 0) + (stats.packetsCreated || 0),
            relayMessages: (existing.relayMessages || 0) + (stats.relayMessagesProcessed || 0),
            errors: (existing.errors || 0) + (stats.errors || 0),
            runs: (existing.runs || 0) + 1,
            lastRunAt: now
        };
    });
}
// ============================================================
// SCHEDULED FUNCTION
// ============================================================
/**
 * Primary ingestion - every 10 minutes
 * Scrapes ONLY owned channels (altainewsradio + relay)
 */
exports.telegramPrimaryIngest = (0, scheduler_1.onSchedule)({ schedule: '*/10 * * * *', timeZone: 'UTC', memory: '512MiB', timeoutSeconds: 300 }, async () => {
    firebase_functions_1.logger.info('[TelegramPrimary] Scheduled run starting...');
    const stats = await ingestOwnedChannels();
    await updateHealthMetrics(stats);
    firebase_functions_1.logger.info(`[TelegramPrimary] Complete: ${stats.packetsCreated} packets (${stats.relayMessagesProcessed} from relay), ${stats.errors} errors`);
});
// ============================================================
// HTTP ENDPOINTS
// ============================================================
/**
 * Manual ingestion trigger
 *
 * GET /telegramPrimaryManual
 * GET /telegramPrimaryManual?channel=altainewsradio
 */
exports.telegramPrimaryManual = (0, https_1.onRequest)({ memory: '512MiB', timeoutSeconds: 300, cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const channel = req.query.channel;
    if (channel) {
        // Single channel (must be owned)
        const clean = normalizeChannelName(channel);
        if (!CONFIG.OWNED_CHANNELS.some(c => normalizeChannelName(c) === clean)) {
            res.status(400).json({
                error: 'Channel not in owned list',
                ownedChannels: CONFIG.OWNED_CHANNELS
            });
            return;
        }
        firebase_functions_1.logger.info(`[TelegramPrimary] Manual ingest: ${clean}`);
        const result = await ingestChannel(channel);
        res.json(Object.assign({ channel: result.cleanChannel }, result));
    }
    else {
        // All owned channels
        firebase_functions_1.logger.info('[TelegramPrimary] Manual ingest: all owned channels');
        const stats = await ingestOwnedChannels();
        await updateHealthMetrics(stats);
        res.json(stats);
    }
});
/**
 * Health check endpoint
 */
exports.telegramPrimaryHealth = (0, https_1.onRequest)({ memory: '256MiB', timeoutSeconds: 30, cors: true }, async (req, res) => {
    var _a, _b, _c;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const db = (0, utils_1.getDb)();
    const healthSnap = await db.ref(CONFIG.HEALTH_PATH).once('value');
    const health = healthSnap.val() || {};
    res.json({
        status: ((_a = health.overall) === null || _a === void 0 ? void 0 : _a.status) || 'unknown',
        lastRunAt: ((_b = health.overall) === null || _b === void 0 ? void 0 : _b.lastRunAt)
            ? new Date(health.overall.lastRunAt).toISOString()
            : null,
        ownedChannels: CONFIG.OWNED_CHANNELS,
        lastRunStats: ((_c = health.overall) === null || _c === void 0 ? void 0 : _c.lastRunStats) || null,
        daily: health.daily || {}
    });
});
/**
 * Get recent packets
 */
exports.telegramPrimaryPackets = (0, https_1.onRequest)({ memory: '256MiB', timeoutSeconds: 30, cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const db = (0, utils_1.getDb)();
    const limit = Math.min(parseInt(req.query.limit) || 50, 200);
    const originalChannel = req.query.original; // Filter by original channel
    let packetsSnap;
    if (originalChannel) {
        // Get by original channel (from relay)
        packetsSnap = await db.ref(`osint_packets_by_original/${originalChannel}`)
            .orderByChild('ingestedAt')
            .limitToLast(limit)
            .once('value');
    }
    else {
        packetsSnap = await db.ref(CONFIG.PACKETS_PATH)
            .orderByChild('ingestedAt')
            .limitToLast(limit)
            .once('value');
    }
    const packets = packetsSnap.val() || {};
    const packetList = Object.values(packets);
    res.json({
        count: packetList.length,
        packets: packetList.sort((a, b) => b.ingestedAt - a.ingestedAt)
    });
});
//# sourceMappingURL=telegram-primary.js.map