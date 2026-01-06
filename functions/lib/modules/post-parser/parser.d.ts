/**
 * POST PARSER - MAIN ENTRY POINT
 *
 * Unified parser that detects platform and routes to appropriate handler.
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ V1 STABILITY: MEDIA INGESTION DISABLED
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Media extraction (images/MP4s) is intentionally DISABLED in V1.
 * This avoids CORS blocking when browsers try to load Telegram-hosted media.
 *
 * All markers are text-only. Primary media remains at source.
 * Users view media via sourceUrl link.
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * @module post-parser/parser
 */
import type { ParsedPost, Platform, ParseOptions, ParseResult } from './types';
/**
 * Detect platform from URL.
 */
export declare function detectPlatform(url: string): Platform;
/**
 * Parse a URL from any supported platform.
 *
 * Automatically detects platform and routes to appropriate parser.
 *
 * @param url - URL to parse
 * @param options - Parse options (botToken, downloadMedia)
 * @returns Parsed post data
 */
export declare function parsePost(url: string, options?: ParseOptions): Promise<ParsedPost>;
/**
 * Parse a URL and return a result object (with error handling).
 *
 * @param url - URL to parse
 * @param options - Parse options
 * @returns Result with ok status, post data, or error
 */
export declare function parsePostSafe(url: string, options?: ParseOptions): Promise<ParseResult>;
/**
 * Check if URL is from a supported platform.
 */
export declare function isSupportedUrl(url: string): boolean;
/**
 * Validate URL and return platform.
 */
export declare function validateUrl(url: string): {
    valid: boolean;
    platform?: Platform;
    error?: string;
};
//# sourceMappingURL=parser.d.ts.map