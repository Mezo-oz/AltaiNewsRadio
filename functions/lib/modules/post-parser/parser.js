"use strict";
/**
 * POST PARSER - MAIN ENTRY POINT
 *
 * Unified parser that detects platform and routes to appropriate handler.
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ V1 STABILITY: MEDIA INGESTION DISABLED
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Media extraction (images/MP4s) is intentionally DISABLED in V1.
 * This avoids CORS blocking when browsers try to load Telegram-hosted media.
 *
 * All markers are text-only. Primary media remains at source.
 * Users view media via sourceUrl link.
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * @module post-parser/parser
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectPlatform = detectPlatform;
exports.parsePost = parsePost;
exports.parsePostSafe = parsePostSafe;
exports.isSupportedUrl = isSupportedUrl;
exports.validateUrl = validateUrl;
const telegram_1 = require("./platforms/telegram");
const twitter_1 = require("./platforms/twitter");
const generic_1 = require("./platforms/generic");
// ═══════════════════════════════════════════════════════════════════════════════
// PLATFORM DETECTION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Detect platform from URL.
 */
function detectPlatform(url) {
    const lower = url.toLowerCase();
    if (lower.includes('t.me/') || lower.includes('telegram.me/')) {
        return 'telegram';
    }
    if (lower.includes('twitter.com/') || lower.includes('x.com/')) {
        return 'twitter';
    }
    return 'generic';
}
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN PARSER
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Parse a URL from any supported platform.
 *
 * Automatically detects platform and routes to appropriate parser.
 *
 * @param url - URL to parse
 * @param options - Parse options (botToken, downloadMedia)
 * @returns Parsed post data
 */
async function parsePost(url, options = {}) {
    const platform = detectPlatform(url);
    switch (platform) {
        case 'telegram':
            return (0, telegram_1.parseTelegram)(url, options.botToken);
        case 'twitter':
            return (0, twitter_1.parseTwitter)(url);
        default:
            return (0, generic_1.parseGeneric)(url);
    }
}
/**
 * Parse a URL and return a result object (with error handling).
 *
 * @param url - URL to parse
 * @param options - Parse options
 * @returns Result with ok status, post data, or error
 */
async function parsePostSafe(url, options = {}) {
    try {
        const post = await parsePost(url, options);
        return { ok: true, post };
    }
    catch (error) {
        return {
            ok: false,
            error: error.message || 'Failed to parse post'
        };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Check if URL is from a supported platform.
 */
function isSupportedUrl(url) {
    return (0, telegram_1.isTelegramUrl)(url) || (0, twitter_1.isTwitterUrl)(url) || isValidHttpUrl(url);
}
/**
 * Check if URL is a valid HTTP(S) URL.
 */
function isValidHttpUrl(url) {
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    }
    catch (_a) {
        return false;
    }
}
/**
 * Validate URL and return platform.
 */
function validateUrl(url) {
    if (!url) {
        return { valid: false, error: 'URL is required' };
    }
    if (!isValidHttpUrl(url)) {
        return { valid: false, error: 'Invalid URL format' };
    }
    const platform = detectPlatform(url);
    return { valid: true, platform };
}
//# sourceMappingURL=parser.js.map