"use strict";
/**
 * RAG EMBEDDING MODULE
 *
 * Embedding provider wrapper for generating text embeddings.
 * Uses OpenAI's text-embedding-3-small by default.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.embedText = embedText;
exports.embedBatch = embedBatch;
exports.cosineSimilarity = cosineSimilarity;
exports.isEmbeddingAvailable = isEmbeddingAvailable;
const config_1 = require("./config");
/**
 * OpenAI API key for embeddings
 * Could also use Google's text embeddings if preferred
 */
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
/**
 * Embed a single text string
 *
 * @param text - Text to embed
 * @returns Embedding vector
 */
async function embedText(text) {
    if (!OPENAI_API_KEY) {
        throw new Error('OPENAI_API_KEY not set for embeddings');
    }
    // Truncate text to avoid token limits (~8191 tokens max)
    const truncatedText = text.slice(0, 8000);
    const response = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
            model: config_1.RAG_EMBEDDING_MODEL,
            input: truncatedText,
            dimensions: config_1.RAG_EMBEDDING_DIMENSIONS,
        }),
    });
    if (!response.ok) {
        const error = await response.text();
        throw new Error(`OpenAI embedding error: ${response.status} - ${error}`);
    }
    const data = await response.json();
    return data.data[0].embedding;
}
/**
 * Embed multiple texts in a batch
 *
 * @param texts - Array of texts to embed
 * @returns Array of embedding vectors
 */
async function embedBatch(texts) {
    if (!OPENAI_API_KEY) {
        throw new Error('OPENAI_API_KEY not set for embeddings');
    }
    if (texts.length === 0) {
        return [];
    }
    // Truncate each text
    const truncatedTexts = texts.map((t) => t.slice(0, 8000));
    const response = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
            model: config_1.RAG_EMBEDDING_MODEL,
            input: truncatedTexts,
            dimensions: config_1.RAG_EMBEDDING_DIMENSIONS,
        }),
    });
    if (!response.ok) {
        const error = await response.text();
        throw new Error(`OpenAI embedding error: ${response.status} - ${error}`);
    }
    const data = await response.json();
    // Sort by index to maintain order
    const sorted = data.data.sort((a, b) => a.index - b.index);
    return sorted.map((item) => item.embedding);
}
/**
 * Compute cosine similarity between two vectors
 *
 * @param a - First vector
 * @param b - Second vector
 * @returns Similarity score (0-1)
 */
function cosineSimilarity(a, b) {
    if (a.length !== b.length) {
        throw new Error('Vectors must have same length');
    }
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < a.length; i++) {
        dotProduct += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    const magnitude = Math.sqrt(normA) * Math.sqrt(normB);
    if (magnitude === 0)
        return 0;
    return dotProduct / magnitude;
}
/**
 * Check if embeddings are available
 */
function isEmbeddingAvailable() {
    return !!OPENAI_API_KEY;
}
//# sourceMappingURL=embed.js.map