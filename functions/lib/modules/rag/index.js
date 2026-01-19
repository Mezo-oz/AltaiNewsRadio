"use strict";
/**
 * RAG MODULE
 *
 * Retrieval-Augmented Generation layer for narrative context.
 *
 * CRITICAL: RAG supplies CONTEXT ONLY, never evidence, never delta math.
 *
 * This module provides:
 * - Vector embedding generation
 * - Semantic similarity search
 * - Context formatting with mandatory disclaimers
 * - Caching to control cost
 *
 * Feature-flagged via RAG_ENABLED environment variable.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkRagMisuse = exports.formatMinimalContextBlock = exports.formatContextBlock = exports.retrieveStub = exports.retrieve = exports.isEmbeddingAvailable = exports.cosineSimilarity = exports.embedBatch = exports.embedText = exports.getRagConfig = exports.RAG_CACHE_COLLECTION = exports.EMBEDDINGS_COLLECTION = exports.RAG_EMBEDDING_DIMENSIONS = exports.RAG_EMBEDDING_MODEL = exports.RAG_MIN_SIMILARITY = exports.RAG_CACHE_TTL_HOURS = exports.RAG_MAX_TOTAL_TOKENS = exports.RAG_MAX_TOKENS_PER_ITEM = exports.RAG_TIME_DAYS = exports.RAG_TOPK = exports.RAG_ENABLED = void 0;
// Configuration
var config_1 = require("./config");
Object.defineProperty(exports, "RAG_ENABLED", { enumerable: true, get: function () { return config_1.RAG_ENABLED; } });
Object.defineProperty(exports, "RAG_TOPK", { enumerable: true, get: function () { return config_1.RAG_TOPK; } });
Object.defineProperty(exports, "RAG_TIME_DAYS", { enumerable: true, get: function () { return config_1.RAG_TIME_DAYS; } });
Object.defineProperty(exports, "RAG_MAX_TOKENS_PER_ITEM", { enumerable: true, get: function () { return config_1.RAG_MAX_TOKENS_PER_ITEM; } });
Object.defineProperty(exports, "RAG_MAX_TOTAL_TOKENS", { enumerable: true, get: function () { return config_1.RAG_MAX_TOTAL_TOKENS; } });
Object.defineProperty(exports, "RAG_CACHE_TTL_HOURS", { enumerable: true, get: function () { return config_1.RAG_CACHE_TTL_HOURS; } });
Object.defineProperty(exports, "RAG_MIN_SIMILARITY", { enumerable: true, get: function () { return config_1.RAG_MIN_SIMILARITY; } });
Object.defineProperty(exports, "RAG_EMBEDDING_MODEL", { enumerable: true, get: function () { return config_1.RAG_EMBEDDING_MODEL; } });
Object.defineProperty(exports, "RAG_EMBEDDING_DIMENSIONS", { enumerable: true, get: function () { return config_1.RAG_EMBEDDING_DIMENSIONS; } });
Object.defineProperty(exports, "EMBEDDINGS_COLLECTION", { enumerable: true, get: function () { return config_1.EMBEDDINGS_COLLECTION; } });
Object.defineProperty(exports, "RAG_CACHE_COLLECTION", { enumerable: true, get: function () { return config_1.RAG_CACHE_COLLECTION; } });
Object.defineProperty(exports, "getRagConfig", { enumerable: true, get: function () { return config_1.getRagConfig; } });
// Embedding
var embed_1 = require("./embed");
Object.defineProperty(exports, "embedText", { enumerable: true, get: function () { return embed_1.embedText; } });
Object.defineProperty(exports, "embedBatch", { enumerable: true, get: function () { return embed_1.embedBatch; } });
Object.defineProperty(exports, "cosineSimilarity", { enumerable: true, get: function () { return embed_1.cosineSimilarity; } });
Object.defineProperty(exports, "isEmbeddingAvailable", { enumerable: true, get: function () { return embed_1.isEmbeddingAvailable; } });
// Retrieval
var retrieve_1 = require("./retrieve");
Object.defineProperty(exports, "retrieve", { enumerable: true, get: function () { return retrieve_1.retrieve; } });
Object.defineProperty(exports, "retrieveStub", { enumerable: true, get: function () { return retrieve_1.retrieveStub; } });
// Formatting
var format_1 = require("./format");
Object.defineProperty(exports, "formatContextBlock", { enumerable: true, get: function () { return format_1.formatContextBlock; } });
Object.defineProperty(exports, "formatMinimalContextBlock", { enumerable: true, get: function () { return format_1.formatMinimalContextBlock; } });
Object.defineProperty(exports, "checkRagMisuse", { enumerable: true, get: function () { return format_1.checkRagMisuse; } });
//# sourceMappingURL=index.js.map