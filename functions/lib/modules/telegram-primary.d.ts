/**
 * PRIMARY TELEGRAM INGESTION (v2 - Relay Architecture)
 *
 * This is the CANONICAL ingestion path for Telegram.
 *
 * KEY CHANGE: We now scrape ONLY channels we control:
 *   1. altainewsradio - manual human curation
 *   2. altairelay - machine-forwarded from third-party channels
 *
 * Third-party channels are NOT scraped directly.
 * Instead, the MTProto Forwarder (on Pi) forwards their content
 * to our relay channel, and we scrape the relay.
 *
 * Location: src/modules/telegram-primary.ts
 */
/**
 * Primary ingestion - every 10 minutes
 * Scrapes ONLY owned channels (altainewsradio + relay)
 */
export declare const telegramPrimaryIngest: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Manual ingestion trigger
 *
 * GET /telegramPrimaryManual
 * GET /telegramPrimaryManual?channel=altainewsradio
 */
export declare const telegramPrimaryManual: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Health check endpoint
 */
export declare const telegramPrimaryHealth: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get recent packets
 */
export declare const telegramPrimaryPackets: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=telegram-primary.d.ts.map