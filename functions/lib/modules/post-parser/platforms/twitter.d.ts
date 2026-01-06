/**
 * POST PARSER - TWITTER/X PLATFORM
 *
 * Parses Twitter/X posts using oEmbed API.
 *
 * @module post-parser/platforms/twitter
 */
import type { ParsedPost } from '../types';
/**
 * Normalize Twitter URL.
 * Converts x.com to twitter.com for consistent handling.
 */
export declare function normalizeTwitterUrl(url: string): string;
/**
 * Extract username and tweet ID from Twitter URL.
 */
export declare function parseTwitterUrl(url: string): {
    username: string;
    tweetId: string;
} | null;
/**
 * Parse a Twitter/X post.
 *
 * Uses oEmbed API for text, Nitter fallback for media.
 *
 * @param url - Twitter post URL
 * @returns Parsed post data
 */
export declare function parseTwitter(url: string): Promise<ParsedPost>;
/**
 * Check if URL is a Twitter/X post URL.
 */
export declare function isTwitterUrl(url: string): boolean;
//# sourceMappingURL=twitter.d.ts.map