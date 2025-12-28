/**
 * Telegram API Module
 *
 * Real Telegram API integration for channel scraping.
 *
 * FIXED: Added memory allocation, better error handling, session checking
 */
export declare const ingestTelegramHourly: import("firebase-functions/v2/scheduler").ScheduleFunction;
export declare const ingestTelegramNow: import("firebase-functions/v2/https").HttpsFunction;
export declare const getTelegramMessages: import("firebase-functions/v2/https").HttpsFunction;
export declare const getTelegramChannelInfo: import("firebase-functions/v2/https").HttpsFunction;
export declare const searchTelegramChannel: import("firebase-functions/v2/https").HttpsFunction;
export declare const getTelegramStatus: import("firebase-functions/v2/https").HttpsFunction;
export declare const manageTelegramChannels: import("firebase-functions/v2/https").HttpsFunction;
export declare const checkTelegramSession: import("firebase-functions/v2/https").HttpsFunction;
export declare const setupTelegramAuth: import("firebase-functions/v2/https").HttpsFunction;
export declare const seedTelegramChannels: import("firebase-functions/v2/https").HttpsFunction;
export declare const addTelegramChannel: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=telegram-api.d.ts.map