"use strict";
/**
 * PARSE POST - CLOUD FUNCTION ENTRY POINT
 *
 * Thin wrapper that exposes the post-parser module as a Firebase Function.
 * All business logic is in src/modules/post-parser.
 *
 * @module functions/parse-post
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseTelegramPost = exports.parsePost = exports.parsePostHandler = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const post_parser_1 = require("./modules/post-parser");
// Telegram Bot API token (set via Firebase secrets)
const telegramBotToken = (0, params_1.defineSecret)('TELEGRAM_BOT_TOKEN');
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN HANDLER
// ═══════════════════════════════════════════════════════════════════════════════
exports.parsePostHandler = (0, https_1.onRequest)({
    memory: '512MiB',
    timeoutSeconds: 60,
    cors: true,
    secrets: [telegramBotToken],
}, async (req, res) => {
    var _a, _b, _c;
    // CORS headers
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const url = ((_a = req.body) === null || _a === void 0 ? void 0 : _a.url) || ((_b = req.query) === null || _b === void 0 ? void 0 : _b.url);
        if (!url || typeof url !== 'string') {
            res.status(400).json({ ok: false, error: 'Missing URL parameter' });
            return;
        }
        const botToken = telegramBotToken.value();
        const platform = (0, post_parser_1.detectPlatform)(url);
        firebase_functions_1.logger.info(`[ParsePost] Parsing ${platform} URL: ${url}`);
        // Parse the post
        const post = await (0, post_parser_1.parsePost)(url, { botToken });
        firebase_functions_1.logger.info(`[ParsePost] Success: ${(_c = post.title) === null || _c === void 0 ? void 0 : _c.substring(0, 50)}...`);
        res.json({ ok: true, post });
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ParsePost] Error: ${error.message}`);
        res.status(500).json({
            ok: false,
            error: error.message || 'Failed to parse post'
        });
    }
});
exports.parsePost = exports.parsePostHandler;
exports.parseTelegramPost = exports.parsePostHandler;
//# sourceMappingURL=parse-post.js.map