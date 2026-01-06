"use strict";
/**
 * TELEGRAM WEBHOOK - CLOUD FUNCTION ENTRY POINT
 *
 * Receives forwarded messages from Telegram bot and caches file_ids.
 * This enables media extraction for posts that can't be auto-forwarded.
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ V1 NOTE: Media caching works but is not used by parseTelegram
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * In V1, parseTelegram skips all media extraction for CORS stability.
 * This webhook still caches file_ids for future use when media is re-enabled.
 *
 * @module functions/telegram-webhook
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
exports.telegramWebhook = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const post_parser_1 = require("./modules/post-parser");
// Initialize Firebase Admin if needed
if (!admin.apps.length) {
    admin.initializeApp();
}
// Telegram Bot API token
const telegramBotToken = (0, params_1.defineSecret)('TELEGRAM_BOT_TOKEN');
// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════════
async function sendTelegramMessage(botToken, chatId, text) {
    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text })
    });
}
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN HANDLER
// ═══════════════════════════════════════════════════════════════════════════════
exports.telegramWebhook = (0, https_1.onRequest)({
    memory: '256MiB',
    timeoutSeconds: 30,
    secrets: [telegramBotToken],
}, async (req, res) => {
    var _a, _b, _c, _d, _e, _f;
    try {
        const update = req.body;
        if (!(update === null || update === void 0 ? void 0 : update.message)) {
            res.status(200).json({ ok: true });
            return;
        }
        const message = update.message;
        const chatId = (_a = message.chat) === null || _a === void 0 ? void 0 : _a.id;
        const botToken = telegramBotToken.value();
        // Check if this is a forwarded message from a channel
        const forwardFrom = message.forward_from_chat;
        const forwardMessageId = message.forward_from_message_id;
        firebase_functions_1.logger.info(`[TelegramWebhook] Received message`, {
            hasForwardFrom: !!forwardFrom,
            forwardMessageId
        });
        // Not a forwarded channel message - send help
        if (!forwardFrom || !forwardMessageId) {
            if (chatId) {
                await sendTelegramMessage(botToken, chatId, '📹 Forward me a post from a public channel and I will save the video for the map editor!\n\n' +
                    'Just forward any Telegram post with a video.');
            }
            res.status(200).json({ ok: true });
            return;
        }
        // Extract channel identifier
        const channel = (forwardFrom.username || ((_b = forwardFrom.id) === null || _b === void 0 ? void 0 : _b.toString()) || '').toLowerCase();
        const postId = forwardMessageId.toString();
        if (!channel) {
            firebase_functions_1.logger.warn(`[TelegramWebhook] Could not determine channel identifier`);
            res.status(200).json({ ok: true });
            return;
        }
        firebase_functions_1.logger.info(`[TelegramWebhook] Received forward from @${channel}/${postId}`);
        // Extract file IDs and metadata
        let videoFileId;
        let photoFileId;
        let videoMeta = {};
        if (message.video) {
            videoFileId = message.video.file_id;
            videoMeta = {
                fileSize: message.video.file_size,
                duration: message.video.duration,
                mimeType: message.video.mime_type || 'video/mp4'
            };
            firebase_functions_1.logger.info(`[TelegramWebhook] Found video: ${videoFileId}, size: ${(videoMeta.fileSize || 0) / 1024 / 1024}MB`);
        }
        else if (message.animation) {
            videoFileId = message.animation.file_id;
            videoMeta = {
                fileSize: message.animation.file_size,
                duration: message.animation.duration,
                mimeType: 'video/mp4'
            };
            firebase_functions_1.logger.info(`[TelegramWebhook] Found animation/GIF: ${videoFileId}`);
        }
        else if ((_d = (_c = message.document) === null || _c === void 0 ? void 0 : _c.mime_type) === null || _d === void 0 ? void 0 : _d.startsWith('video/')) {
            videoFileId = message.document.file_id;
            videoMeta = {
                fileSize: message.document.file_size,
                mimeType: message.document.mime_type
            };
            firebase_functions_1.logger.info(`[TelegramWebhook] Found video document: ${videoFileId}`);
        }
        // Extract photo
        if (message.photo && message.photo.length > 0) {
            photoFileId = message.photo[message.photo.length - 1].file_id;
            firebase_functions_1.logger.info(`[TelegramWebhook] Found photo: ${photoFileId}`);
        }
        // Video thumbnail fallback
        if ((_e = message.video) === null || _e === void 0 ? void 0 : _e.thumb) {
            photoFileId = photoFileId || message.video.thumb.file_id;
        }
        // No media found
        if (!videoFileId && !photoFileId) {
            if (chatId) {
                await sendTelegramMessage(botToken, chatId, '❌ No video or image found in that post. Try forwarding a post that has media attached.');
            }
            res.status(200).json({ ok: true });
            return;
        }
        // Save to Realtime Database cache
        const cacheKey = (0, post_parser_1.getTelegramCacheKey)(channel, postId);
        try {
            const rtdb = admin.database();
            await rtdb.ref(`telegram_media_cache/${cacheKey}`).set(Object.assign(Object.assign({ postUrl: `https://t.me/${channel}/${postId}`, channel,
                postId, videoFileId: videoFileId || null, photoFileId: photoFileId || null }, videoMeta), { cachedAt: Date.now(), forwardedBy: ((_f = message.from) === null || _f === void 0 ? void 0 : _f.id) || null }));
            firebase_functions_1.logger.info(`[TelegramWebhook] Cached media for @${channel}/${postId}`);
        }
        catch (dbError) {
            firebase_functions_1.logger.error(`[TelegramWebhook] Failed to cache: ${dbError.message}`);
        }
        // Send confirmation
        if (chatId) {
            const mediaInfo = videoFileId ? '🎬 Video' : '🖼️ Image';
            await sendTelegramMessage(botToken, chatId, `✅ ${mediaInfo} saved from @${channel}!\n\n` +
                `You can now import this post in the map editor:\n` +
                `https://t.me/${channel}/${postId}`);
        }
        res.status(200).json({
            ok: true,
            cached: { channel, postId, videoFileId, photoFileId }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error(`[TelegramWebhook] Error: ${error.message}`);
        res.status(200).json({ ok: true }); // Always return 200 to Telegram
    }
});
//# sourceMappingURL=telegram-webhook.js.map