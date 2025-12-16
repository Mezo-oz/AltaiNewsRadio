"use strict";
/**
 * Map Editor Helper Module
 *
 * Automates marker creation from Telegram posts:
 * 1. Parse t.me URL
 * 2. Fetch post text + media
 * 3. Generate title via GPT-4o-mini
 * 4. Convert video frame to WebP thumbnail
 * 5. Upload to Firebase Storage
 * 6. Return ready-to-use marker data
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
exports.uploadMarkerMedia = exports.parseTelegramPostsBatch = exports.parseTelegramPost = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const OPENAI_API_KEY = (0, params_1.defineSecret)('OPENAI_API_KEY');
// Initialize admin if needed
if (!admin.apps.length) {
    admin.initializeApp();
}
// CORS helper
function setCorsHeaders(req, res) {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}
// ============================================================================
// TELEGRAM PARSING
// ============================================================================
/**
 * Parse a t.me URL into channel and message ID
 */
function parseTelegramUrl(url) {
    // Formats:
    // https://t.me/channel/12345
    // t.me/channel/12345
    // https://t.me/s/channel/12345 (preview version)
    const patterns = [
        /(?:https?:\/\/)?t\.me\/s?\/?([\w_]+)\/(\d+)/i,
        /(?:https?:\/\/)?telegram\.me\/s?\/?([\w_]+)\/(\d+)/i
    ];
    for (const pattern of patterns) {
        const match = url.match(pattern);
        if (match) {
            return { channel: match[1], messageId: match[2] };
        }
    }
    return null;
}
/**
 * Fetch a single Telegram post via web scraping
 */
async function fetchTelegramPost(channel, messageId) {
    const axios = require('axios');
    // Fetch the embed version which is easier to parse
    const embedUrl = `https://t.me/${channel}/${messageId}?embed=1&mode=tme`;
    try {
        const response = await axios.get(embedUrl, {
            timeout: 15000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            }
        });
        const html = response.data;
        // Extract text
        const textMatch = html.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
        let text = '';
        if (textMatch) {
            text = textMatch[1]
                .replace(/<br\s*\/?>/gi, '\n')
                .replace(/<[^>]*>/g, '')
                .replace(/&nbsp;/g, ' ')
                .replace(/&amp;/g, '&')
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>')
                .replace(/&quot;/g, '"')
                .trim();
        }
        // Extract date
        const dateMatch = html.match(/datetime="([^"]+)"/i);
        const date = dateMatch ? dateMatch[1] : new Date().toISOString();
        // Extract video
        let mediaUrl;
        let mediaType;
        // Check for video
        const videoMatch = html.match(/data-src="([^"]+\.mp4[^"]*)"/i) ||
            html.match(/src="([^"]+\.mp4[^"]*)"/i) ||
            html.match(/"video":\s*"([^"]+)"/i);
        if (videoMatch) {
            mediaUrl = videoMatch[1];
            if (!mediaUrl.startsWith('http')) {
                mediaUrl = 'https://t.me' + mediaUrl;
            }
            mediaType = 'video';
        }
        // Check for image if no video
        if (!mediaUrl) {
            const imageMatch = html.match(/tgme_widget_message_photo_wrap[^>]*style="[^"]*url\('([^']+)'\)/i) ||
                html.match(/<img[^>]+class="[^"]*tgme_widget_message_photo[^"]*"[^>]+src="([^"]+)"/i) ||
                html.match(/background-image:\s*url\('([^']+)'\)/i);
            if (imageMatch) {
                mediaUrl = imageMatch[1];
                if (!mediaUrl.startsWith('http')) {
                    mediaUrl = 'https://t.me' + mediaUrl;
                }
                mediaType = 'image';
            }
        }
        // Extract views
        const viewsMatch = html.match(/<span class="tgme_widget_message_views">([^<]+)<\/span>/i);
        let views;
        if (viewsMatch) {
            const viewStr = viewsMatch[1].trim();
            if (viewStr.includes('K'))
                views = parseFloat(viewStr) * 1000;
            else if (viewStr.includes('M'))
                views = parseFloat(viewStr) * 1000000;
            else
                views = parseInt(viewStr);
        }
        return { text, date, mediaUrl, mediaType, views };
    }
    catch (error) {
        firebase_functions_1.logger.error(`Failed to fetch Telegram post ${channel}/${messageId}:`, error.message);
        throw new Error(`Failed to fetch Telegram post: ${error.message}`);
    }
}
/**
 * Generate a concise title from post text using GPT-4o-mini
 */
