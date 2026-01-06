"use strict";
/**
 * Telegram Parse Proxy
 *
 * This proxy eliminates browser CSP issues by routing Telegram
 * parsing requests through Firebase Functions (same-origin).
 *
 * Flow:
 *   Browser → Firebase Function → Cloud Run Parser → Response
 *
 * Benefits:
 *   - No CSP violations
 *   - No cross-origin fragility
 *   - Browser never calls Cloud Run directly
 *   - Future hosting changes don't break anything
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 NOTE: Media is intentionally disabled upstream in Cloud Run parser.
 * This proxy passes through text-only responses. See parse-post.ts for details.
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * IMPORTANT: This module has NO hardening imports.
 * It is a thin proxy only.
 *
 * Location: functions/src/parse-telegram-proxy.ts
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseTelegramProxy = void 0;
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
// Cloud Run parser URL (internal, never exposed to browser)
// NOTE: The /parse path is required - root returns 404
const CLOUD_RUN_PARSER_URL = 'https://parsepost-etjmdexmpq-uc.a.run.app/parse';
// Valid Telegram URL pattern
const TELEGRAM_URL_PATTERN = /^https?:\/\/(t\.me|telegram\.me)\/[\w_]+\/\d+/;
// Simple per-instance rate limit (1 req/sec)
let lastRequestAt = 0;
/**
 * Normalize Telegram URL
 * - telegram.me → t.me
 * - Strip tracking params
 * - Ensure https
 */
function normalizeTelegramUrl(url) {
    let normalized = url.trim();
    // Ensure https
    normalized = normalized.replace(/^http:\/\//, 'https://');
    // Normalize domain
    normalized = normalized.replace('telegram.me', 't.me');
    // Strip query params (tracking, etc.)
    const urlObj = new URL(normalized);
    return `${urlObj.origin}${urlObj.pathname}`;
}
/**
 * Proxy requests to the Cloud Run Telegram parser.
 *
 * POST /parseTelegramProxy
 * Body: { url: string }
 *
 * Returns: Parser response verbatim
 */
exports.parseTelegramProxy = (0, https_1.onRequest)({
    cors: true,
    memory: '256MiB',
    timeoutSeconds: 30,
    region: 'us-central1'
}, async (req, res) => {
    // Only allow POST
    if (req.method !== 'POST') {
        res.status(405).json({ ok: false, error: 'POST only' });
        return;
    }
    // Simple rate limit (1 req/sec per instance)
    const now = Date.now();
    if (now - lastRequestAt < 1000) {
        res.status(429).json({ ok: false, error: 'Too many requests' });
        return;
    }
    lastRequestAt = now;
    const { url } = req.body || {};
    // Validate URL presence
    if (!url) {
        res.status(400).json({ ok: false, error: 'Missing url parameter' });
        return;
    }
    // Validate URL format (must be Telegram)
    if (!TELEGRAM_URL_PATTERN.test(url)) {
        res.status(400).json({
            ok: false,
            error: 'Invalid Telegram URL. Expected format: t.me/channel/12345'
        });
        return;
    }
    // Normalize URL before forwarding
    const normalizedUrl = normalizeTelegramUrl(url);
    // Log normalized URL for debugging
    firebase_functions_1.logger.info('[parseTelegramProxy] Forwarding request', {
        normalizedUrl,
        upstream: CLOUD_RUN_PARSER_URL
    });
    try {
        // Forward to Cloud Run parser
        const upstream = await fetch(CLOUD_RUN_PARSER_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: normalizedUrl })
        });
        // Log upstream status for debugging
        firebase_functions_1.logger.info('[parseTelegramProxy] Upstream response', {
            status: upstream.status,
            ok: upstream.ok
        });
        // Check for upstream errors
        if (!upstream.ok) {
            const errorText = await upstream.text();
            firebase_functions_1.logger.warn('[parseTelegramProxy] Upstream error', {
                status: upstream.status,
                body: errorText.substring(0, 500) // Truncate for logging
            });
            res.status(upstream.status).json({
                ok: false,
                error: `Parser returned ${upstream.status}`
            });
            return;
        }
        // Return parser response verbatim
        const data = await upstream.json();
        // Log success (minimal - no post content)
        if (data.ok && data.post) {
            firebase_functions_1.logger.info('[parseTelegramProxy] Success', {
                channel: data.post.channel,
                hasTitle: !!data.post.title
            });
        }
        res.json(data);
    }
    catch (err) {
        firebase_functions_1.logger.error('[parseTelegramProxy] Error', {
            message: err === null || err === void 0 ? void 0 : err.message,
            code: err === null || err === void 0 ? void 0 : err.code
        });
        res.status(500).json({
            ok: false,
            error: (err === null || err === void 0 ? void 0 : err.message) || 'Parser proxy failed'
        });
    }
});
//# sourceMappingURL=parse-telegram-proxy.js.map