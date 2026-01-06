/**
 * POST PARSER MODULE
 * 
 * Multi-platform post parsing for Telegram, Twitter/X, and generic URLs.
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ V1 STABILITY: MEDIA INGESTION DISABLED
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Media extraction (images/MP4s) is intentionally DISABLED in V1.
 * All markers are text-only. Primary media remains at source.
 * 
 * PRESERVED FEATURES:
 * - Text extraction (title, description)
 * - Timestamp extraction
 * - Location hint extraction
 * - Channel/author extraction
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * @module post-parser
 * 
 * @example
 * ```typescript
 * import { parsePost, detectPlatform } from './modules/post-parser';
 * 
 * const post = await parsePost('https://t.me/channel/12345');
 * console.log(post.title, post.text, post.location);
 * ```
 */

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export type {
  Platform,
  ParsedPost,
  ParseResult,
  ParseOptions,
  PostLocation,
  TelegramFile,
  TelegramMessage,
  FileUrlResult,
  CachedTelegramMedia,
  MediaExtractionResult
} from './types';

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN PARSER
// ═══════════════════════════════════════════════════════════════════════════════

export {
  parsePost,
  parsePostSafe,
  detectPlatform,
  isSupportedUrl,
  validateUrl
} from './parser';

// ═══════════════════════════════════════════════════════════════════════════════
// PLATFORM PARSERS
// ═══════════════════════════════════════════════════════════════════════════════

export {
  // Telegram
  parseTelegram,
  normalizeTelegramUrl,
  getTelegramCacheKey,
  isTelegramUrl,
  validateTelegramUrl,
  
  // Twitter
  parseTwitter,
  normalizeTwitterUrl,
  parseTwitterUrl,
  isTwitterUrl,
  
  // Generic
  parseGeneric,
  extractMeta,
  extractHtmlTitle,
  isValidUrl
} from './platforms';

// ═══════════════════════════════════════════════════════════════════════════════
// LOCATION EXTRACTION
// ═══════════════════════════════════════════════════════════════════════════════

export {
  extractLocationHints,
  extractAllLocations,
  isKnownLocation,
  getLocationCoords,
  addLocation
} from './location-extractor';
