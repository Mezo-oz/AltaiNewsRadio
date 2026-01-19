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
export declare const RAG_ENABLED: boolean;
/**
 * Number of context items to retrieve
 * Keep small to control cost and prompt size
 */
export declare const RAG_TOPK: number;
/**
 * Time horizon for retrieval (days)
 * Only retrieve documents from the last N days
 */
export declare const RAG_TIME_DAYS: number;
/**
 * Maximum tokens per context item
 * Truncate long documents to control prompt size
 */
export declare const RAG_MAX_TOKENS_PER_ITEM: number;
/**
 * Maximum total tokens for RAG context block
 */
export declare const RAG_MAX_TOTAL_TOKENS: number;
/**
 * Cache TTL in hours
 * RAG results are cached per marketId + day
 */
export declare const RAG_CACHE_TTL_HOURS: number;
/**
 * Minimum similarity score threshold
 * Only include results above this threshold
 */
export declare const RAG_MIN_SIMILARITY: number;
/**
 * Embedding model to use
 * Options: 'text-embedding-3-small', 'text-embedding-3-large'
 */
export declare const RAG_EMBEDDING_MODEL: string;
/**
 * Embedding dimensions (depends on model)
 * text-embedding-3-small: 1536
 * text-embedding-3-large: 3072
 */
export declare const RAG_EMBEDDING_DIMENSIONS: number;
/**
 * Firestore collection for embeddings
 */
export declare const EMBEDDINGS_COLLECTION = "derived_embeddings";
/**
 * Firestore collection for RAG cache
 */
export declare const RAG_CACHE_COLLECTION = "derived_cache/rag";
/**
 * Get current RAG configuration summary
 */
export declare function getRagConfig(): {
    enabled: boolean;
    topK: number;
    timeDays: number;
    maxTokensPerItem: number;
    maxTotalTokens: number;
    cacheTtlHours: number;
    minSimilarity: number;
    embeddingModel: string;
    embeddingDimensions: number;
};
//# sourceMappingURL=config.d.ts.map