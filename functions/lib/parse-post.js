"use strict";
/**
 * UNIVERSAL POST PARSER
 *
 * Parses posts from multiple platforms:
 * - Telegram (t.me) - with Bot API for video downloads
 * - Twitter/X (twitter.com, x.com)
 * - Generic URLs (Open Graph metadata)
 *
 * Features:
 * - Downloads media (images, videos)
 * - Converts images to webp
 * - Uploads to Firebase Storage
 * - Extracts location hints from text
 * - Returns structured data for map editor
 *
 * FIX v1.1: videoExternal now only set when file is CONFIRMED >20MB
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.telegramWebhook = exports.parseTelegramPost = exports.parsePost = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const crypto = __importStar(require("crypto"));
const sharp_1 = __importDefault(require("sharp"));
// Telegram Bot API token (set via Firebase secrets)
const telegramBotToken = (0, params_1.defineSecret)('TELEGRAM_BOT_TOKEN');
// Channel where we forward messages to extract file_ids
const TELEGRAM_CACHE_CHANNEL_ID = -1003231561473;
// Lazy init
let storage = null;
function getStorage() {
    if (!storage) {
        if (!admin.apps.length)
            admin.initializeApp();
        storage = admin.storage();
    }
    return storage;
}
// ============================================================
// PLATFORM DETECTION
// ============================================================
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
/**
 * Get file download URL from Telegram Bot API
 *
 * NOTE: Bot API has a 20MB limit for getFile
 * Larger files will fail with "file is too big" error
 *
 * Returns { url, tooLarge } to distinguish between size errors and other failures
 */
