/**
 * RAG MODULE TYPES
 *
 * Types for the retrieval-augmented generation layer.
 * RAG supplies CONTEXT ONLY, never evidence, never delta math.
 */

/**
 * Stored embedding document in Firestore
 * Collection: /derived_embeddings/{docId}
 */
export interface EmbeddingDocument {
  /** Original document ID from OSINT corpus */
  sourceDocId: string;

  /** Embedding vector (1536 dimensions for text-embedding-3-small) */
  embedding: number[];

  /** Original text that was embedded (truncated for storage) */
  text: string;

  /** Metadata for filtering and display */
  metadata: EmbeddingMetadata;

  /** When this embedding was created */
  createdAt: string;

  /** When this embedding was last updated */
  updatedAt: string;
}

/**
 * Metadata for filtering and context
 */
export interface EmbeddingMetadata {
  /** Region/bucket identifier (e.g., 'ukraine', 'iran', 'venezuela') */
  region: string;

  /** Original timestamp of the source document */
  timestamp: string;

  /** Source type (osint, official, media, expert) */
  sourceType: string;

  /** Source channel (telegram:xxx, twitter:xxx, rss:xxx) */
  sourceChannel: string;

  /** Detected language (en, ru, uk, etc.) */
  language: string;

  /** Optional: market IDs this doc is relevant to */
  marketIds?: string[];
}

/**
 * Retrieved context item from RAG
 */
export interface RetrievedContext {
  /** Document ID */
  id: string;

  /** Text content */
  text: string;

  /** Similarity score (0-1, higher is more similar) */
  score: number;

  /** Source metadata */
  metadata: EmbeddingMetadata;
}

/**
 * RAG query input
 */
export interface RagQuery {
  /** Market question to find relevant context for */
  question: string;

  /** Optional entity keywords to boost retrieval */
  keywords?: string[];

  /** Optional region filter */
  region?: string;

  /** Number of days to look back (default: RAG_TIME_DAYS) */
  timeDays?: number;

  /** Number of results to return (default: RAG_TOPK) */
  topK?: number;
}

/**
 * RAG retrieval result
 */
export interface RagResult {
  /** Retrieved context items, sorted by relevance */
  contexts: RetrievedContext[];

  /** Whether results were served from cache */
  fromCache: boolean;

  /** Cache key used (for debugging) */
  cacheKey?: string;

  /** Total retrieval time in ms */
  retrievalTimeMs: number;
}

/**
 * Formatted context block for prompt injection
 */
export interface FormattedContext {
  /** The formatted text block to inject into prompt */
  block: string;

  /** Number of context items included */
  itemCount: number;

  /** Total characters in the block */
  charCount: number;
}

/**
 * RAG cache entry in Firestore
 * Collection: /derived_cache/rag/{cacheKey}
 */
export interface RagCacheEntry {
  /** The query that generated this cache entry */
  query: RagQuery;

  /** The retrieved contexts */
  contexts: RetrievedContext[];

  /** When this cache entry was created */
  createdAt: string;

  /** When this cache entry expires (TTL) */
  expiresAt: string;
}
