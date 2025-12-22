/**
 * TELEGRAM POST PARSER - Cloud Run Service
 * =========================================
 * 
 * Parses Telegram posts and extracts media metadata.
 * 
 * CRITICAL VIDEO LOGIC:
 * - Telegram videos >20MB cannot be downloaded via Bot API
 * - But they CAN be played in Telegram's native player
 * - So we return videoUrl = post URL with videoExternal = true
 * - Frontend opens Telegram when user clicks, video plays there
 * 
 * This ensures NO video is ever "lost" due to size limits.
 */

import express, { Request, Response } from 'express';

// ============================================================
// CONFIGURATION
// ============================================================

const PORT = process.env.PORT || 8080;
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';

// Service base URL for generating proxy URLs
// Set via env var in Cloud Run, defaults to localhost for dev
const SERVICE_BASE_URL = process.env.SERVICE_BASE_URL || `http://localhost:${PORT}`;

// Telegram Bot API base URL
const TG_API = `https://api.telegram.org/bot${BOT_TOKEN}`;
const TG_FILE_API = `https://api.telegram.org/file/bot${BOT_TOKEN}`;

// Bot API file download limit (20MB)
const BOT_API_FILE_LIMIT = 20 * 1024 * 1024;

// ============================================================
// TYPES
// ============================================================

interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
}

interface TelegramChat {
  id: number;
  type: string;
  title?: string;
  username?: string;
}

interface TelegramPhotoSize {
  file_id: string;
  file_unique_id: string;
  width: number;
  height: number;
  file_size?: number;
}

interface TelegramVideo {
  file_id: string;
  file_unique_id: string;
  width: number;
  height: number;
  duration: number;
  thumbnail?: TelegramPhotoSize;
  file_name?: string;
  mime_type?: string;
  file_size?: number;
}

interface TelegramDocument {
  file_id: string;
  file_unique_id: string;
  thumbnail?: TelegramPhotoSize;
  file_name?: string;
  mime_type?: string;
  file_size?: number;
}

interface TelegramAnimation {
  file_id: string;
  file_unique_id: string;
  width: number;
  height: number;
  duration: number;
  thumbnail?: TelegramPhotoSize;
  file_name?: string;
  mime_type?: string;
  file_size?: number;
}

interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: TelegramChat;
  date: number;
  text?: string;
  caption?: string;
  photo?: TelegramPhotoSize[];
  video?: TelegramVideo;
  document?: TelegramDocument;
  animation?: TelegramAnimation;
  video_note?: any;
  location?: {
    latitude: number;
    longitude: number;
  };
  venue?: {
    location: { latitude: number; longitude: number };
    title: string;
    address: string;
  };
}

interface ParsedPost {
  channel: string;
  messageId: number;
  title: string;
  text: string;
  url: string;
  thumbnailUrl: string | null;
  videoUrl: string | null;
  videoExternal: boolean;
  location: { lat: number; lng: number; name: string } | null;
}

interface ParseResponse {
  ok: boolean;
  post?: ParsedPost;
  error?: string;
}

// ============================================================
// TELEGRAM API HELPERS
// ============================================================

/**
 * File info returned by Bot API getFile
 */
interface TelegramFileInfo {
  file_id: string;
  file_unique_id: string;
  file_size?: number;
  file_path?: string;
}

/**
 * Call Telegram Bot API
 */
async function callTelegramApi<T>(method: string, params: Record<string, any> = {}): Promise<T> {
  const url = `${TG_API}/${method}`;
  
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  
  const data = await response.json();
  
  if (!data.ok) {
    throw new Error(data.description || `Telegram API error: ${method}`);
  }
  
  return data.result as T;
}

/**
 * Get file info from Telegram Bot API
 * Returns file_path and file_size for proxy decisions
 */
async function getFileInfo(fileId: string): Promise<TelegramFileInfo | null> {
  try {
    const file = await callTelegramApi<TelegramFileInfo>('getFile', { file_id: fileId });
    return file;
  } catch (err: any) {
    // File too large or unavailable - this is EXPECTED for >20MB videos
    console.log(`[getFileInfo] Cannot get file: ${err.message}`);
    return null;
  }
}

/**
 * Get file download URL from Telegram (for thumbnails)
 * Returns null if file is too large (>20MB) or unavailable
 */
async function getFileUrl(fileId: string): Promise<string | null> {
  const fileInfo = await getFileInfo(fileId);
  if (fileInfo?.file_path) {
    return `${TG_FILE_API}/${fileInfo.file_path}`;
  }
  return null;
}

