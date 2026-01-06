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
import { parseTelegram, isTelegramUrl } from './platforms/telegram';
import { parseTwitter, isTwitterUrl } from './platforms/twitter';
import { parseGeneric } from './platforms/generic';

// ═══════════════════════════════════════════════════════════════════════════════
// PLATFORM DETECTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Detect platform from URL.
 */
export function detectPlatform(url: string): Platform {
  const lower = url.toLowerCase();
  
  if (lower.includes('t.me/') || lower.includes('telegram.me/')) {
    return 'telegram';
  }
  
  if (lower.includes('twitter.com/') || lower.includes('x.com/')) {
    return 'twitter';
  }
  
  return 'generic';
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN PARSER
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Parse a URL from any supported platform.
 * 
 * Automatically detects platform and routes to appropriate parser.
 * 
 * @param url - URL to parse
 * @param options - Parse options (botToken, downloadMedia)
 * @returns Parsed post data
 */
export async function parsePost(url: string, options: ParseOptions = {}): Promise<ParsedPost> {
  const platform = detectPlatform(url);
  
  switch (platform) {
    case 'telegram':
      return parseTelegram(url, options.botToken);
    
    case 'twitter':
      return parseTwitter(url);
    
    default:
      return parseGeneric(url);
  }
}

/**
 * Parse a URL and return a result object (with error handling).
 * 
 * @param url - URL to parse
 * @param options - Parse options
 * @returns Result with ok status, post data, or error
 */
export async function parsePostSafe(url: string, options: ParseOptions = {}): Promise<ParseResult> {
  try {
    const post = await parsePost(url, options);
    return { ok: true, post };
  } catch (error: any) {
    return { 
      ok: false, 
      error: error.message || 'Failed to parse post' 
    };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Check if URL is from a supported platform.
 */
export function isSupportedUrl(url: string): boolean {
  return isTelegramUrl(url) || isTwitterUrl(url) || isValidHttpUrl(url);
}

/**
 * Check if URL is a valid HTTP(S) URL.
 */
function isValidHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Validate URL and return platform.
 */
export function validateUrl(url: string): { 
  valid: boolean; 
  platform?: Platform; 
  error?: string 
} {
  if (!url) {
    return { valid: false, error: 'URL is required' };
  }
  
  if (!isValidHttpUrl(url)) {
    return { valid: false, error: 'Invalid URL format' };
  }
  
  const platform = detectPlatform(url);
  return { valid: true, platform };
}
