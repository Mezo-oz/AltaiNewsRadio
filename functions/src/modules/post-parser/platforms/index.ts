/**
 * POST PARSER - PLATFORM PARSERS
 * 
 * Re-exports all platform-specific parsers.
 * 
 * @module post-parser/platforms
 */

export { 
  parseTelegram, 
  normalizeTelegramUrl, 
  getTelegramCacheKey,
  isTelegramUrl,
  validateTelegramUrl 
} from './telegram';

export { 
  parseTwitter, 
  normalizeTwitterUrl, 
  parseTwitterUrl,
  isTwitterUrl 
} from './twitter';

export { 
  parseGeneric, 
  extractMeta, 
  extractHtmlTitle,
  isValidUrl 
} from './generic';
