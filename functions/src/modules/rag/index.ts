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

// Types
export type {
  EmbeddingDocument,
  EmbeddingMetadata,
  RetrievedContext,
  RagQuery,
  RagResult,
  FormattedContext,
  RagCacheEntry,
} from './types';

// Configuration
export {
  RAG_ENABLED,
  RAG_TOPK,
  RAG_TIME_DAYS,
  RAG_MAX_TOKENS_PER_ITEM,
  RAG_MAX_TOTAL_TOKENS,
  RAG_CACHE_TTL_HOURS,
  RAG_MIN_SIMILARITY,
  RAG_EMBEDDING_MODEL,
  RAG_EMBEDDING_DIMENSIONS,
  EMBEDDINGS_COLLECTION,
  RAG_CACHE_COLLECTION,
  getRagConfig,
} from './config';

// Embedding
export {
  embedText,
  embedBatch,
  cosineSimilarity,
  isEmbeddingAvailable,
} from './embed';

// Retrieval
export { retrieve, retrieveStub } from './retrieve';

// Formatting
export {
  formatContextBlock,
  formatMinimalContextBlock,
  checkRagMisuse,
} from './format';
