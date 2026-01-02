"use strict";
/**
 * Multi-Provider Artifact Retrieval
 *
 * Routes retrieval tasks to the correct provider per artifact type.
 * Provider selection is DETERMINISTIC and CODE-DEFINED — never LLM-driven.
 *
 * PROVIDER CLASSES (8 total):
 * - DirectDataProvider (Tier A): Oil, gas, FX, commodities, shipping
 * - GovernmentFeedProvider (Tier A): Sanctions, trade data, economic indicators
 * - ISWProvider (Tier A): Authoritative battlefield analysis
 * - HumanitarianProvider (Tier A): UNHCR, IOM, OCHA data
 * - ExaProvider (Tier B): Semantic search for precedents, treaties
 * - NewsProvider (Tier B): Reuters, AP, FT for rhetoric, events
 * - ValyuProvider (Tier C): Optional, context-only, never quantitative
 * - LLMFallbackProvider (Tier D): Last resort, general_context only
 *
 * NO GENERIC WEB SEARCH FALLBACK (NO BING).
 * If all providers fail → artifact = UNRETRIEVABLE → surfaced in missingData.
 *
 * @module narrative/multi-provider-retrieval
 * @version 2.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.logProviderAttempt = exports.getCachedArtifact = exports.storeArtifact = exports.executeAllTasksWithRouting = exports.routeToProvider = exports.PROVIDERS = exports.logValyuUsage = exports.isValyuEnabled = exports.LLMFallbackProvider = exports.ValyuProvider = exports.NewsProvider = exports.ExaProvider = exports.HumanitarianProvider = exports.ISWProvider = exports.GovernmentFeedProvider = exports.DirectDataProvider = exports.newsApiKey = exports.valyuApiKey = exports.exaApiKey = exports.geminiApiKey = exports.VALYU_RATE_LIMIT_DAILY = exports.VALYU_RATE_LIMIT_HOURLY = exports.VALYU_FORBIDDEN_ARTIFACTS = exports.VALYU_ALLOWED_ARTIFACTS = exports.PROVIDER_MAP = void 0;
// Configuration
var config_1 = require("./config");
Object.defineProperty(exports, "PROVIDER_MAP", { enumerable: true, get: function () { return config_1.PROVIDER_MAP; } });
Object.defineProperty(exports, "VALYU_ALLOWED_ARTIFACTS", { enumerable: true, get: function () { return config_1.VALYU_ALLOWED_ARTIFACTS; } });
Object.defineProperty(exports, "VALYU_FORBIDDEN_ARTIFACTS", { enumerable: true, get: function () { return config_1.VALYU_FORBIDDEN_ARTIFACTS; } });
Object.defineProperty(exports, "VALYU_RATE_LIMIT_HOURLY", { enumerable: true, get: function () { return config_1.VALYU_RATE_LIMIT_HOURLY; } });
Object.defineProperty(exports, "VALYU_RATE_LIMIT_DAILY", { enumerable: true, get: function () { return config_1.VALYU_RATE_LIMIT_DAILY; } });
Object.defineProperty(exports, "geminiApiKey", { enumerable: true, get: function () { return config_1.geminiApiKey; } });
Object.defineProperty(exports, "exaApiKey", { enumerable: true, get: function () { return config_1.exaApiKey; } });
Object.defineProperty(exports, "valyuApiKey", { enumerable: true, get: function () { return config_1.valyuApiKey; } });
Object.defineProperty(exports, "newsApiKey", { enumerable: true, get: function () { return config_1.newsApiKey; } });
// Providers
var providers_1 = require("./providers");
Object.defineProperty(exports, "DirectDataProvider", { enumerable: true, get: function () { return providers_1.DirectDataProvider; } });
Object.defineProperty(exports, "GovernmentFeedProvider", { enumerable: true, get: function () { return providers_1.GovernmentFeedProvider; } });
Object.defineProperty(exports, "ISWProvider", { enumerable: true, get: function () { return providers_1.ISWProvider; } });
Object.defineProperty(exports, "HumanitarianProvider", { enumerable: true, get: function () { return providers_1.HumanitarianProvider; } });
Object.defineProperty(exports, "ExaProvider", { enumerable: true, get: function () { return providers_1.ExaProvider; } });
Object.defineProperty(exports, "NewsProvider", { enumerable: true, get: function () { return providers_1.NewsProvider; } });
Object.defineProperty(exports, "ValyuProvider", { enumerable: true, get: function () { return providers_1.ValyuProvider; } });
Object.defineProperty(exports, "LLMFallbackProvider", { enumerable: true, get: function () { return providers_1.LLMFallbackProvider; } });
Object.defineProperty(exports, "isValyuEnabled", { enumerable: true, get: function () { return providers_1.isValyuEnabled; } });
Object.defineProperty(exports, "logValyuUsage", { enumerable: true, get: function () { return providers_1.logValyuUsage; } });
// Router
var router_1 = require("./router");
Object.defineProperty(exports, "PROVIDERS", { enumerable: true, get: function () { return router_1.PROVIDERS; } });
Object.defineProperty(exports, "routeToProvider", { enumerable: true, get: function () { return router_1.routeToProvider; } });
Object.defineProperty(exports, "executeAllTasksWithRouting", { enumerable: true, get: function () { return router_1.executeAllTasksWithRouting; } });
// Storage
var storage_1 = require("./storage");
Object.defineProperty(exports, "storeArtifact", { enumerable: true, get: function () { return storage_1.storeArtifact; } });
Object.defineProperty(exports, "getCachedArtifact", { enumerable: true, get: function () { return storage_1.getCachedArtifact; } });
Object.defineProperty(exports, "logProviderAttempt", { enumerable: true, get: function () { return storage_1.logProviderAttempt; } });
//# sourceMappingURL=index.js.map