/**
 * Forward a channel message to the bot to access it
 * (Bot API can't directly read channel messages without forwarding)
 */
async function getChannelMessage(channelUsername: string, messageId: number): Promise<TelegramMessage | null> {
  try {
    // Method 1: Try to copy/forward the message to get its content
    // This requires the bot to be an admin in the channel
    
    // First, get the chat info to verify it exists
    const chat = await callTelegramApi<TelegramChat>('getChat', {
      chat_id: `@${channelUsername}`,
    });
    
    console.log(`[getChannelMessage] Found chat: ${chat.title || chat.username}`);
    
    // Try to forward the message to ourselves (bot's saved messages)
    // This is a workaround since we can't directly getMessage from channels
    try {
      const forwarded = await callTelegramApi<TelegramMessage>('forwardMessage', {
        chat_id: BOT_TOKEN.split(':')[0], // Bot's own chat ID (from token)
        from_chat_id: `@${channelUsername}`,
        message_id: messageId,
      });
      
      return forwarded;
    } catch (forwardErr: any) {
      console.log(`[getChannelMessage] Forward failed: ${forwardErr.message}`);
      
      // Method 2: Try copyMessage (doesn't require forwarding rights)
      try {
        // copyMessage returns message_id, not full message - less useful
        // Fall back to scraping
        return null;
      } catch {
        return null;
      }
    }
  } catch (err: any) {
    console.log(`[getChannelMessage] Error: ${err.message}`);
    return null;
  }
}

// ============================================================
// HTML SCRAPING FALLBACK
// ============================================================

/**
 * Scrape Telegram post page directly (fallback when Bot API fails)
 * This works for public channels without bot access
 */
async function scrapePostPage(url: string): Promise<Partial<ParsedPost>> {
  console.log(`[scrapePostPage] Fetching: ${url}`);
  
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; TelegramBot/1.0)',
      'Accept': 'text/html',
    },
  });
  
  if (!response.ok) {
    throw new Error(`Failed to fetch post: ${response.status}`);
  }
  
  const html = await response.text();
  
  // Extract metadata from Open Graph tags and page content
  const result: Partial<ParsedPost> = {};
  
  // Title from og:title or page title
  const ogTitle = html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i);
  const pageTitle = html.match(/<title>([^<]+)<\/title>/i);
  result.title = ogTitle?.[1] || pageTitle?.[1] || '';
  
  // Description/text from og:description
  const ogDesc = html.match(/<meta\s+property="og:description"\s+content="([^"]+)"/i);
  result.text = ogDesc?.[1] || '';
  
  // Thumbnail from og:image
  const ogImage = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i);
  if (ogImage?.[1]) {
    result.thumbnailUrl = ogImage[1];
  }
  
  // ============================================================
  // VIDEO DETECTION (CRITICAL)
  // ============================================================
  // 
  // Telegram embeds video info in the page. We check multiple sources:
  // 1. og:video meta tag
  // 2. video element in page
  // 3. tgme_widget_message_video class
  // 4. data-video attribute
  //
  // If ANY video indicator is found, we return videoUrl = post URL
  // with videoExternal = true (plays via Telegram)
  // ============================================================
  
  const hasVideo = 
    // Check og:video tag
    /<meta\s+property="og:video"/i.test(html) ||
    // Check og:type = video
    /<meta\s+property="og:type"\s+content="video/i.test(html) ||
    // Check for video element
    /<video[\s>]/i.test(html) ||
    // Check for Telegram video widget class
    /tgme_widget_message_video/i.test(html) ||
    // Check for video player container
    /message_media_video/i.test(html) ||
    // Check for video icon/indicator
    /tgme_widget_message_video_player/i.test(html) ||
    // Check data attributes
    /data-video/i.test(html);
  
  // Also check for GIF/animation (treated as video)
  const hasAnimation =
    /tgme_widget_message_roundvideo/i.test(html) ||
    /message_media_gif/i.test(html);
  
  if (hasVideo || hasAnimation) {
    console.log(`[scrapePostPage] Video detected in HTML`);
    result.videoUrl = url; // Use post URL - will open in Telegram
    result.videoExternal = true;
    
    // Try to extract direct video URL if available
    const videoSrc = html.match(/video[^>]+src="([^"]+\.mp4[^"]*)"/i);
    if (videoSrc?.[1]) {
      // Found direct MP4 - might be playable inline
      const directUrl = videoSrc[1].startsWith('http') 
        ? videoSrc[1] 
        : `https://t.me${videoSrc[1]}`;
      console.log(`[scrapePostPage] Direct video URL: ${directUrl}`);
      // Keep external = true for safety; frontend can try direct URL
    }
  }
  
  return result;
}

