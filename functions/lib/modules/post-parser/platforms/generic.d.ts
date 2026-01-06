/**
 * POST PARSER - GENERIC URL PLATFORM
 *
 * Parses any URL using Open Graph metadata.
 * Fallback for URLs that aren't Telegram or Twitter.
 *
 * @module post-parser/platforms/generic
 */
import type { ParsedPost } from '../types';
/**
 * Extract meta tag content from HTML.
 *
 * Tries multiple patterns:
 * - <meta property="og:title" content="...">
 * - <meta name="title" content="...">
 * - <meta content="..." property="og:title">
 */
export declare function extractMeta(html: string, property: string): string | undefined;
/**
 * Extract HTML <title> tag content.
 */
export declare function extractHtmlTitle(html: string): string | undefined;
/**
 * Parse any URL using Open Graph metadata.
 *
 * @param url - Any URL to parse
 * @returns Parsed post data
 */
export declare function parseGeneric(url: string): Promise<ParsedPost>;
/**
 * Check if URL is valid.
 */
export declare function isValidUrl(url: string): boolean;
//# sourceMappingURL=generic.d.ts.map