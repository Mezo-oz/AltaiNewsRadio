"use strict";
/**
 * POST PARSER - PLATFORM PARSERS
 *
 * Re-exports all platform-specific parsers.
 *
 * @module post-parser/platforms
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.isValidUrl = exports.extractHtmlTitle = exports.extractMeta = exports.parseGeneric = exports.isTwitterUrl = exports.parseTwitterUrl = exports.normalizeTwitterUrl = exports.parseTwitter = exports.validateTelegramUrl = exports.isTelegramUrl = exports.getTelegramCacheKey = exports.normalizeTelegramUrl = exports.parseTelegram = void 0;
var telegram_1 = require("./telegram");
Object.defineProperty(exports, "parseTelegram", { enumerable: true, get: function () { return telegram_1.parseTelegram; } });
Object.defineProperty(exports, "normalizeTelegramUrl", { enumerable: true, get: function () { return telegram_1.normalizeTelegramUrl; } });
Object.defineProperty(exports, "getTelegramCacheKey", { enumerable: true, get: function () { return telegram_1.getTelegramCacheKey; } });
Object.defineProperty(exports, "isTelegramUrl", { enumerable: true, get: function () { return telegram_1.isTelegramUrl; } });
Object.defineProperty(exports, "validateTelegramUrl", { enumerable: true, get: function () { return telegram_1.validateTelegramUrl; } });
var twitter_1 = require("./twitter");
Object.defineProperty(exports, "parseTwitter", { enumerable: true, get: function () { return twitter_1.parseTwitter; } });
Object.defineProperty(exports, "normalizeTwitterUrl", { enumerable: true, get: function () { return twitter_1.normalizeTwitterUrl; } });
Object.defineProperty(exports, "parseTwitterUrl", { enumerable: true, get: function () { return twitter_1.parseTwitterUrl; } });
Object.defineProperty(exports, "isTwitterUrl", { enumerable: true, get: function () { return twitter_1.isTwitterUrl; } });
var generic_1 = require("./generic");
Object.defineProperty(exports, "parseGeneric", { enumerable: true, get: function () { return generic_1.parseGeneric; } });
Object.defineProperty(exports, "extractMeta", { enumerable: true, get: function () { return generic_1.extractMeta; } });
Object.defineProperty(exports, "extractHtmlTitle", { enumerable: true, get: function () { return generic_1.extractHtmlTitle; } });
Object.defineProperty(exports, "isValidUrl", { enumerable: true, get: function () { return generic_1.isValidUrl; } });
//# sourceMappingURL=index.js.map