// ============================================================
// MAIN PARSING LOGIC
// ============================================================

/**
 * Parse a Telegram post URL and extract all metadata
 * 
 * VIDEO HANDLING RULES:
 * 1. If message has video/animation/video_note/document(video):
 *    - Try to get direct download URL via Bot API
 *    - If file_size <= 20MB and URL obtained: videoExternal = false
 *    - If file_size > 20MB OR URL unavailable: videoExternal = true, videoUrl = post URL
 * 2. NEVER return null videoUrl when video exists - always fall back to post URL
 */
async function parsePost(url: string): Promise<ParseResponse> {
  // Parse URL to extract channel and message ID
  const match = url.match(/t\.me\/([^\/]+)\/(\d+)/);
  if (!match) {
    return { ok: false, error: 'Invalid Telegram URL format' };
  }
  
  const [, channelUsername, messageIdStr] = match;
  const messageId = parseInt(messageIdStr, 10);
  
  console.log(`[parsePost] Parsing: @${channelUsername}/${messageId}`);
  
  const postUrl = `https://t.me/${channelUsername}/${messageId}`;
  
  // Initialize result
  const result: ParsedPost = {
    channel: channelUsername,
    messageId,
    title: '',
    text: '',
    url: postUrl,
    thumbnailUrl: null,
    videoUrl: null,
    videoExternal: false,
    location: null,
  };
  
  // ============================================================
  // STRATEGY 1: Try Bot API (if token available)
  // ============================================================
  
  let message: TelegramMessage | null = null;
  
  if (BOT_TOKEN) {
    message = await getChannelMessage(channelUsername, messageId);
  }
  
  if (message) {
    console.log(`[parsePost] Got message via Bot API`);
    
    // Extract text
    result.text = message.text || message.caption || '';
    result.title = extractTitle(result.text);
    
    // Extract location
    if (message.location) {
      result.location = {
        lat: message.location.latitude,
        lng: message.location.longitude,
        name: 'Shared Location',
      };
    } else if (message.venue) {
      result.location = {
        lat: message.venue.location.latitude,
        lng: message.venue.location.longitude,
        name: message.venue.title || message.venue.address,
      };
    }
    
    // ============================================================
    // VIDEO HANDLING (Bot API path)
    // ============================================================
    
    const videoMedia = message.video || message.animation || message.video_note;
    const documentVideo = message.document?.mime_type?.startsWith('video/') ? message.document : null;
    
    const mediaWithVideo = videoMedia || documentVideo;
    
    if (mediaWithVideo) {
      const fileSize = mediaWithVideo.file_size || 0;
      const fileId = mediaWithVideo.file_id;
      
      console.log(`[parsePost] Video media found:`, {
        type: message.video ? 'video' : message.animation ? 'animation' : message.video_note ? 'video_note' : 'document',
        file_id: fileId,
        file_size: fileSize,
        file_size_mb: Math.round(fileSize / 1024 / 1024 * 10) / 10,
        mime_type: (mediaWithVideo as any).mime_type,
      });
      
      // CRITICAL: Check if file is downloadable via Bot API (≤20MB)
      if (fileSize > 0 && fileSize <= BOT_API_FILE_LIMIT) {
        // Small enough - verify we can access it via Bot API
        const fileInfo = await getFileInfo(fileId);
        
        if (fileInfo?.file_path) {
          // ============================================================
          // USE PROXY URL (not direct Telegram URL)
          // This avoids CSP issues and provides stable same-origin URL
          // ============================================================
          console.log(`[parsePost] Using PROXY for video (${Math.round(fileSize / 1024)}KB)`, {
            file_id: fileId,
            proxy_url: `${SERVICE_BASE_URL}/media/${fileId}`,
          });
          result.videoUrl = `${SERVICE_BASE_URL}/media/${fileId}`;
          result.videoExternal = false; // Can play inline via proxy!
        } else {
          // Couldn't get file info despite small size - fall back to external
          console.log(`[parsePost] File info unavailable, using EXTERNAL`, { file_id: fileId });
          result.videoUrl = postUrl;
          result.videoExternal = true;
        }
      } else {
        // File too large for Bot API (>20MB) - MUST use external
        console.log(`[parsePost] Video too large (${Math.round(fileSize / 1024 / 1024)}MB), using EXTERNAL`, {
          file_id: fileId,
          file_size: fileSize,
          limit: BOT_API_FILE_LIMIT,
        });
        result.videoUrl = postUrl;
        result.videoExternal = true;
      }
      
      // Get thumbnail
      const thumb = (mediaWithVideo as TelegramVideo).thumbnail;
      if (thumb) {
        const thumbUrl = await getFileUrl(thumb.file_id);
        if (thumbUrl) {
          result.thumbnailUrl = thumbUrl;
        }
      }
    }
    
    // ============================================================
    // PHOTO HANDLING (no video)
    // ============================================================
    
    if (!result.videoUrl && message.photo && message.photo.length > 0) {
      // Get largest photo
      const largestPhoto = message.photo.reduce((prev, curr) => 
        (curr.file_size || 0) > (prev.file_size || 0) ? curr : prev
      );
      
      const photoUrl = await getFileUrl(largestPhoto.file_id);
      if (photoUrl) {
        result.thumbnailUrl = photoUrl;
      }
    }
    
    return { ok: true, post: result };
  }
  
  // ============================================================
  // STRATEGY 2: Scrape public page (fallback)
  // ============================================================
  
  console.log(`[parsePost] Falling back to HTML scraping`);
  
  try {
    const scraped = await scrapePostPage(postUrl);
    
    // Merge scraped data
    result.title = scraped.title || result.title;
    result.text = scraped.text || result.text;
    result.thumbnailUrl = scraped.thumbnailUrl || result.thumbnailUrl;
    
    // CRITICAL: Preserve video info from scraping
    if (scraped.videoUrl) {
      result.videoUrl = scraped.videoUrl;
      result.videoExternal = scraped.videoExternal ?? true;
    }
    
    // Extract title if still empty
    if (!result.title && result.text) {
      result.title = extractTitle(result.text);
    }
    
    return { ok: true, post: result };
  } catch (err: any) {
    console.error(`[parsePost] Scraping failed: ${err.message}`);
    return { ok: false, error: err.message };
  }
}