async function generateTitle(text, channel) {
    const OpenAI = require('openai');
    const openai = new OpenAI();
    const prompt = `Generate a brief, factual title (max 10 words) for this Telegram post from channel "${channel}". 
The title should describe the key event or claim. Be specific about locations and actions.
Do not include hashtags or emojis.

Post text:
${text.slice(0, 1000)}

Return ONLY the title, nothing else.`;
    try {
        const completion = await openai.chat.completions.create({
            model: 'gpt-4o-mini',
            messages: [
                { role: 'system', content: 'You create brief, factual news titles. Output only the title.' },
                { role: 'user', content: prompt }
            ],
            temperature: 0.3,
            max_tokens: 50
        });
        return completion.choices[0].message.content.trim().replace(/^["']|["']$/g, '');
    }
    catch (error) {
        firebase_functions_1.logger.error('Title generation error:', error.message);
        // Fallback: use first sentence or 60 chars
        const firstSentence = text.split(/[.!?\n]/)[0];
        return firstSentence.slice(0, 60) + (firstSentence.length > 60 ? '...' : '');
    }
}
/**
 * Download media and convert to WebP
 * - Images: static WebP via sharp
 * - Videos: animated WebP via ffmpeg (matching your batch script settings)
 */
async function createThumbnail(mediaUrl, mediaType, channel, messageId) {
    const axios = require('axios');
    const sharp = require('sharp');
    const fs = require('fs');
    const path = require('path');
    const os = require('os');
    try {
        const tempDir = os.tmpdir();
        const timestamp = Date.now();
        if (mediaType === 'video') {
            // Download video to temp file
            const videoPath = path.join(tempDir, `tg_${timestamp}.mp4`);
            const webpPath = path.join(tempDir, `tg_${timestamp}.webp`);
            firebase_functions_1.logger.info(`Downloading video from ${mediaUrl}`);
            const response = await axios.get(mediaUrl, {
                responseType: 'arraybuffer',
                timeout: 60000, // 60s for video download
                headers: { 'User-Agent': 'Mozilla/5.0' },
                maxContentLength: 50 * 1024 * 1024 // 50MB max
            });
            fs.writeFileSync(videoPath, Buffer.from(response.data));
            firebase_functions_1.logger.info(`Video saved to ${videoPath}, size: ${response.data.byteLength}`);
            // Convert to animated WebP using ffmpeg
            // Settings match user's batch script: fps=8, width=240, quality=60
            const ffmpeg = require('fluent-ffmpeg');
            const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;
            ffmpeg.setFfmpegPath(ffmpegPath);
            await new Promise((resolve, reject) => {
                ffmpeg(videoPath)
                    .videoFilters('fps=8,scale=240:-1:flags=lanczos')
                    .noAudio()
                    .duration(10) // Max 10 seconds
                    .outputOptions([
                    '-c:v', 'libwebp_anim',
                    '-lossless', '0',
                    '-q:v', '60',
                    '-compression_level', '4',
                    '-loop', '0'
                ])
                    .output(webpPath)
                    .on('start', (cmd) => {
                    firebase_functions_1.logger.info('FFmpeg command:', cmd);
                })
                    .on('end', () => {
                    firebase_functions_1.logger.info('FFmpeg conversion complete');
                    resolve();
                })
                    .on('error', (err) => {
                    firebase_functions_1.logger.error('FFmpeg error:', err.message);
                    reject(err);
                })
                    .run();
            });
            // Verify the webp file was created and has content
            if (!fs.existsSync(webpPath)) {
                firebase_functions_1.logger.error('WebP file was not created');
                return null;
            }
            const stats = fs.statSync(webpPath);
            if (stats.size < 1000) {
                firebase_functions_1.logger.error(`WebP file too small: ${stats.size} bytes`);
                return null;
            }
            firebase_functions_1.logger.info(`WebP created successfully: ${stats.size} bytes`);
            // Read the converted WebP
            const webpBuffer = fs.readFileSync(webpPath);
            // Cleanup temp files
            try {
                fs.unlinkSync(videoPath);
                fs.unlinkSync(webpPath);
            }
            catch (e) { }
            // Upload to Firebase Storage
            const bucket = admin.storage().bucket();
            const filename = `map-markers/${channel}_${messageId}_${timestamp}.webp`;
            const file = bucket.file(filename);
            await file.save(webpBuffer, {
                metadata: {
                    contentType: 'image/webp',
                    cacheControl: 'public, max-age=31536000',
                    metadata: {
                        source: 'telegram',
                        channel,
                        messageId,
                        originalType: 'video',
                        animated: 'true'
                    }
                }
            });
            await file.makePublic();
            // Small delay to ensure CDN propagation
            await new Promise(resolve => setTimeout(resolve, 500));
            const publicUrl = `https://storage.googleapis.com/${bucket.name}/${filename}`;
            // Verify the URL is accessible
            try {
                const checkResponse = await axios.head(publicUrl, { timeout: 5000 });
                firebase_functions_1.logger.info(`URL verified accessible: ${checkResponse.status}`);
            }
            catch (e) {
                firebase_functions_1.logger.warn('URL check failed, but continuing anyway');
            }
            firebase_functions_1.logger.info(`Created animated WebP: ${publicUrl}`);
            return publicUrl;
        }
        else {
            // Image: use sharp for static WebP
            const response = await axios.get(mediaUrl, {
                responseType: 'arraybuffer',
                timeout: 15000,
                headers: { 'User-Agent': 'Mozilla/5.0' }
            });
            const imageBuffer = Buffer.from(response.data);
            const webpBuffer = await sharp(imageBuffer)
                .resize(800, 600, { fit: 'inside', withoutEnlargement: true })
                .webp({ quality: 80 })
                .toBuffer();
            // Upload to Firebase Storage
            const bucket = admin.storage().bucket();
            const filename = `map-markers/${channel}_${messageId}_${timestamp}.webp`;
            const file = bucket.file(filename);
            await file.save(webpBuffer, {
                metadata: {
                    contentType: 'image/webp',
                    metadata: {
                        source: 'telegram',
                        channel,
                        messageId,
                        originalType: 'image'
                    }
                }
            });
            await file.makePublic();
            const publicUrl = `https://storage.googleapis.com/${bucket.name}/${filename}`;
            firebase_functions_1.logger.info(`Created thumbnail: ${publicUrl}`);
            return publicUrl;
        }
    }
    catch (error) {
        firebase_functions_1.logger.error('Thumbnail creation error:', error.message);
        return null;
    }
}
/**
 * Try to extract location from text using GPT-4o-mini
 */
async function extractLocation(text) {
    const OpenAI = require('openai');
    const openai = new OpenAI();
    const prompt = `Extract the specific geographic location mentioned in this text, if any.

Text:
${text.slice(0, 800)}

If a specific city, town, village, or landmark is mentioned, return JSON with approximate coordinates:
{"lat": 50.45, "lng": 30.52, "name": "Kyiv"}

If no specific location is mentioned, return: null

Return ONLY the JSON or null.`;
    try {
        const completion = await openai.chat.completions.create({
            model: 'gpt-4o-mini',
            messages: [
                { role: 'system', content: 'You extract locations and return only JSON or null.' },
                { role: 'user', content: prompt }
            ],
            temperature: 0.1,
            max_tokens: 100
        });
        const content = completion.choices[0].message.content.trim();
        if (content === 'null' || content === '')
            return null;
        const parsed = JSON.parse(content);
        if (parsed && typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
            return parsed;
        }
        return null;
    }
    catch (error) {
        firebase_functions_1.logger.error('Location extraction error:', error.message);
        return null;
    }
}
// ============================================================================
// MAIN ENDPOINT
// ============================================================================
/**
 * Parse a Telegram post and return marker-ready data
 *
 * POST: { url: "https://t.me/channel/12345" }
 * or GET: ?url=https://t.me/channel/12345
 *
 * Options:
 * - generateThumbnail: boolean (default true)
 * - extractLocation: boolean (default true)
 */
exports.parseTelegramPost = (0, https_1.onRequest)({
    cors: true,
    timeoutSeconds: 60,
    memory: '512MiB',
    secrets: [OPENAI_API_KEY]
}, async (req, res) => {
    var _a, _b, _c, _d;
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const url = req.method === 'POST' ? req.body.url : req.query.url;
        const generateThumbnail = ((_a = req.body) === null || _a === void 0 ? void 0 : _a.generateThumbnail) !== false && ((_b = req.query) === null || _b === void 0 ? void 0 : _b.generateThumbnail) !== 'false';
        const shouldExtractLocation = ((_c = req.body) === null || _c === void 0 ? void 0 : _c.extractLocation) !== false && ((_d = req.query) === null || _d === void 0 ? void 0 : _d.extractLocation) !== 'false';
        if (!url) {
            res.status(400).json({ ok: false, error: 'Required: url (Telegram post URL)' });
            return;
        }
        // Parse URL
        const parsed = parseTelegramUrl(url);
        if (!parsed) {
            res.status(400).json({
                ok: false,
                error: 'Invalid Telegram URL. Expected format: t.me/channel/12345'
            });
            return;
        }
        const { channel, messageId } = parsed;
        firebase_functions_1.logger.info(`Parsing Telegram post: ${channel}/${messageId}`);
        // Fetch post
        const post = await fetchTelegramPost(channel, messageId);
        if (!post.text && !post.mediaUrl) {
            res.status(404).json({ ok: false, error: 'Post not found or empty' });
            return;
        }
        // Generate title
        const title = await generateTitle(post.text || 'Media post', channel);
        // Create thumbnail if media exists
        let thumbnailUrl = null;
        if (generateThumbnail && post.mediaUrl && post.mediaType) {
            thumbnailUrl = await createThumbnail(post.mediaUrl, post.mediaType, channel, messageId);
        }
        // Extract location
        let location = null;
        if (shouldExtractLocation && post.text) {
            location = await extractLocation(post.text);
        }
        const result = {
            channel,
            messageId,
            url: `https://t.me/${channel}/${messageId}`,
            text: post.text,
            date: post.date,
            title,
            description: post.text.slice(0, 500),
            mediaType: post.mediaType || 'none',
            mediaUrl: post.mediaUrl,
            thumbnailUrl: thumbnailUrl || undefined,
            location: location || undefined
        };
        res.json({ ok: true, post: result });
    }
    catch (error) {
        firebase_functions_1.logger.error('parseTelegramPost error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Batch parse multiple Telegram posts
 * POST: { urls: ["t.me/channel/1", "t.me/channel/2", ...] }
 */
exports.parseTelegramPostsBatch = (0, https_1.onRequest)({
    cors: true,
    timeoutSeconds: 300,
    memory: '1GiB',
    secrets: [OPENAI_API_KEY]
}, async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    if (req.method !== 'POST') {
        res.status(405).json({ ok: false, error: 'POST required' });
        return;
    }
    try {
        const { urls, generateThumbnail = true, extractLocation = false } = req.body;
        if (!urls || !Array.isArray(urls)) {
            res.status(400).json({ ok: false, error: 'Required: urls[]' });
            return;
        }
        const results = [];
        const errors = [];
        // Process sequentially to avoid rate limits
        for (const url of urls.slice(0, 20)) { // Max 20 at a time
            try {
                const parsed = parseTelegramUrl(url);
                if (!parsed) {
                    errors.push({ url, error: 'Invalid URL format' });
                    continue;
                }
                const { channel, messageId } = parsed;
                const post = await fetchTelegramPost(channel, messageId);
                if (!post.text && !post.mediaUrl) {
                    errors.push({ url, error: 'Post not found or empty' });
                    continue;
                }
                const title = await generateTitle(post.text || 'Media post', channel);
                let thumbnailUrl = null;
                if (generateThumbnail && post.mediaUrl && post.mediaType) {
                    thumbnailUrl = await createThumbnail(post.mediaUrl, post.mediaType, channel, messageId);
                }
                let location = null;
                if (extractLocation && post.text) {
                    location = await extractLocation(post.text);
                }
                results.push({
                    channel,
                    messageId,
                    url: `https://t.me/${channel}/${messageId}`,
                    text: post.text,
                    date: post.date,
                    title,
                    description: post.text.slice(0, 500),
                    mediaType: post.mediaType || 'none',
                    mediaUrl: post.mediaUrl,
                    thumbnailUrl: thumbnailUrl || undefined,
                    location: location || undefined
                });
                // Small delay between requests
                await new Promise(r => setTimeout(r, 500));
            }
            catch (error) {
                errors.push({ url, error: error.message });
            }
        }
        res.json({
            ok: true,
            posts: results,
            errors,
            processed: results.length,
            failed: errors.length
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('parseTelegramPostsBatch error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Upload media directly to Firebase Storage (for manual uploads)
 * POST: multipart/form-data with 'file' field
 */
exports.uploadMarkerMedia = (0, https_1.onRequest)({
    cors: true,
    timeoutSeconds: 60,
    memory: '512MiB'
}, async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    if (req.method !== 'POST') {
        res.status(405).json({ ok: false, error: 'POST required' });
        return;
    }
    try {
        const busboy = require('busboy');
        const bb = busboy({ headers: req.headers });
        let fileBuffer = null;
        let filename = '';
        let mimeType = '';
        bb.on('file', (name, file, info) => {
            filename = info.filename;
            mimeType = info.mimeType;
            const chunks = [];
            file.on('data', (chunk) => chunks.push(chunk));
            file.on('end', () => {
                fileBuffer = Buffer.concat(chunks);
            });
        });
        bb.on('finish', async () => {
            if (!fileBuffer) {
                res.status(400).json({ ok: false, error: 'No file uploaded' });
                return;
            }
            try {
                const sharp = require('sharp');
                const bucket = admin.storage().bucket();
                const timestamp = Date.now();
                // Convert to WebP if image
                let finalBuffer = fileBuffer;
                let finalMime = mimeType;
                let finalFilename = `map-markers/${timestamp}_${filename}`;
                if (mimeType.startsWith('image/') && !mimeType.includes('webp')) {
                    finalBuffer = await sharp(fileBuffer)
                        .resize(1200, 900, { fit: 'inside', withoutEnlargement: true })
                        .webp({ quality: 85 })
                        .toBuffer();
                    finalMime = 'image/webp';
                    finalFilename = `map-markers/${timestamp}_${filename.replace(/\.[^.]+$/, '.webp')}`;
                }
                const file = bucket.file(finalFilename);
                await file.save(finalBuffer, {
                    metadata: { contentType: finalMime }
                });
                await file.makePublic();
                const publicUrl = `https://storage.googleapis.com/${bucket.name}/${finalFilename}`;
                res.json({
                    ok: true,
                    url: publicUrl,
                    filename: finalFilename,
                    size: finalBuffer.length,
                    mimeType: finalMime
                });
            }
            catch (error) {
                firebase_functions_1.logger.error('File processing error:', error);
                res.status(500).json({ ok: false, error: error.message });
            }
        });
        bb.end(req.rawBody);
    }
    catch (error) {
        firebase_functions_1.logger.error('uploadMarkerMedia error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
//# sourceMappingURL=map-editor.js.map