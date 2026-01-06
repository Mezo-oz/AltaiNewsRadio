"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.addLocation = exports.getLocationCoords = exports.isKnownLocation = exports.extractAllLocations = exports.extractLocationHints = exports.isValidUrl = exports.extractHtmlTitle = exports.extractMeta = exports.parseGeneric = exports.isTwitterUrl = exports.parseTwitterUrl = exports.normalizeTwitterUrl = exports.parseTwitter = exports.validateTelegramUrl = exports.isTelegramUrl = exports.getTelegramCacheKey = exports.normalizeTelegramUrl = exports.parseTelegram = exports.validateUrl = exports.isSupportedUrl = exports.detectPlatform = exports.parsePostSafe = exports.parsePost = void 0;
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN PARSER
// ═══════════════════════════════════════════════════════════════════════════════
var parser_1 = require("./parser");
Object.defineProperty(exports, "parsePost", { enumerable: true, get: function () { return parser_1.parsePost; } });
Object.defineProperty(exports, "parsePostSafe", { enumerable: true, get: function () { return parser_1.parsePostSafe; } });
Object.defineProperty(exports, "detectPlatform", { enumerable: true, get: function () { return parser_1.detectPlatform; } });
Object.defineProperty(exports, "isSupportedUrl", { enumerable: true, get: function () { return parser_1.isSupportedUrl; } });
Object.defineProperty(exports, "validateUrl", { enumerable: true, get: function () { return parser_1.validateUrl; } });
// ═══════════════════════════════════════════════════════════════════════════════
// PLATFORM PARSERS
// ═══════════════════════════════════════════════════════════════════════════════
var platforms_1 = require("./platforms");
// Telegram
Object.defineProperty(exports, "parseTelegram", { enumerable: true, get: function () { return platforms_1.parseTelegram; } });
Object.defineProperty(exports, "normalizeTelegramUrl", { enumerable: true, get: function () { return platforms_1.normalizeTelegramUrl; } });
Object.defineProperty(exports, "getTelegramCacheKey", { enumerable: true, get: function () { return platforms_1.getTelegramCacheKey; } });
Object.defineProperty(exports, "isTelegramUrl", { enumerable: true, get: function () { return platforms_1.isTelegramUrl; } });
Object.defineProperty(exports, "validateTelegramUrl", { enumerable: true, get: function () { return platforms_1.validateTelegramUrl; } });
// Twitter
Object.defineProperty(exports, "parseTwitter", { enumerable: true, get: function () { return platforms_1.parseTwitter; } });
Object.defineProperty(exports, "normalizeTwitterUrl", { enumerable: true, get: function () { return platforms_1.normalizeTwitterUrl; } });
Object.defineProperty(exports, "parseTwitterUrl", { enumerable: true, get: function () { return platforms_1.parseTwitterUrl; } });
Object.defineProperty(exports, "isTwitterUrl", { enumerable: true, get: function () { return platforms_1.isTwitterUrl; } });
// Generic
Object.defineProperty(exports, "parseGeneric", { enumerable: true, get: function () { return platforms_1.parseGeneric; } });
Object.defineProperty(exports, "extractMeta", { enumerable: true, get: function () { return platforms_1.extractMeta; } });
Object.defineProperty(exports, "extractHtmlTitle", { enumerable: true, get: function () { return platforms_1.extractHtmlTitle; } });
Object.defineProperty(exports, "isValidUrl", { enumerable: true, get: function () { return platforms_1.isValidUrl; } });
// ═══════════════════════════════════════════════════════════════════════════════
// LOCATION EXTRACTION
// ═══════════════════════════════════════════════════════════════════════════════
var location_extractor_1 = require("./location-extractor");
Object.defineProperty(exports, "extractLocationHints", { enumerable: true, get: function () { return location_extractor_1.extractLocationHints; } });
Object.defineProperty(exports, "extractAllLocations", { enumerable: true, get: function () { return location_extractor_1.extractAllLocations; } });
Object.defineProperty(exports, "isKnownLocation", { enumerable: true, get: function () { return location_extractor_1.isKnownLocation; } });
Object.defineProperty(exports, "getLocationCoords", { enumerable: true, get: function () { return location_extractor_1.getLocationCoords; } });
Object.defineProperty(exports, "addLocation", { enumerable: true, get: function () { return location_extractor_1.addLocation; } });
//# sourceMappingURL=index.js.map