/**
 * Extract a title from text (first line or first N chars)
 */
function extractTitle(text: string): string {
  if (!text) return '';
  
  // Take first line
  const firstLine = text.split('\n')[0].trim();
  
  // Limit to 100 chars
  if (firstLine.length > 100) {
    return firstLine.substring(0, 97) + '...';
  }
  
  return firstLine;
}

// ============================================================
// EXPRESS SERVER
// ============================================================

const app = express();
app.use(express.json());

// Health check
app.get('/', (_req: Request, res: Response) => {
  res.json({ 
    service: 'telegram-parser',
    status: 'ok',
    version: '2.1.0',
    features: [
      'video-external-support',
      'large-video-handling',
      'media-proxy',           // NEW: Proxies ≤20MB videos
    ],
    endpoints: {
      'POST /': 'Parse Telegram post URL',
      'GET /media/:fileId': 'Proxy video file (≤20MB)',
    },
  });
});

// Main parse endpoint
app.post('/', async (req: Request, res: Response) => {
  const { url } = req.body || {};
  
  if (!url) {
    res.status(400).json({ ok: false, error: 'Missing url parameter' });
    return;
  }
  
  // Validate Telegram URL
  if (!/t\.me\/[\w_]+\/\d+/i.test(url) && !/telegram\.me\/[\w_]+\/\d+/i.test(url)) {
    res.status(400).json({ ok: false, error: 'Invalid Telegram URL' });
    return;
  }
  
  try {
    const result = await parsePost(url);
    
    // Log result summary
    if (result.ok && result.post) {
      console.log(`[POST /] Success:`, {
        channel: result.post.channel,
        messageId: result.post.messageId,
        hasVideo: !!result.post.videoUrl,
        videoExternal: result.post.videoExternal,
        hasThumbnail: !!result.post.thumbnailUrl,
      });
    }
    
    res.json(result);
  } catch (err: any) {
    console.error(`[POST /] Error: ${err.message}`);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ============================================================
// MEDIA PROXY ENDPOINT
// ============================================================
// 
// Proxies Telegram video files to avoid CSP issues.
// Only works for files ≤20MB (Bot API limit).
//
// GET /media/:fileId
//
// Returns: video/mp4 stream with Accept-Ranges support
// ============================================================

app.get('/media/:fileId', async (req: Request, res: Response) => {
  const { fileId } = req.params;
  
  if (!fileId) {
    res.status(400).json({ ok: false, error: 'Missing fileId' });
    return;
  }
  
  if (!BOT_TOKEN) {
    res.status(503).json({ ok: false, error: 'Bot token not configured' });
    return;
  }
  
  console.log(`[GET /media] Proxying file: ${fileId.substring(0, 20)}...`);
  
  try {
    // Get file info from Telegram
    const fileInfo = await getFileInfo(fileId);
    
    if (!fileInfo || !fileInfo.file_path) {
      console.log(`[GET /media] File not found or too large: ${fileId.substring(0, 20)}...`);
      res.status(404).json({ ok: false, error: 'File not found or exceeds size limit' });
      return;
    }
    
    const fileSize = fileInfo.file_size || 0;
    
    // Reject files >20MB (shouldn't happen, but safety check)
    if (fileSize > BOT_API_FILE_LIMIT) {
      console.log(`[GET /media] File too large: ${Math.round(fileSize / 1024 / 1024)}MB`);
      res.status(413).json({ ok: false, error: 'File exceeds 20MB limit' });
      return;
    }
    
    // Construct Telegram file URL
    const telegramFileUrl = `${TG_FILE_API}/${fileInfo.file_path}`;
    
    console.log(`[GET /media] Fetching from Telegram:`, {
      file_id: fileId.substring(0, 20) + '...',
      file_size: fileSize,
      file_size_kb: Math.round(fileSize / 1024),
    });
    
    // Fetch file from Telegram
    const telegramResponse = await fetch(telegramFileUrl);
    
    if (!telegramResponse.ok) {
      console.error(`[GET /media] Telegram fetch failed: ${telegramResponse.status}`);
      res.status(502).json({ ok: false, error: 'Failed to fetch from Telegram' });
      return;
    }
    
    // Determine content type from file path
    const filePath = fileInfo.file_path.toLowerCase();
    let contentType = 'video/mp4'; // Default
    if (filePath.endsWith('.webm')) {
      contentType = 'video/webm';
    } else if (filePath.endsWith('.gif')) {
      contentType = 'image/gif';
    } else if (filePath.endsWith('.jpg') || filePath.endsWith('.jpeg')) {
      contentType = 'image/jpeg';
    } else if (filePath.endsWith('.png')) {
      contentType = 'image/png';
    }
    
    // Set response headers for video streaming
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', fileSize.toString());
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400'); // Cache for 24h
    res.setHeader('Access-Control-Allow-Origin', '*');
    
    // Handle range requests for video seeking
    const rangeHeader = req.headers.range;
    if (rangeHeader && fileSize > 0) {
      const parts = rangeHeader.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const chunkSize = end - start + 1;
      
      console.log(`[GET /media] Range request: ${start}-${end}/${fileSize}`);
      
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
      res.setHeader('Content-Length', chunkSize.toString());
    }
    
    // Stream the response body to client
    // Node.js 18+ supports Readable.fromWeb() for web streams
    const { Readable } = await import('stream');
    
    if (telegramResponse.body) {
      // Convert web ReadableStream to Node.js Readable stream
      const nodeReadable = Readable.fromWeb(telegramResponse.body as any);
      nodeReadable.pipe(res);
      
      // Wait for stream to finish
      nodeReadable.on('end', () => {
        console.log(`[GET /media] Successfully proxied: ${fileId.substring(0, 20)}...`);
      });
      
      nodeReadable.on('error', (err) => {
        console.error(`[GET /media] Stream error: ${err.message}`);
        if (!res.headersSent) {
          res.status(500).json({ ok: false, error: 'Stream error' });
        }
      });
    } else {
      // Fallback: buffer entire response (shouldn't happen with modern fetch)
      const buffer = await telegramResponse.arrayBuffer();
      res.send(Buffer.from(buffer));
      console.log(`[GET /media] Buffered and sent: ${fileId.substring(0, 20)}...`);
    }
    
  } catch (err: any) {
    console.error(`[GET /media] Error: ${err.message}`);
    if (!res.headersSent) {
      res.status(500).json({ ok: false, error: err.message });
    }
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`[telegram-parser] Listening on port ${PORT}`);
  console.log(`[telegram-parser] Bot token: ${BOT_TOKEN ? 'configured' : 'NOT SET'}`);
  console.log(`[telegram-parser] Service URL: ${SERVICE_BASE_URL}`);
});
