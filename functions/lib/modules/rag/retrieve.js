"use strict";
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
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.retrieve = retrieve;
exports.retrieveStub = retrieveStub;
const admin = __importStar(require("firebase-admin"));
const config_1 = require("./config");
const embed_1 = require("./embed");
/**
 * Generate cache key for a RAG query
 */
function getCacheKey(query) {
    const date = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    const keyParts = [
        query.question.slice(0, 50).replace(/[^a-zA-Z0-9]/g, '_'),
        query.region || 'all',
        date,
    ];
    return keyParts.join('_');
}
/**
 * Check cache for existing RAG result
 */
async function checkCache(cacheKey) {
    try {
        const db = admin.firestore();
        const cacheRef = db.collection(config_1.RAG_CACHE_COLLECTION).doc(cacheKey);
        const cacheDoc = await cacheRef.get();
        if (!cacheDoc.exists) {
            return null;
        }
        const cacheEntry = cacheDoc.data();
        // Check if cache is expired
        if (new Date(cacheEntry.expiresAt) < new Date()) {
            return null;
        }
        return cacheEntry.contexts;
    }
    catch (error) {
        // Cache miss on error
        console.warn('RAG cache check failed:', error);
        return null;
    }
}
/**
 * Store RAG result in cache
 */
async function storeCache(cacheKey, query, contexts) {
    try {
        const db = admin.firestore();
        const cacheRef = db.collection(config_1.RAG_CACHE_COLLECTION).doc(cacheKey);
        const now = new Date();
        const expiresAt = new Date(now.getTime() + config_1.RAG_CACHE_TTL_HOURS * 60 * 60 * 1000);
        const cacheEntry = {
            query,
            contexts,
            createdAt: now.toISOString(),
            expiresAt: expiresAt.toISOString(),
        };
        await cacheRef.set(cacheEntry);
    }
    catch (error) {
        // Don't fail on cache write error
        console.warn('RAG cache write failed:', error);
    }
}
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
async function retrieve(query) {
    const startTime = Date.now();
    // Early return if RAG is disabled
    if (!config_1.RAG_ENABLED) {
        return {
            contexts: [],
            fromCache: false,
            retrievalTimeMs: Date.now() - startTime,
        };
    }
    // Check if embeddings are available
    if (!(0, embed_1.isEmbeddingAvailable)()) {
        console.warn('RAG: Embeddings not available (OPENAI_API_KEY not set)');
        return {
            contexts: [],
            fromCache: false,
            retrievalTimeMs: Date.now() - startTime,
        };
    }
    const cacheKey = getCacheKey(query);
    // Check cache first
    const cached = await checkCache(cacheKey);
    if (cached) {
        return {
            contexts: cached,
            fromCache: true,
            cacheKey,
            retrievalTimeMs: Date.now() - startTime,
        };
    }
    const topK = query.topK || config_1.RAG_TOPK;
    const timeDays = query.timeDays || config_1.RAG_TIME_DAYS;
    // Calculate cutoff date
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - timeDays);
    const cutoffIso = cutoffDate.toISOString();
    try {
        // Embed the query
        const queryText = query.keywords
            ? `${query.question} ${query.keywords.join(' ')}`
            : query.question;
        const queryEmbedding = await (0, embed_1.embedText)(queryText);
        // Fetch candidate documents from Firestore
        // TODO: This is inefficient - replace with Firestore vector search
        const db = admin.firestore();
        let docsQuery = db
            .collection(config_1.EMBEDDINGS_COLLECTION)
            .where('metadata.timestamp', '>=', cutoffIso)
            .orderBy('metadata.timestamp', 'desc')
            .limit(500); // Cap to control cost
        // Apply region filter if specified
        if (query.region) {
            docsQuery = db
                .collection(config_1.EMBEDDINGS_COLLECTION)
                .where('metadata.region', '==', query.region)
                .where('metadata.timestamp', '>=', cutoffIso)
                .orderBy('metadata.timestamp', 'desc')
                .limit(500);
        }
        const snapshot = await docsQuery.get();
        if (snapshot.empty) {
            return {
                contexts: [],
                fromCache: false,
                cacheKey,
                retrievalTimeMs: Date.now() - startTime,
            };
        }
        // Compute similarities (in-memory - TODO: replace with vector search)
        const candidates = [];
        for (const doc of snapshot.docs) {
            const data = doc.data();
            if (!data.embedding || data.embedding.length === 0) {
                continue;
            }
            const similarity = (0, embed_1.cosineSimilarity)(queryEmbedding, data.embedding);
            if (similarity >= config_1.RAG_MIN_SIMILARITY) {
                candidates.push({
                    id: doc.id,
                    text: data.text,
                    score: similarity,
                    metadata: data.metadata,
                });
            }
        }
        // Sort by similarity and take topK
        candidates.sort((a, b) => b.score - a.score);
        const results = candidates.slice(0, topK);
        // Store in cache
        await storeCache(cacheKey, query, results);
        return {
            contexts: results,
            fromCache: false,
            cacheKey,
            retrievalTimeMs: Date.now() - startTime,
        };
    }
    catch (error) {
        console.error('RAG retrieval error:', error);
        return {
            contexts: [],
            fromCache: false,
            cacheKey,
            retrievalTimeMs: Date.now() - startTime,
        };
    }
}
/**
 * Retrieve with stub implementation (for testing without embeddings)
 *
 * Returns empty results but validates the interface works.
 */
async function retrieveStub(query) {
    const startTime = Date.now();
    // Simulate retrieval delay
    await new Promise((resolve) => setTimeout(resolve, 50));
    return {
        contexts: [],
        fromCache: false,
        retrievalTimeMs: Date.now() - startTime,
    };
}
//# sourceMappingURL=retrieve.js.map