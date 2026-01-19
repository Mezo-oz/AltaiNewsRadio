"use strict";
/**
 * RAG MODULE CONFIGURATION
 *
 * Feature flags and settings for the RAG layer.
 * All RAG functionality is feature-flagged and can be disabled.
 * v1.0 - Initial production deployment
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.RAG_CACHE_COLLECTION = exports.EMBEDDINGS_COLLECTION = exports.RAG_EMBEDDING_DIMENSIONS = exports.RAG_EMBEDDING_MODEL = exports.RAG_MIN_SIMILARITY = exports.RAG_CACHE_TTL_HOURS = exports.RAG_MAX_TOTAL_TOKENS = exports.RAG_MAX_TOKENS_PER_ITEM = exports.RAG_TIME_DAYS = exports.RAG_TOPK = exports.RAG_ENABLED = void 0;
exports.getRagConfig = getRagConfig;
/**
 * RAG feature flag - master switch
 * Set RAG_ENABLED=false to completely disable RAG retrieval
 */
exports.RAG_ENABLED = process.env.RAG_ENABLED === 'true';
/**
 * Number of context items to retrieve
 * Keep small to control cost and prompt size
 */
exports.RAG_TOPK = parseInt(process.env.RAG_TOPK || '5', 10);
/**
 * Time horizon for retrieval (days)
 * Only retrieve documents from the last N days
 */
exports.RAG_TIME_DAYS = parseInt(process.env.RAG_TIME_DAYS || '90', 10);
/**
 * Maximum tokens per context item
 * Truncate long documents to control prompt size
 */
exports.RAG_MAX_TOKENS_PER_ITEM = parseInt(process.env.RAG_MAX_TOKENS_PER_ITEM || '200', 10);
/**
 * Maximum total tokens for RAG context block
 */
exports.RAG_MAX_TOTAL_TOKENS = parseInt(process.env.RAG_MAX_TOTAL_TOKENS || '800', 10);
/**
 * Cache TTL in hours
 * RAG results are cached per marketId + day
 */
exports.RAG_CACHE_TTL_HOURS = parseInt(process.env.RAG_CACHE_TTL_HOURS || '24', 10);
/**
 * Minimum similarity score threshold
 * Only include results above this threshold
 */
exports.RAG_MIN_SIMILARITY = parseFloat(process.env.RAG_MIN_SIMILARITY || '0.7');
/**
 * Embedding model to use
 * Options: 'text-embedding-3-small', 'text-embedding-3-large'
 */
exports.RAG_EMBEDDING_MODEL = process.env.RAG_EMBEDDING_MODEL || 'text-embedding-3-small';
/**
 * Embedding dimensions (depends on model)
 * text-embedding-3-small: 1536
 * text-embedding-3-large: 3072
 */
exports.RAG_EMBEDDING_DIMENSIONS = exports.RAG_EMBEDDING_MODEL === 'text-embedding-3-large' ? 3072 : 1536;
/**
 * Firestore collection for embeddings
 */
exports.EMBEDDINGS_COLLECTION = 'derived_embeddings';
/**
 * Firestore collection for RAG cache
 */
exports.RAG_CACHE_COLLECTION = 'derived_cache/rag';
/**
 * Get current RAG configuration summary
 */
function getRagConfig() {
    return {
        enabled: exports.RAG_ENABLED,
        topK: exports.RAG_TOPK,
        timeDays: exports.RAG_TIME_DAYS,
        maxTokensPerItem: exports.RAG_MAX_TOKENS_PER_ITEM,
        maxTotalTokens: exports.RAG_MAX_TOTAL_TOKENS,
        cacheTtlHours: exports.RAG_CACHE_TTL_HOURS,
        minSimilarity: exports.RAG_MIN_SIMILARITY,
        embeddingModel: exports.RAG_EMBEDDING_MODEL,
        embeddingDimensions: exports.RAG_EMBEDDING_DIMENSIONS,
    };
}
//# sourceMappingURL=config.js.map