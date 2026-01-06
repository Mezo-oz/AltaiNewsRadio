"use strict";
/**
 * POST PARSER - TELEGRAM PLATFORM
 *
 * Parses Telegram posts from t.me URLs.
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ V1 STABILITY: TEXT-ONLY MODE
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Media extraction is DISABLED in V1 to avoid CORS blocking.
 * All media fields return null. Users view media at source via URL.
 *
 * @module post-parser/platforms/telegram
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeTelegramUrl = normalizeTelegramUrl;
exports.getTelegramCacheKey = getTelegramCacheKey;
exports.parseTelegram = parseTelegram;
exports.isTelegramUrl = isTelegramUrl;
exports.validateTelegramUrl = validateTelegramUrl;
const location_extractor_1 = require("../location-extractor");
// ═══════════════════════════════════════════════════════════════════════════════
// URL NORMALIZATION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Normalize Telegram URL to canonical form.
 *
 * Handles:
 * - https://t.me/channel/12345
 * - https://t.me/s/channel/12345 (preview mode)
 * - http://t.me/channel/12345
 * - t.me/channel/12345
 * - telegram.me/channel/12345
 *
 * @returns Normalized { channel, postId } or null if invalid
 */
function normalizeTelegramUrl(url) {
    const match = url.match(/(?:https?:\/\/)?(?:t\.me|telegram\.me)\/(?:s\/)?([^\/]+)\/(\d+)/i);
    if (!match)
        return null;
    return {
        channel: match[1].toLowerCase(),
        postId: match[2]
    };
}
/**
 * Generate consistent cache key from channel and postId.
 */
function getTelegramCacheKey(channel, postId) {
    return `${channel.toLowerCase()}_${postId}`;
}
// ═══════════════════════════════════════════════════════════════════════════════
// HTML PARSING HELPERS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Extract text content from Telegram embed HTML.
 */
function extractText(html) {
    const textMatch = html.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    if (!textMatch)
        return '';
    return textMatch[1]
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .trim();
}
/**
 * Extract author name from Telegram embed HTML.
 */
function extractAuthor(html, fallback) {
    const authorMatch = html.match(/<a class="tgme_widget_message_owner_name"[^>]*>([^<]+)<\/a>/i);
    return authorMatch ? authorMatch[1].trim() : fallback;
}
/**
 * Extract timestamp from Telegram embed HTML.
 */
function extractTimestamp(html) {
    const timeMatch = html.match(/<time[^>]*datetime="([^"]+)"/i);
    return timeMatch ? timeMatch[1] : undefined;
}
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN PARSER
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Parse a Telegram post.
 *
 * V1: Returns text content only. All media fields are null.
 *
 * @param url - Telegram post URL (t.me/channel/12345)
 * @param _botToken - Unused in V1 (kept for API compatibility)
 * @returns Parsed post data
 */
async function parseTelegram(url, _botToken) {
    var _a;
    // Normalize and extract channel and post ID
    const normalized = normalizeTelegramUrl(url);
    if (!normalized) {
        throw new Error('Invalid Telegram URL format');
    }
    const { channel, postId } = normalized;
    // ═══════════════════════════════════════════════════════════════════════════
    // V1 STABILITY: Skip all Bot API media extraction
    // ═══════════════════════════════════════════════════════════════════════════
    // Fetch embed page for text extraction
    const embedUrl = `https://t.me/${channel}/${postId}?embed=1&mode=tme`;
    const response = await fetch(embedUrl, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
    });
    if (!response.ok) {
        throw new Error(`Failed to fetch Telegram post: ${response.status}`);
    }
    const html = await response.text();
    // Extract content
    const text = extractText(html);
    const author = extractAuthor(html, channel);
    const publishedAt = extractTimestamp(html);
    // Generate title from first line
    const title = ((_a = text.split('\n')[0]) === null || _a === void 0 ? void 0 : _a.substring(0, 100)) || `Post from @${channel}`;
    // Extract location hints (still useful for map markers)
    const location = (0, location_extractor_1.extractLocationHints)(text);
    return {
        platform: 'telegram',
        url: `https://t.me/${channel}/${postId}`,
        channel,
        author,
        title,
        text,
        description: text.substring(0, 500),
        publishedAt,
        // V1 STABILITY: All media fields null
        thumbnailUrl: null,
        videoUrl: null,
        videoExternal: false,
        requiresForward: false,
        mediaType: null,
        mediaUrls: [],
        location
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Check if URL is a valid Telegram post URL.
 */
function isTelegramUrl(url) {
    return /(?:https?:\/\/)?(?:t\.me|telegram\.me)\/[^\/]+\/\d+/i.test(url);
}
/**
 * Validate Telegram URL format.
 */
function validateTelegramUrl(url) {
    if (!url) {
        return { valid: false, error: 'URL is required' };
    }
    const normalized = normalizeTelegramUrl(url);
    if (!normalized) {
        return { valid: false, error: 'Invalid Telegram URL format. Expected: t.me/channel/12345' };
    }
    return { valid: true };
}
//# sourceMappingURL=telegram.js.map