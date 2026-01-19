/**
 * RAG EMBEDDING MODULE
 *
 * Embedding provider wrapper for generating text embeddings.
 * Uses OpenAI's text-embedding-3-small by default.
 */
/**
 * Embed a single text string
 *
 * @param text - Text to embed
 * @returns Embedding vector
 */
export declare function embedText(text: string): Promise<number[]>;
/**
 * Embed multiple texts in a batch
 *
 * @param texts - Array of texts to embed
 * @returns Array of embedding vectors
 */
export declare function embedBatch(texts: string[]): Promise<number[][]>;
/**
 * Compute cosine similarity between two vectors
 *
 * @param a - First vector
 * @param b - Second vector
 * @returns Similarity score (0-1)
 */
export declare function cosineSimilarity(a: number[], b: number[]): number;
/**
 * Check if embeddings are available
 */
export declare function isEmbeddingAvailable(): boolean;
//# sourceMappingURL=embed.d.ts.map