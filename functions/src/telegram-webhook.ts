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

import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';
import { getTelegramCacheKey } from './modules/post-parser';

// Initialize Firebase Admin if needed
if (!admin.apps.length) {
  admin.initializeApp();
}

// Telegram Bot API token
const telegramBotToken = defineSecret('TELEGRAM_BOT_TOKEN');

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

interface VideoMeta {
  fileSize?: number;
  duration?: number;
  mimeType?: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

async function sendTelegramMessage(botToken: string, chatId: number, text: string): Promise<void> {
  await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text })
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN HANDLER
// ═══════════════════════════════════════════════════════════════════════════════

export const telegramWebhook = onRequest({
  memory: '256MiB',
  timeoutSeconds: 30,
  secrets: [telegramBotToken],
}, async (req, res) => {
  try {
    const update = req.body;
    
    if (!update?.message) {
      res.status(200).json({ ok: true });
      return;
    }
    
    const message = update.message;
    const chatId = message.chat?.id;
    const botToken = telegramBotToken.value();
    
    // Check if this is a forwarded message from a channel
    const forwardFrom = message.forward_from_chat;
    const forwardMessageId = message.forward_from_message_id;
    
    logger.info(`[TelegramWebhook] Received message`, {
      hasForwardFrom: !!forwardFrom,
      forwardMessageId
    });
    
    // Not a forwarded channel message - send help
    if (!forwardFrom || !forwardMessageId) {
      if (chatId) {
        await sendTelegramMessage(botToken, chatId,
          '📹 Forward me a post from a public channel and I will save the video for the map editor!\n\n' +
          'Just forward any Telegram post with a video.'
        );
      }
      res.status(200).json({ ok: true });
      return;
    }
    
    // Extract channel identifier
    const channel = (forwardFrom.username || forwardFrom.id?.toString() || '').toLowerCase();
    const postId = forwardMessageId.toString();
    
    if (!channel) {
      logger.warn(`[TelegramWebhook] Could not determine channel identifier`);
      res.status(200).json({ ok: true });
      return;
    }
    
    logger.info(`[TelegramWebhook] Received forward from @${channel}/${postId}`);
    
    // Extract file IDs and metadata
    let videoFileId: string | undefined;
    let photoFileId: string | undefined;
    let videoMeta: VideoMeta = {};
    
    if (message.video) {
      videoFileId = message.video.file_id;
      videoMeta = {
        fileSize: message.video.file_size,
        duration: message.video.duration,
        mimeType: message.video.mime_type || 'video/mp4'
      };
      logger.info(`[TelegramWebhook] Found video: ${videoFileId}, size: ${(videoMeta.fileSize || 0) / 1024 / 1024}MB`);
    } else if (message.animation) {
      videoFileId = message.animation.file_id;
      videoMeta = {
        fileSize: message.animation.file_size,
        duration: message.animation.duration,
        mimeType: 'video/mp4'
      };
      logger.info(`[TelegramWebhook] Found animation/GIF: ${videoFileId}`);
    } else if (message.document?.mime_type?.startsWith('video/')) {
      videoFileId = message.document.file_id;
      videoMeta = {
        fileSize: message.document.file_size,
        mimeType: message.document.mime_type
      };
      logger.info(`[TelegramWebhook] Found video document: ${videoFileId}`);
    }
    
    // Extract photo
    if (message.photo && message.photo.length > 0) {
      photoFileId = message.photo[message.photo.length - 1].file_id;
      logger.info(`[TelegramWebhook] Found photo: ${photoFileId}`);
    }
    
    // Video thumbnail fallback
    if (message.video?.thumb) {
      photoFileId = photoFileId || message.video.thumb.file_id;
    }
    
    // No media found
    if (!videoFileId && !photoFileId) {
      if (chatId) {
        await sendTelegramMessage(botToken, chatId,
          '❌ No video or image found in that post. Try forwarding a post that has media attached.'
        );
      }
      res.status(200).json({ ok: true });
      return;
    }
    
    // Save to Realtime Database cache
    const cacheKey = getTelegramCacheKey(channel, postId);
    
    try {
      const rtdb = admin.database();
      await rtdb.ref(`telegram_media_cache/${cacheKey}`).set({
        postUrl: `https://t.me/${channel}/${postId}`,
        channel,
        postId,
        videoFileId: videoFileId || null,
        photoFileId: photoFileId || null,
        ...videoMeta,
        cachedAt: Date.now(),
        forwardedBy: message.from?.id || null,
      });
      
      logger.info(`[TelegramWebhook] Cached media for @${channel}/${postId}`);
    } catch (dbError: any) {
      logger.error(`[TelegramWebhook] Failed to cache: ${dbError.message}`);
    }
    
    // Send confirmation
    if (chatId) {
      const mediaInfo = videoFileId ? '🎬 Video' : '🖼️ Image';
      await sendTelegramMessage(botToken, chatId,
        `✅ ${mediaInfo} saved from @${channel}!\n\n` +
        `You can now import this post in the map editor:\n` +
        `https://t.me/${channel}/${postId}`
      );
    }
    
    res.status(200).json({ 
      ok: true, 
      cached: { channel, postId, videoFileId, photoFileId } 
    });
    
  } catch (error: any) {
    logger.error(`[TelegramWebhook] Error: ${error.message}`);
    res.status(200).json({ ok: true }); // Always return 200 to Telegram
  }
});
