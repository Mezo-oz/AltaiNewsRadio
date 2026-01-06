/**
 * POST PARSER - TELEGRAM PLATFORM
 *
 * Parses Telegram posts from t.me URLs.
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ V1 STABILITY: TEXT-ONLY MODE
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Media extraction is DISABLED in V1 to avoid CORS blocking.
 * All media fields return null. Users view media at source via URL.
 *
 * @module post-parser/platforms/telegram
 */
import type { ParsedPost } from '../types';
/**
 * Normalize Telegram URL to canonical form.
 *
 * Handles:
 * - https://t.me/channel/12345
 * - https://t.me/s/channel/12345 (preview mode)
 * - http://t.me/channel/12345
 * - t.me/channel/12345
 * - telegram.me/channel/12345
 *
 * @returns Normalized { channel, postId } or null if invalid
 */
export declare function normalizeTelegramUrl(url: string): {
    channel: string;
    postId: string;
} | null;
/**
 * Generate consistent cache key from channel and postId.
 */
export declare function getTelegramCacheKey(channel: string, postId: string): string;
/**
 * Parse a Telegram post.
 *
 * V1: Returns text content only. All media fields are null.
 *
 * @param url - Telegram post URL (t.me/channel/12345)
 * @param _botToken - Unused in V1 (kept for API compatibility)
 * @returns Parsed post data
 */
export declare function parseTelegram(url: string, _botToken?: string): Promise<ParsedPost>;
/**
 * Check if URL is a valid Telegram post URL.
 */
export declare function isTelegramUrl(url: string): boolean;
/**
 * Validate Telegram URL format.
 */
export declare function validateTelegramUrl(url: string): {
    valid: boolean;
    error?: string;
};
//# sourceMappingURL=telegram.d.ts.map