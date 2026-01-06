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
export declare const telegramWebhook: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=telegram-webhook.d.ts.map