/**
 * RAG (Retrieval Augmented Generation) System
 *
 * Full vector-based retrieval system for historical intelligence:
 * - Pinecone vector database for similarity search
 * - OpenAI embeddings for text vectorization
 * - Historical document ingestion pipeline
 * - Smart retrieval for deep assessments
 *
 * Architecture:
 * 1. Ingest historical reports (ISW, RUSI, etc.)
 * 2. Chunk into ~500 word sections
 * 3. Generate embeddings via OpenAI
 * 4. Store in Pinecone with metadata
 * 5. Query by question similarity for assessments
 */
export interface DocumentChunk {
    id: string;
    text: string;
    source: string;
    sourceReliability: number;
    title: string;
    url: string;
    publishedDate: string;
    region: string;
    section: string;
    chunkIndex: number;
    wordCount: number;
    entities: string[];
    topics: string[];
}
export interface VectorRecord {
    id: string;
    values: number[];
    metadata: {
        text: string;
        source: string;
        sourceReliability: number;
        title: string;
        url: string;
        publishedDate: string;
        region: string;
        section: string;
        entities: string;
        topics: string;
    };
}
export interface RetrievedChunk {
    id: string;
    score: number;
    text: string;
    source: string;
    sourceReliability: number;
    title: string;
    url: string;
    publishedDate: string;
    region: string;
    section: string;
    entities: string[];
    topics: string[];
}
export interface RAGQueryResult {
    query: string;
    chunks: RetrievedChunk[];
    totalFound: number;
    queryTimeMs: number;
}
declare class PineconeClient {
    private apiKey;
    private indexHost;
    private axios;
    constructor(apiKey: string);
    /**
     * Get the index host URL from Pinecone
     */
    getIndexHost(): Promise<string>;
    /**
     * Create index if it doesn't exist
     */
    createIndexIfNotExists(): Promise<boolean>;
    /**
     * Upsert vectors to Pinecone
     */
    upsert(vectors: VectorRecord[], namespace?: string): Promise<number>;
    /**
     * Query vectors by similarity
     */
    query(vector: number[], topK?: number, namespace?: string, filter?: Record<string, any>): Promise<RetrievedChunk[]>;
    /**
     * Delete vectors by filter
     */
    deleteByFilter(filter: Record<string, any>, namespace?: string): Promise<void>;
    /**
     * Get index stats
     */
    getStats(): Promise<any>;
}
/**
 * Generate embeddings for text using OpenAI
 */
declare function generateEmbedding(text: string, openaiKey: string): Promise<number[]>;
/**
 * Generate embeddings for multiple texts (batched)
 */
declare function generateEmbeddings(texts: string[], openaiKey: string): Promise<number[][]>;
/**
 * Chunk text into sections for embedding
 */
declare function chunkText(text: string, maxChunkSize?: number): {
    section: string;
    text: string;
}[];
/**
 * Extract key entities from text
 */
declare function extractEntities(text: string): string[];
/**
 * Detect topics from text
 */
declare function detectTopics(text: string): string[];
/**
 * Process a document into chunks ready for embedding
 */
declare function processDocument(fullText: string, metadata: {
    source: string;
    sourceReliability: number;
    title: string;
    url: string;
    publishedDate: string;
    region: string;
}): DocumentChunk[];
/**
 * Convert document chunks to Pinecone vectors
 */
declare function chunksToVectors(chunks: DocumentChunk[], openaiKey: string): Promise<VectorRecord[]>;
/**
 * Query the RAG system for relevant chunks
 */
declare function queryRAG(question: string, region: string, topK: number, openaiKey: string, pineconeKey: string): Promise<RAGQueryResult>;
/**
 * Format RAG results for prompt injection
 */
declare function formatRAGResultsForPrompt(results: RAGQueryResult): string;
/**
 * Initialize Pinecone index
 */
export declare const initializeRAG: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get RAG index stats
 */
export declare const getRAGStats: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Ingest a single document into RAG
 */
export declare const ingestDocument: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Query RAG for relevant intelligence
 */
export declare const queryRAGEndpoint: import("firebase-functions/v2/https").HttpsFunction;
export { PineconeClient, generateEmbedding, generateEmbeddings, processDocument, chunksToVectors, queryRAG, formatRAGResultsForPrompt, chunkText, extractEntities, detectTopics };
//# sourceMappingURL=rag-system.d.ts.map