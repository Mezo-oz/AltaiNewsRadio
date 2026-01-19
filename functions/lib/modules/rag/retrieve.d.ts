/**
 * RAG RETRIEVAL MODULE
 *
 * Vector search query abstraction.
 * Currently implements in-memory cosine similarity search.
 *
 * TODO: When Firestore vector search is enabled in the project,
 * replace the search implementation here without changing the interface.
 *
 * The interface is designed to support:
 * 1. Firestore vector search (native)
 * 2. Pinecone
 * 3. Weaviate
 * 4. pgvector
 */
import { RagQuery, RagResult } from './types';
/**
 * Retrieve relevant context using vector search
 *
 * CURRENT IMPLEMENTATION: In-memory cosine similarity
 *
 * TODO: Replace with Firestore vector search when enabled:
 * ```typescript
 * const results = await db.collection(EMBEDDINGS_COLLECTION)
 *   .findNearest({
 *     vectorField: 'embedding',
 *     queryVector: queryEmbedding,
 *     limit: topK,
 *     distanceMeasure: 'COSINE',
 *   })
 *   .where('metadata.timestamp', '>=', cutoffDate)
 *   .get();
 * ```
 *
 * @param query - RAG query parameters
 * @returns RAG result with retrieved contexts
 */
export declare function retrieve(query: RagQuery): Promise<RagResult>;
/**
 * Retrieve with stub implementation (for testing without embeddings)
 *
 * Returns empty results but validates the interface works.
 */
export declare function retrieveStub(query: RagQuery): Promise<RagResult>;
//# sourceMappingURL=retrieve.d.ts.map