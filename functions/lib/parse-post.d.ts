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
 */
export declare const parsePost: import("firebase-functions/v2/https").HttpsFunction;
export declare const parseTelegramPost: import("firebase-functions/v2/https").HttpsFunction;
export declare const telegramWebhook: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=parse-post.d.ts.map