async function getTelegramFileUrl(fileId, botToken) {
    var _a;
    try {
        // Step 1: Get file path
        const getFileUrl = `https://api.telegram.org/bot${botToken}/getFile?file_id=${fileId}`;
        const response = await fetch(getFileUrl);
        const data = await response.json();
        if (!data.ok) {
            // Log specific error
            const errorCode = data.error_code;
            const description = data.description || 'Unknown error';
            if (description.includes('file is too big')) {
                firebase_functions_1.logger.warn(`[TelegramBot] File too large for Bot API (>20MB): ${description}`);
                return { url: null, tooLarge: true }; // ← Explicitly flag as too large
            }
            else if (errorCode === 400) {
                firebase_functions_1.logger.warn(`[TelegramBot] Bad request getting file: ${description}`);
            }
            else {
                firebase_functions_1.logger.warn(`[TelegramBot] getFile failed (${errorCode}): ${description}`);
            }
            return { url: null, tooLarge: false }; // ← Other error, not size-related
        }
        if (!((_a = data.result) === null || _a === void 0 ? void 0 : _a.file_path)) {
            firebase_functions_1.logger.warn(`[TelegramBot] No file_path in response: ${JSON.stringify(data)}`);
            return { url: null, tooLarge: false };
        }
        // Step 2: Construct download URL
        const downloadUrl = `https://api.telegram.org/file/bot${botToken}/${data.result.file_path}`;
        firebase_functions_1.logger.info(`[TelegramBot] Got file URL (${(data.result.file_size / 1024 / 1024).toFixed(2)}MB): ${downloadUrl.substring(0, 80)}...`);
        return { url: downloadUrl, tooLarge: false };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[TelegramBot] Error getting file: ${error.message}`);
        return { url: null, tooLarge: false };
    }
}
/**
 * Normalize Telegram URL to canonical form for consistent cache keys
 * - Strip /s/ (preview mode)
 * - Force https
 * - Lowercase username
 * Returns { channel, postId } or null if invalid
 */
function normalizeTelegramUrl(url) {
    // Handle various formats:
    // https://t.me/war_noir/12345
    // https://t.me/s/war_noir/12345
    // http://t.me/war_noir/12345
    // t.me/war_noir/12345
    const match = url.match(/(?:https?:\/\/)?t\.me\/(?:s\/)?([^\/]+)\/(\d+)/i);
    if (!match)
        return null;
    return {
        channel: match[1].toLowerCase(),
        postId: match[2]
    };
}
/**
 * Generate consistent cache key from channel and postId
 */
function getTelegramCacheKey(channel, postId) {
    return `${channel.toLowerCase()}_${postId}`;
}
/**
 * Check if we have a cached file_id for this post (from forwarded messages)
 */
async function getCachedTelegramMedia(channel, postId) {
    try {
        const cacheKey = getTelegramCacheKey(channel, postId);
        const rtdb = admin.database();
        const snapshot = await rtdb.ref(`telegram_media_cache/${cacheKey}`).once('value');
        if (snapshot.exists()) {
            const data = snapshot.val();
            firebase_functions_1.logger.info(`[TelegramBot] Found cached media for ${channel}/${postId} (cached: ${new Date(data === null || data === void 0 ? void 0 : data.cachedAt).toISOString()})`);
            return {
                videoFileId: data === null || data === void 0 ? void 0 : data.videoFileId,
                photoFileId: data === null || data === void 0 ? void 0 : data.photoFileId,
                cachedAt: data === null || data === void 0 ? void 0 : data.cachedAt,
                fileSize: data === null || data === void 0 ? void 0 : data.fileSize
            };
        }
        return null;
    }
    catch (error) {
        firebase_functions_1.logger.warn(`[TelegramBot] Cache lookup failed: ${error.message}`);
        return null;
    }
}
/**
 * Download video using Telegram Bot API (if we have file_id from cache)
 */
async function downloadTelegramVideo(channel, postId, botToken) {
    // Check cache for file_id
    const cached = await getCachedTelegramMedia(channel, postId);
    if (!(cached === null || cached === void 0 ? void 0 : cached.videoFileId)) {
        firebase_functions_1.logger.info(`[TelegramBot] No cached video for ${channel}/${postId}`);
        return null;
    }
    // Get download URL
    const videoResult = await getTelegramFileUrl(cached.videoFileId, botToken);
    if (!videoResult.url)
        return null;
    let thumbnailUrl;
    if (cached.photoFileId) {
        const thumbResult = await getTelegramFileUrl(cached.photoFileId, botToken);
        thumbnailUrl = thumbResult.url || undefined;
    }
    return { videoUrl: videoResult.url, thumbnailUrl };
}
/**
 * Auto-forward a message from a public channel to our cache channel
 * This extracts the file_id without manual intervention
 */
async function autoForwardAndExtract(channel, postId, botToken) {
    var _a, _b;
    try {
        firebase_functions_1.logger.info(`[TelegramBot] Auto-forwarding @${channel}/${postId} to cache channel`);
        // Forward the message to our cache channel
        const forwardUrl = `https://api.telegram.org/bot${botToken}/forwardMessage`;
        const forwardResponse = await fetch(forwardUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                chat_id: TELEGRAM_CACHE_CHANNEL_ID,
                from_chat_id: `@${channel}`,
                message_id: parseInt(postId)
            })
        });
        const forwardData = await forwardResponse.json();
        if (!forwardData.ok) {
            const errorCode = forwardData.error_code;
            const description = forwardData.description || 'Unknown error';
            if (description.includes('CHAT_FORWARDS_RESTRICTED')) {
                firebase_functions_1.logger.warn(`[TelegramBot] Channel @${channel} has forwarding restricted. Cannot extract media via Bot API.`);
            }
            else if (description.includes('chat not found')) {
                firebase_functions_1.logger.warn(`[TelegramBot] Channel @${channel} not found or bot doesn't have access.`);
            }
            else if (description.includes('message not found')) {
                firebase_functions_1.logger.warn(`[TelegramBot] Post ${postId} not found in @${channel}.`);
            }
            else {
                firebase_functions_1.logger.warn(`[TelegramBot] Forward failed (${errorCode}): ${description}`);
            }
            return null;
        }
        const message = forwardData.result;
        firebase_functions_1.logger.info(`[TelegramBot] Forward successful, message_id: ${message.message_id}`);
        // Extract file IDs from the forwarded message
        let videoFileId;
        let photoFileId;
        let mediaType = 'image';
        let fileSize = 0; // Track file size for cache
        if (message.video) {
            videoFileId = message.video.file_id;
            mediaType = 'video';
            fileSize = message.video.file_size || 0;
            const fileSizeMB = (fileSize / 1024 / 1024).toFixed(2);
            firebase_functions_1.logger.info(`[TelegramBot] Found video: ${videoFileId}, size: ${fileSizeMB}MB`);
            // Get thumbnail from video (always, regardless of size)
            if (message.video.thumb) {
                photoFileId = message.video.thumb.file_id;
            }
            // ⚠️ BOT API LIMIT: getFile only works for files < 20MB
            if (fileSize > 20 * 1024 * 1024) {
                firebase_functions_1.logger.warn(`[TelegramBot] VIDEO TOO LARGE (${fileSizeMB}MB > 20MB limit). Using external embed.`);
                // Get thumbnail URL (small, always works)
                let thumbnailUrl;
                if (photoFileId) {
                    const thumbResult = await getTelegramFileUrl(photoFileId, botToken);
                    thumbnailUrl = thumbResult.url || undefined;
                }
                // Return external embed URL - frontend will lazy-load from Telegram
                return {
                    videoUrl: `https://t.me/${channel}/${postId}`,
                    thumbnailUrl,
                    mediaType: 'video',
                    videoExternal: true // 🎬 Flag for frontend to use embed
                };
            }
        }
        else if (message.animation) {
            videoFileId = message.animation.file_id;
            mediaType = 'video';
            fileSize = message.animation.file_size || 0;
            const fileSizeMB = (fileSize / 1024 / 1024).toFixed(2);
            firebase_functions_1.logger.info(`[TelegramBot] Found animation/GIF: ${videoFileId}, size: ${fileSizeMB}MB`);
            if (fileSize > 20 * 1024 * 1024) {
                firebase_functions_1.logger.warn(`[TelegramBot] ANIMATION TOO LARGE (${fileSizeMB}MB). Will try fallback.`);
                videoFileId = undefined;
            }
        }
        else if ((_b = (_a = message.document) === null || _a === void 0 ? void 0 : _a.mime_type) === null || _b === void 0 ? void 0 : _b.startsWith('video/')) {
            videoFileId = message.document.file_id;
            mediaType = 'video';
            fileSize = message.document.file_size || 0;
            const fileSizeMB = (fileSize / 1024 / 1024).toFixed(2);
            firebase_functions_1.logger.info(`[TelegramBot] Found video document: ${videoFileId}, size: ${fileSizeMB}MB`);
            if (fileSize > 20 * 1024 * 1024) {
                firebase_functions_1.logger.warn(`[TelegramBot] VIDEO DOCUMENT TOO LARGE (${fileSizeMB}MB). Will try fallback.`);
                videoFileId = undefined;
            }
        }
        // Get photo if present
        if (message.photo && message.photo.length > 0) {
            // Get highest resolution photo
            photoFileId = message.photo[message.photo.length - 1].file_id;
            firebase_functions_1.logger.info(`[TelegramBot] Found photo: ${photoFileId}`);
        }
        if (!videoFileId && !photoFileId) {
            firebase_functions_1.logger.info(`[TelegramBot] No media found in forwarded message`);
            return null;
        }
        // Cache for future use (use normalized key)
        const cacheKey = getTelegramCacheKey(channel, postId);
        try {
            const rtdb = admin.database();
            await rtdb.ref(`telegram_media_cache/${cacheKey}`).set({
                postUrl: `https://t.me/${channel}/${postId}`,
                channel,
                postId,
                videoFileId: videoFileId || null,
                photoFileId: photoFileId || null,
                fileSize: fileSize || null, // 📏 Include file size for later checks
                cachedAt: Date.now(),
                forwardedMessageId: message.message_id,
            });
        }
        catch (dbError) {
            firebase_functions_1.logger.warn(`[TelegramBot] Failed to cache in RTDB: ${dbError.message}`);
        }
        // Get download URLs
        let videoUrl;
        let thumbnailUrl;
        if (videoFileId) {
            const videoResult = await getTelegramFileUrl(videoFileId, botToken);
            videoUrl = videoResult.url || undefined;
            firebase_functions_1.logger.info(`[TelegramBot] Video download URL: ${videoUrl}`);
        }
        if (photoFileId) {
            const thumbResult = await getTelegramFileUrl(photoFileId, botToken);
            thumbnailUrl = thumbResult.url || undefined;
        }
        // Optionally delete the forwarded message to keep channel clean
        try {
            await fetch(`https://api.telegram.org/bot${botToken}/deleteMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: TELEGRAM_CACHE_CHANNEL_ID,
                    message_id: message.message_id
                })
            });
        }
        catch (e) {
            // Ignore delete errors
        }
        return { videoUrl, thumbnailUrl, mediaType };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[TelegramBot] Auto-forward failed: ${error.message}`);
        return null;
    }
}
// ============================================================
// TELEGRAM PARSER
// ============================================================
async function parseTelegram(url, botToken) {
    var _a;
    // Normalize and extract channel and post ID
    const normalized = normalizeTelegramUrl(url);
    if (!normalized) {
        throw new Error('Invalid Telegram URL format');
    }
    const { channel, postId } = normalized; // channel is already lowercase
    // Try Bot API - first check cache, then auto-forward to extract
    let botVideoUrl;
    let botThumbnailUrl;
    let botMediaType;
    let botVideoExternal = false; // 🎬 External video flag
    if (botToken) {
        // First check cache (uses normalized key)
        const cached = await getCachedTelegramMedia(channel, postId);
        if (cached === null || cached === void 0 ? void 0 : cached.videoFileId) {
            // Check if video is too large for Bot API (>20MB)
            const fileSize = cached.fileSize || 0;
            const fileSizeMB = fileSize / 1024 / 1024;
            if (fileSize > 20 * 1024 * 1024) {
                // Video too large - use external embed
                firebase_functions_1.logger.info(`[ParsePost] Cached video too large (${fileSizeMB.toFixed(1)}MB) - using external embed`);
                botVideoUrl = `https://t.me/${channel}/${postId}`;
                botVideoExternal = true;
                botMediaType = 'video';
                // Still try to get thumbnail
                if (cached.photoFileId) {
                    const thumbResult = await getTelegramFileUrl(cached.photoFileId, botToken);
                    botThumbnailUrl = thumbResult.url || undefined;
                }
            }
            else {
                // Try to download directly
                const videoResult = await getTelegramFileUrl(cached.videoFileId, botToken);
                botVideoUrl = videoResult.url || undefined;
                // ✅ FIX: Only mark external if we KNOW it's too large
                if (!botVideoUrl && videoResult.tooLarge) {
                    firebase_functions_1.logger.info(`[ParsePost] Video confirmed too large by API - using external embed`);
                    botVideoUrl = `https://t.me/${channel}/${postId}`;
                    botVideoExternal = true;
                }
                // If download failed for other reasons (network, permissions, etc), 
                // don't mark as external - the video might still be playable inline
                // Just leave botVideoUrl as undefined and let HTML parsing try
                if (cached.photoFileId) {
                    const thumbResult = await getTelegramFileUrl(cached.photoFileId, botToken);
                    botThumbnailUrl = thumbResult.url || undefined;
                }
                botMediaType = 'video';
                firebase_functions_1.logger.info(`[ParsePost] Got video from cache: ${botVideoUrl || 'failed'}, external: ${botVideoExternal}`);
            }
        }
        else {
            // Not cached - auto-forward to extract
            firebase_functions_1.logger.info(`[ParsePost] No cache, trying auto-forward for @${channel}/${postId}`);
            const extracted = await autoForwardAndExtract(channel, postId, botToken);
            if (extracted) {
                botVideoUrl = extracted.videoUrl;
                botThumbnailUrl = extracted.thumbnailUrl;
                botMediaType = extracted.mediaType;
                botVideoExternal = extracted.videoExternal || false; // 🎬 Capture flag
                firebase_functions_1.logger.info(`[ParsePost] Auto-extracted: video=${!!botVideoUrl}, thumb=${!!botThumbnailUrl}, type=${botMediaType}, external=${botVideoExternal}`);
            }
        }
    }
    const embedUrl = `https://t.me/${channel}/${postId}?embed=1&mode=tme`;
    firebase_functions_1.logger.info(`[ParsePost] Fetching Telegram embed: ${embedUrl}`);
    const response = await fetch(embedUrl, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
    });
    if (!response.ok) {
        throw new Error(`Failed to fetch Telegram post: ${response.status}`);
    }
    const html = await response.text();
    // Extract text content
    const textMatch = html.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    let text = '';
    if (textMatch) {
        text = textMatch[1]
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<[^>]+>/g, '')
            .replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .trim();
    }
    // Extract author name
    const authorMatch = html.match(/<a class="tgme_widget_message_owner_name"[^>]*>([^<]+)<\/a>/i);
    const author = authorMatch ? authorMatch[1].trim() : channel;
    // Extract timestamp
    const timeMatch = html.match(/<time[^>]*datetime="([^"]+)"/i);
    const publishedAt = timeMatch ? timeMatch[1] : undefined;
    // Extract media - distinguish between images and videos
    const mediaUrls = [];
    let videoUrl;
    let mediaType = 'image';
    // Check for video FIRST (videos also have poster images, we want the actual video)
    // Video src is typically in a <video> tag or data attribute
    const videoSrcMatch = html.match(/<video[^>]*src="([^"]+)"/i);
    if (videoSrcMatch && videoSrcMatch[1]) {
        videoUrl = videoSrcMatch[1];
        mediaType = 'video';
        firebase_functions_1.logger.info(`[ParsePost] Found video src: ${videoUrl}`);
    }
    // Also check for video in source tag
    if (!videoUrl) {
        const sourceMatch = html.match(/<source[^>]*src="([^"]+)"[^>]*type="video/i);
        if (sourceMatch && sourceMatch[1]) {
            videoUrl = sourceMatch[1];
            mediaType = 'video';
            firebase_functions_1.logger.info(`[ParsePost] Found video in source tag: ${videoUrl}`);
        }
    }
    // Check for video URL in JavaScript/data attributes (Telegram often embeds video URLs this way)
    if (!videoUrl) {
        const dataVideoMatch = html.match(/data-video="([^"]+)"/i);
        if (dataVideoMatch && dataVideoMatch[1]) {
            videoUrl = dataVideoMatch[1];
            mediaType = 'video';
        }
    }
    // Extract video poster for thumbnail (even if we have video URL)
    let videoPoster;
    const posterMatch = html.match(/<video[^>]*poster="([^"]+)"/i);
    if (posterMatch && posterMatch[1]) {
        videoPoster = posterMatch[1];
        if (!videoUrl) {
            // No video URL found, this might be a video that requires JS to play
            // We can still use the poster as thumbnail
            mediaUrls.push(videoPoster);
            mediaType = 'video'; // Mark as video even if we only have poster
        }
    }
    // If we detected a video but couldn't get the URL, try ?single endpoint
    // This often exposes the direct video URL that the embed hides
    if (mediaType === 'video' && !videoUrl) {
        try {
            const singleUrl = `https://t.me/${channel}/${postId}?single`;
            firebase_functions_1.logger.info(`[ParsePost] Trying ?single endpoint for video: ${singleUrl}`);
            const singleResponse = await fetch(singleUrl, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                }
            });
            if (singleResponse.ok) {
                const singleHtml = await singleResponse.text();
                // Look for video URL in various patterns
                // Pattern 1: Direct video src
                const singleVideoMatch = singleHtml.match(/<video[^>]*src="([^"]+)"/i);
                if (singleVideoMatch && singleVideoMatch[1]) {
                    videoUrl = singleVideoMatch[1];
                    firebase_functions_1.logger.info(`[ParsePost] Found video in ?single: ${videoUrl}`);
                }
                // Pattern 2: Source tag
                if (!videoUrl) {
                    const singleSourceMatch = singleHtml.match(/<source[^>]*src="([^"]+)"/i);
                    if (singleSourceMatch && singleSourceMatch[1]) {
                        videoUrl = singleSourceMatch[1];
                        firebase_functions_1.logger.info(`[ParsePost] Found video source in ?single: ${videoUrl}`);
                    }
                }
                // Pattern 3: tgme_widget_message_video with background URL (sometimes the video URL is here)
                if (!videoUrl) {
                    const bgVideoMatch = singleHtml.match(/class="tgme_widget_message_video[^"]*"[^>]*style="[^"]*background-image:\s*url\('([^']+)'\)/i);
                    if (bgVideoMatch && bgVideoMatch[1] && bgVideoMatch[1].includes('.mp4')) {
                        videoUrl = bgVideoMatch[1];
                        firebase_functions_1.logger.info(`[ParsePost] Found video in background-image: ${videoUrl}`);
                    }
                }
                // Pattern 4: data-src or data-video attributes
                if (!videoUrl) {
                    const dataSrcMatch = singleHtml.match(/data-(?:src|video)="([^"]+\.mp4[^"]*)"/i);
                    if (dataSrcMatch && dataSrcMatch[1]) {
                        videoUrl = dataSrcMatch[1];
                        firebase_functions_1.logger.info(`[ParsePost] Found video in data attribute: ${videoUrl}`);
                    }
                }
                // Pattern 5: Any .mp4 URL in the page
                if (!videoUrl) {
                    const mp4Match = singleHtml.match(/(https?:\/\/[^"'\s]+\.mp4[^"'\s]*)/i);
                    if (mp4Match && mp4Match[1]) {
                        videoUrl = mp4Match[1];
                        firebase_functions_1.logger.info(`[ParsePost] Found .mp4 URL in page: ${videoUrl}`);
                    }
                }
            }
        }
        catch (singleError) {
            firebase_functions_1.logger.warn(`[ParsePost] ?single fetch failed: ${singleError.message}`);
        }
    }
    // Images (background-image style)
    const imageMatches = html.matchAll(/background-image:url\('([^"']+)'\)/gi);
    for (const m of imageMatches) {
        if (m[1] && !m[1].includes('userpic')) {
            mediaUrls.push(m[1]);
        }
    }
    // Direct image tags (native photos)
    const imgMatches = html.matchAll(/<img[^>]*src="([^"]+)"[^>]*class="[^"]*tgme_widget_message_photo[^"]*"/gi);
    for (const m of imgMatches) {
        if (m[1])
            mediaUrls.push(m[1]);
    }
    // 🔗 Link preview images (Twitter cards, article previews, etc)
    const linkPreviewMatch = html.match(/class="tgme_widget_message_link_preview[^"]*"[^>]*>[\s\S]*?background-image:url\('([^']+)'\)/i);
    if (linkPreviewMatch && linkPreviewMatch[1]) {
        mediaUrls.push(linkPreviewMatch[1]);
        firebase_functions_1.logger.info(`[ParsePost] Found link preview image: ${linkPreviewMatch[1].substring(0, 60)}...`);
    }
    // Also try img tag inside link preview
    const linkPreviewImgMatch = html.match(/class="tgme_widget_message_link_preview[^"]*"[\s\S]*?<img[^>]*src="([^"]+)"/i);
    if (linkPreviewImgMatch && linkPreviewImgMatch[1] && !mediaUrls.includes(linkPreviewImgMatch[1])) {
        mediaUrls.push(linkPreviewImgMatch[1]);
        firebase_functions_1.logger.info(`[ParsePost] Found link preview img tag: ${linkPreviewImgMatch[1].substring(0, 60)}...`);
    }
    // Generate title from first line of text
    const title = ((_a = text.split('\n')[0]) === null || _a === void 0 ? void 0 : _a.substring(0, 100)) || `Post from @${channel}`;
    // Try to extract location from text
    const location = extractLocationHints(text);
    // Determine thumbnail: prefer Bot API, then video poster, then first image
    const thumbnailUrl = botThumbnailUrl || videoPoster || mediaUrls[0];
    // Prefer Bot API video URL if available
    const finalVideoUrl = botVideoUrl || videoUrl;
    // If we got media from Bot API, use its type; otherwise use what we detected from HTML
    if (botMediaType) {
        mediaType = botMediaType;
    }
    else if (botVideoUrl) {
        mediaType = 'video';
    }
    // 🔒 Detect if video exists but we couldn't access it
    // This happens when: we see video in HTML but have no URL and it's not external
    const detectedVideoInHtml = videoPoster || html.includes('tgme_widget_message_video');
    const requiresForward = detectedVideoInHtml && !finalVideoUrl && !botVideoExternal;
    if (requiresForward) {
        firebase_functions_1.logger.info(`[ParsePost] Video detected but inaccessible for @${channel}/${postId} - requires manual forward`);
    }
    return {
        platform: 'telegram',
        url: `https://t.me/${channel}/${postId}`,
        channel,
        author,
        title,
        text,
        description: text.substring(0, 500),
        publishedAt,
        thumbnailUrl,
        videoUrl: finalVideoUrl, // Actual video URL if this is a video post
        videoExternal: botVideoExternal, // 🎬 True if video >20MB, must embed from TG
        requiresForward, // 🔒 True if video exists but needs manual forward
        mediaType: detectedVideoInHtml ? 'video' : mediaType, // Mark as video if detected
        mediaUrls,
        location
    };
}
// ============================================================
// TWITTER/X PARSER
// ============================================================
async function parseTwitter(url) {
    // Normalize URL
    const normalized = url.replace('x.com', 'twitter.com');
    // Extract username and tweet ID
    const match = normalized.match(/twitter\.com\/([^\/]+)\/status\/(\d+)/i);
    if (!match) {
        throw new Error('Invalid Twitter URL format');
    }
    const [, username, tweetId] = match;
    // Use publish.twitter.com oEmbed API (no auth required)
    const oembedUrl = `https://publish.twitter.com/oembed?url=${encodeURIComponent(normalized)}&omit_script=true`;
    firebase_functions_1.logger.info(`[ParsePost] Fetching Twitter oEmbed: ${oembedUrl}`);
    const response = await fetch(oembedUrl, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
    });
    if (!response.ok) {
        throw new Error(`Failed to fetch Twitter post: ${response.status}`);
    }
    const data = await response.json();
    // Extract text from HTML
    const htmlContent = data.html || '';
    const textMatch = htmlContent.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
    let text = '';
    if (textMatch) {
        text = textMatch[1]
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<a[^>]*>([^<]*)<\/a>/gi, '$1')
            .replace(/<[^>]+>/g, '')
            .replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&')
            .trim();
    }
    // Try to get media via nitter or other means
    // Twitter oEmbed doesn't include media URLs directly
    // For now, we'll attempt to scrape from nitter
    let thumbnailUrl;
    let mediaUrls = [];
    try {
        const nitterUrl = `https://nitter.net/${username}/status/${tweetId}`;
        const nitterResponse = await fetch(nitterUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            }
        });
        if (nitterResponse.ok) {
            const nitterHtml = await nitterResponse.text();
            // Extract images
            const imgMatches = nitterHtml.matchAll(/<img[^>]*src="([^"]*\/media\/[^"]+)"/gi);
            for (const m of imgMatches) {
                if (m[1]) {
                    // Nitter uses relative URLs, prepend domain
                    const mediaUrl = m[1].startsWith('http') ? m[1] : `https://nitter.net${m[1]}`;
                    mediaUrls.push(mediaUrl);
                }
            }
            thumbnailUrl = mediaUrls[0];
        }
    }
    catch (e) {
        firebase_functions_1.logger.warn('[ParsePost] Nitter fallback failed, continuing without media');
    }
    const title = text.substring(0, 100) || `Tweet from @${username}`;
    const location = extractLocationHints(text);
    return {
        platform: 'twitter',
        url: `https://twitter.com/${username}/status/${tweetId}`,
        channel: username,
        author: data.author_name || username,
        title,
        text,
        description: text.substring(0, 500),
        thumbnailUrl,
        mediaUrls,
        location
    };
}
// ============================================================
// GENERIC URL PARSER (Open Graph)
// ============================================================
async function parseGeneric(url) {
    firebase_functions_1.logger.info(`[ParsePost] Fetching generic URL: ${url}`);
    const response = await fetch(url, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
    });
    if (!response.ok) {
        throw new Error(`Failed to fetch URL: ${response.status}`);
    }
    const html = await response.text();
    // Extract Open Graph metadata
    const ogTitle = extractMeta(html, 'og:title') || extractMeta(html, 'title') || extractHtmlTitle(html);
    const ogDescription = extractMeta(html, 'og:description') || extractMeta(html, 'description');
    const ogImage = extractMeta(html, 'og:image');
    const ogSiteName = extractMeta(html, 'og:site_name');
    const ogUrl = extractMeta(html, 'og:url') || url;
    // Try to extract article text
    let articleText = '';
    const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
    if (articleMatch) {
        articleText = articleMatch[1]
            .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
            .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .substring(0, 1000);
    }
    const location = extractLocationHints(ogDescription || articleText);
    return {
        platform: 'generic',
        url: ogUrl,
        author: ogSiteName,
        title: ogTitle || 'Untitled',
        text: articleText || ogDescription,
        description: ogDescription,
        thumbnailUrl: ogImage,
        mediaUrls: ogImage ? [ogImage] : [],
        location
    };
}
function extractMeta(html, property) {
    // Try og: prefix
    const ogMatch = html.match(new RegExp(`<meta[^>]*property=["']og:${property}["'][^>]*content=["']([^"']+)["']`, 'i'));
    if (ogMatch)
        return ogMatch[1];
    // Try name attribute
    const nameMatch = html.match(new RegExp(`<meta[^>]*name=["']${property}["'][^>]*content=["']([^"']+)["']`, 'i'));
    if (nameMatch)
        return nameMatch[1];
    // Try reverse order (content before property)
    const reverseMatch = html.match(new RegExp(`<meta[^>]*content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:)?${property}["']`, 'i'));
    if (reverseMatch)
        return reverseMatch[1];
    return undefined;
}
function extractHtmlTitle(html) {
    const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    return match ? match[1].trim() : undefined;
}
// ============================================================
// LOCATION EXTRACTION
// ============================================================
// Common Ukraine/Russia locations for geolocation hints
const LOCATION_DATABASE = {
    'kyiv': { lat: 50.4501, lng: 30.5234 },
    'kiev': { lat: 50.4501, lng: 30.5234 },
    'kharkiv': { lat: 49.9935, lng: 36.2304 },
    'odesa': { lat: 46.4825, lng: 30.7233 },
    'odessa': { lat: 46.4825, lng: 30.7233 },
    'lviv': { lat: 49.8397, lng: 24.0297 },
    'dnipro': { lat: 48.4647, lng: 35.0462 },
    'zaporizhzhia': { lat: 47.8388, lng: 35.1396 },
    'mariupol': { lat: 47.0958, lng: 37.5433 },
    'kherson': { lat: 46.6354, lng: 32.6169 },
    'mykolaiv': { lat: 46.9750, lng: 31.9946 },
    'donetsk': { lat: 48.0159, lng: 37.8029 },
    'luhansk': { lat: 48.5740, lng: 39.3078 },
    'crimea': { lat: 45.3453, lng: 34.4997 },
    'sevastopol': { lat: 44.6054, lng: 33.5220 },
    'bakhmut': { lat: 48.5953, lng: 38.0008 },
    'avdiivka': { lat: 48.1394, lng: 37.7481 },
    'kursk': { lat: 51.7304, lng: 36.1926 },
    'belgorod': { lat: 50.5997, lng: 36.5986 },
    'moscow': { lat: 55.7558, lng: 37.6173 },
    'pokrovsk': { lat: 48.2833, lng: 37.1833 },
    'toretsk': { lat: 48.3939, lng: 37.8450 },
    'chasiv yar': { lat: 48.6017, lng: 37.8467 },
    'sumy': { lat: 50.9077, lng: 34.7981 },
    'poltava': { lat: 49.5883, lng: 34.5514 },
    'chernihiv': { lat: 51.4982, lng: 31.2893 },
    'gaza': { lat: 31.5017, lng: 34.4668 },
    'tel aviv': { lat: 32.0853, lng: 34.7818 },
    'jerusalem': { lat: 31.7683, lng: 35.2137 },
    'beirut': { lat: 33.8938, lng: 35.5018 },
    'damascus': { lat: 33.5138, lng: 36.2765 },
    'tehran': { lat: 35.6892, lng: 51.3890 },
    'taipei': { lat: 25.0330, lng: 121.5654 },
    'beijing': { lat: 39.9042, lng: 116.4074 },
};
function extractLocationHints(text) {
    if (!text)
        return undefined;
    const lower = text.toLowerCase();
    for (const [name, coords] of Object.entries(LOCATION_DATABASE)) {
        // Word boundary check
        const regex = new RegExp(`\\b${name}\\b`, 'i');
        if (regex.test(lower)) {
            return Object.assign({ name: name.charAt(0).toUpperCase() + name.slice(1) }, coords);
        }
    }
    return undefined;
}
// ============================================================
// MEDIA PROCESSING
// ============================================================
async function downloadAndConvertMedia(mediaUrl, postId) {
    try {
        firebase_functions_1.logger.info(`[ParsePost] Downloading media: ${mediaUrl}`);
        const response = await fetch(mediaUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            }
        });
        if (!response.ok) {
            firebase_functions_1.logger.warn(`[ParsePost] Failed to download media: ${response.status}`);
            return null;
        }
        const contentType = response.headers.get('content-type') || '';
        const contentLength = response.headers.get('content-length');
        const buffer = Buffer.from(await response.arrayBuffer());
        firebase_functions_1.logger.info(`[ParsePost] Downloaded ${buffer.length} bytes, content-type: ${contentType}`);
        // Generate unique filename
        const hash = crypto.createHash('md5').update(mediaUrl).digest('hex').substring(0, 8);
        const timestamp = Date.now();
        let filename;
        let uploadContentType;
        let uploadBuffer;
        // Detect video from content-type OR URL pattern
        const isVideo = contentType.includes('video') ||
            /\.(mp4|webm|mov|avi|mkv)(\?|$)/i.test(mediaUrl);
        if (isVideo) {
            // Keep videos as MP4
            const ext = mediaUrl.includes('.webm') ? 'webm' : 'mp4';
            filename = `media/posts/${postId}/${timestamp}-${hash}.${ext}`;
            uploadContentType = ext === 'webm' ? 'video/webm' : 'video/mp4';
            uploadBuffer = buffer;
            firebase_functions_1.logger.info(`[ParsePost] Processing as video: ${buffer.length} bytes -> ${filename}`);
        }
        else {
            // Convert images to webp for better compression
            try {
                uploadBuffer = await (0, sharp_1.default)(buffer)
                    .webp({ quality: 85 })
                    .toBuffer();
                filename = `media/posts/${postId}/${timestamp}-${hash}.webp`;
                uploadContentType = 'image/webp';
                firebase_functions_1.logger.info(`[ParsePost] Converted image to webp (${buffer.length} → ${uploadBuffer.length} bytes)`);
            }
            catch (sharpError) {
                // Fallback to original if sharp fails (e.g., animated GIF)
                firebase_functions_1.logger.warn(`[ParsePost] Sharp conversion failed, using original: ${sharpError.message}`);
                const ext = contentType.includes('png') ? 'png' :
                    contentType.includes('gif') ? 'gif' : 'jpg';
                filename = `media/posts/${postId}/${timestamp}-${hash}.${ext}`;
                uploadContentType = contentType || 'image/jpeg';
                uploadBuffer = buffer;
            }
        }
        // Upload to Firebase Storage
        const bucket = getStorage().bucket();
        const file = bucket.file(filename);
        await file.save(uploadBuffer, {
            metadata: {
                contentType: uploadContentType,
                cacheControl: 'public, max-age=31536000',
            }
        });
        // Make publicly accessible
        await file.makePublic();
        const publicUrl = `https://storage.googleapis.com/${bucket.name}/${filename}`;
        firebase_functions_1.logger.info(`[ParsePost] Uploaded media: ${publicUrl}`);
        return publicUrl;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ParsePost] Media processing failed: ${error.message}`);
        return null;
    }
}
// ============================================================
// MAIN HANDLER
// ============================================================
exports.parsePost = (0, https_1.onRequest)({
    memory: '1GiB', // Increased for video processing
    timeoutSeconds: 300, // 5 minutes for large videos
    cors: true,
    secrets: [telegramBotToken], // Access Telegram Bot token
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
        const downloadMedia = ((_c = req.body) === null || _c === void 0 ? void 0 : _c.downloadMedia) !== false;
        const botToken = telegramBotToken.value();
        firebase_functions_1.logger.info(`[ParsePost] Parsing URL: ${url}`);
        // Detect platform and parse
        const platform = detectPlatform(url);
        let post;
        switch (platform) {
            case 'telegram':
                post = await parseTelegram(url, botToken);
                break;
            case 'twitter':
                post = await parseTwitter(url);
                break;
            default:
                post = await parseGeneric(url);
        }
        const postId = crypto.createHash('md5').update(url).digest('hex').substring(0, 12);
        // Download and upload media if requested
        if (downloadMedia) {
            // Always download thumbnail (for preview)
            if (post.thumbnailUrl) {
                const uploadedThumb = await downloadAndConvertMedia(post.thumbnailUrl, postId);
                if (uploadedThumb) {
                    post.thumbnailUrl = uploadedThumb;
                }
            }
            // Download video separately if this is a video post
            // ⚠️ Skip for external videos - videoUrl is a t.me page, not an MP4
            if (post.videoUrl && post.mediaType === 'video' && !post.videoExternal) {
                firebase_functions_1.logger.info(`[ParsePost] Downloading video: ${post.videoUrl}`);
                const uploadedVideo = await downloadAndConvertMedia(post.videoUrl, postId);
                if (uploadedVideo) {
                    post.videoUrl = uploadedVideo;
                    firebase_functions_1.logger.info(`[ParsePost] Video uploaded: ${uploadedVideo}`);
                }
                else {
                    firebase_functions_1.logger.warn(`[ParsePost] Video download failed, keeping original URL`);
                }
            }
            else if (post.videoExternal) {
                firebase_functions_1.logger.info(`[ParsePost] External video - skipping download, will use Telegram embed`);
            }
        }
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
// Legacy endpoint name for backwards compatibility
exports.parseTelegramPost = exports.parsePost;
// ============================================================
// TELEGRAM WEBHOOK HANDLER
// Receives forwarded messages and caches file_ids for later use
// ============================================================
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
        // Check if this is a forwarded message from a channel
        const forwardFrom = message.forward_from_chat;
        const forwardMessageId = message.forward_from_message_id;
        // Log what we received for debugging
        firebase_functions_1.logger.info(`[TelegramWebhook] Received message, forward_from_chat: ${JSON.stringify(forwardFrom)}, forward_from_message_id: ${forwardMessageId}`);
        // Need either username or id to identify the channel
        if (!forwardFrom || !forwardMessageId) {
            // Not a forwarded channel message, send help text
            if (chatId) {
                const botToken = telegramBotToken.value();
                await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        chat_id: chatId,
                        text: '📹 Forward me a post from a public channel and I will save the video for the map editor!\n\nJust forward any Telegram post with a video.',
                    })
                });
            }
            res.status(200).json({ ok: true });
            return;
        }
        // Use username if available, otherwise use channel ID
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
        if (message.photo && message.photo.length > 0) {
            // Get highest resolution photo
            photoFileId = message.photo[message.photo.length - 1].file_id;
            firebase_functions_1.logger.info(`[TelegramWebhook] Found photo: ${photoFileId}`);
        }
        // Also check for video thumbnail
        if ((_e = message.video) === null || _e === void 0 ? void 0 : _e.thumb) {
            photoFileId = photoFileId || message.video.thumb.file_id;
        }
        if (!videoFileId && !photoFileId) {
            // No media found
            if (chatId) {
                const botToken = telegramBotToken.value();
                await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        chat_id: chatId,
                        text: '❌ No video or image found in that post. Try forwarding a post that has media attached.',
                    })
                });
            }
            res.status(200).json({ ok: true });
            return;
        }
        // Save to Realtime Database cache - keyed by normalized channel_postId
        const postUrl = `https://t.me/${channel}/${postId}`;
        const cacheKey = getTelegramCacheKey(channel, postId);
        try {
            const rtdb = admin.database();
            await rtdb.ref(`telegram_media_cache/${cacheKey}`).set(Object.assign(Object.assign({ postUrl,
                channel,
                postId, videoFileId: videoFileId || null, photoFileId: photoFileId || null }, videoMeta), { cachedAt: Date.now(), forwardedBy: ((_f = message.from) === null || _f === void 0 ? void 0 : _f.id) || null }));
            firebase_functions_1.logger.info(`[TelegramWebhook] Cached media for @${channel}/${postId} (key: ${cacheKey})`);
        }
        catch (dbError) {
            firebase_functions_1.logger.error(`[TelegramWebhook] Failed to cache: ${dbError.message}`);
        }
        // Send confirmation
        if (chatId) {
            const botToken = telegramBotToken.value();
            const mediaInfo = videoFileId ? '🎬 Video' : '🖼️ Image';
            await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: chatId,
                    text: `✅ ${mediaInfo} saved from @${channel}!\n\nYou can now import this post in the map editor:\nhttps://t.me/${channel}/${postId}`,
                })
            });
        }
        res.status(200).json({ ok: true, cached: { channel, postId, videoFileId, photoFileId } });
    }
    catch (error) {
        firebase_functions_1.logger.error(`[TelegramWebhook] Error: ${error.message}`);
        res.status(200).json({ ok: true }); // Always return 200 to Telegram
    }
});
//# sourceMappingURL=parse-post.js.map