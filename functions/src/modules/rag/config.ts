/**
 * RAG MODULE CONFIGURATION
 *
 * Feature flags and settings for the RAG layer.
 * All RAG functionality is feature-flagged and can be disabled.
 * v1.0 - Initial production deployment
 */

/**
 * RAG feature flag - master switch
 * Set RAG_ENABLED=false to completely disable RAG retrieval
 */
export const RAG_ENABLED = process.env.RAG_ENABLED === 'true';

/**
 * Number of context items to retrieve
 * Keep small to control cost and prompt size
 */
export const RAG_TOPK = parseInt(process.env.RAG_TOPK || '5', 10);

/**
 * Time horizon for retrieval (days)
 * Only retrieve documents from the last N days
 */
export const RAG_TIME_DAYS = parseInt(process.env.RAG_TIME_DAYS || '90', 10);

/**
 * Maximum tokens per context item
 * Truncate long documents to control prompt size
 */
export const RAG_MAX_TOKENS_PER_ITEM = parseInt(
  process.env.RAG_MAX_TOKENS_PER_ITEM || '200',
  10
);

/**
 * Maximum total tokens for RAG context block
 */
export const RAG_MAX_TOTAL_TOKENS = parseInt(
  process.env.RAG_MAX_TOTAL_TOKENS || '800',
  10
);

/**
 * Cache TTL in hours
 * RAG results are cached per marketId + day
 */
export const RAG_CACHE_TTL_HOURS = parseInt(
  process.env.RAG_CACHE_TTL_HOURS || '24',
  10
);

/**
 * Minimum similarity score threshold
 * Only include results above this threshold
 */
export const RAG_MIN_SIMILARITY = parseFloat(
  process.env.RAG_MIN_SIMILARITY || '0.7'
);

/**
 * Embedding model to use
 * Options: 'text-embedding-3-small', 'text-embedding-3-large'
 */
export const RAG_EMBEDDING_MODEL =
  process.env.RAG_EMBEDDING_MODEL || 'text-embedding-3-small';

/**
 * Embedding dimensions (depends on model)
 * text-embedding-3-small: 1536
 * text-embedding-3-large: 3072
 */
export const RAG_EMBEDDING_DIMENSIONS =
  RAG_EMBEDDING_MODEL === 'text-embedding-3-large' ? 3072 : 1536;

/**
 * Firestore collection for embeddings
 */
export const EMBEDDINGS_COLLECTION = 'derived_embeddings';

/**
 * Firestore collection for RAG cache
 */
export const RAG_CACHE_COLLECTION = 'derived_cache/rag';

/**
 * Get current RAG configuration summary
 */
export function getRagConfig() {
  return {
    enabled: RAG_ENABLED,
    topK: RAG_TOPK,
    timeDays: RAG_TIME_DAYS,
    maxTokensPerItem: RAG_MAX_TOKENS_PER_ITEM,
    maxTotalTokens: RAG_MAX_TOTAL_TOKENS,
    cacheTtlHours: RAG_CACHE_TTL_HOURS,
    minSimilarity: RAG_MIN_SIMILARITY,
    embeddingModel: RAG_EMBEDDING_MODEL,
    embeddingDimensions: RAG_EMBEDDING_DIMENSIONS,
  };
}
