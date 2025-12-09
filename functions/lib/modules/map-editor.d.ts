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
export interface ParsedTelegramPost {
    channel: string;
    messageId: string;
    url: string;
    text: string;
    date: string;
    title: string;
    description: string;
    mediaType: 'image' | 'video' | 'none';
    mediaUrl?: string;
    thumbnailUrl?: string;
    location?: {
        lat: number;
        lng: number;
        name?: string;
    };
}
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
export declare const parseTelegramPost: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Batch parse multiple Telegram posts
 * POST: { urls: ["t.me/channel/1", "t.me/channel/2", ...] }
 */
export declare const parseTelegramPostsBatch: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Upload media directly to Firebase Storage (for manual uploads)
 * POST: multipart/form-data with 'file' field
 */
export declare const uploadMarkerMedia: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=map-editor.d.ts.map