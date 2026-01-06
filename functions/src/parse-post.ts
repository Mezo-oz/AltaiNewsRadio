/**
 * PARSE POST - CLOUD FUNCTION ENTRY POINT
 * 
 * Thin wrapper that exposes the post-parser module as a Firebase Function.
 * All business logic is in src/modules/post-parser.
 * 
 * @module functions/parse-post
 */

import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { parsePost, detectPlatform } from './modules/post-parser';

// Telegram Bot API token (set via Firebase secrets)
const telegramBotToken = defineSecret('TELEGRAM_BOT_TOKEN');

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN HANDLER
// ═══════════════════════════════════════════════════════════════════════════════

export const parsePostHandler = onRequest({
  memory: '512MiB',
  timeoutSeconds: 60,
  cors: true,
  secrets: [telegramBotToken],
}, async (req, res) => {
  // CORS headers
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    const url = req.body?.url || req.query?.url;
    
    if (!url || typeof url !== 'string') {
      res.status(400).json({ ok: false, error: 'Missing URL parameter' });
      return;
    }
    
    const botToken = telegramBotToken.value();
    const platform = detectPlatform(url);
    
    logger.info(`[ParsePost] Parsing ${platform} URL: ${url}`);
    
    // Parse the post
    const post = await parsePost(url, { botToken });
    
    logger.info(`[ParsePost] Success: ${post.title?.substring(0, 50)}...`);
    
    res.json({ ok: true, post });
    
  } catch (error: any) {
    logger.error(`[ParsePost] Error: ${error.message}`);
    res.status(500).json({ 
      ok: false, 
      error: error.message || 'Failed to parse post' 
    });
  }
});

// Legacy endpoint name for backwards compatibility
export { parsePostHandler as parsePost };
export { parsePostHandler as parseTelegramPost };
