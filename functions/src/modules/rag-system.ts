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

import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import {
  getDb,
  handleCors,
  getAxios,
  getCheerio,
  sleep
} from '../utils';

// Secrets
const OPENAI_API_KEY = defineSecret('OPENAI_API_KEY');
const PINECONE_API_KEY = defineSecret('PINECONE_API_KEY');

// Pinecone configuration
const PINECONE_INDEX_NAME = 'aie-intelligence';
const PINECONE_ENVIRONMENT = 'us-east-1'; // Free tier region
const EMBEDDING_MODEL = 'text-embedding-3-small';
const EMBEDDING_DIMENSIONS = 1536;

// ============================================================
// TYPES
// ============================================================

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
    entities: string;  // JSON string (Pinecone metadata limitations)
    topics: string;    // JSON string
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

// ============================================================
// PINECONE CLIENT
// ============================================================

class PineconeClient {
  private apiKey: string;
  private indexHost: string | null = null;
  private axios: any;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
    this.axios = getAxios();
  }

  /**
   * Get the index host URL from Pinecone
   */
  async getIndexHost(): Promise<string> {
    if (this.indexHost) return this.indexHost;

    try {
      // List indexes to find our index
      const response = await this.axios.get(
        'https://api.pinecone.io/indexes',
        {
          headers: {
            'Api-Key': this.apiKey,
            'Content-Type': 'application/json'
          }
        }
      );

      const indexes = response.data.indexes || [];
      const ourIndex = indexes.find((idx: any) => idx.name === PINECONE_INDEX_NAME);

      if (ourIndex && ourIndex.host) {
        this.indexHost = `https://${ourIndex.host}`;
        return this.indexHost;
      }

      throw new Error(`Index ${PINECONE_INDEX_NAME} not found`);
    } catch (error) {
      logger.error('Failed to get Pinecone index host:', error);
      throw error;
    }
  }

  /**
   * Create index if it doesn't exist
   */
  async createIndexIfNotExists(): Promise<boolean> {
    try {
      const response = await this.axios.get(
        'https://api.pinecone.io/indexes',
        {
          headers: {
            'Api-Key': this.apiKey,
            'Content-Type': 'application/json'
          }
        }
      );

      const indexes = response.data.indexes || [];
      const exists = indexes.some((idx: any) => idx.name === PINECONE_INDEX_NAME);

      if (exists) {
        logger.info(`Index ${PINECONE_INDEX_NAME} already exists`);
        return true;
      }

      // Create the index
      logger.info(`Creating Pinecone index: ${PINECONE_INDEX_NAME}`);
      
      await this.axios.post(
        'https://api.pinecone.io/indexes',
        {
          name: PINECONE_INDEX_NAME,
          dimension: EMBEDDING_DIMENSIONS,
          metric: 'cosine',
          spec: {
            serverless: {
              cloud: 'aws',
              region: PINECONE_ENVIRONMENT
            }
          }
        },
        {
          headers: {
            'Api-Key': this.apiKey,
            'Content-Type': 'application/json'
          }
        }
      );

      // Wait for index to be ready
      logger.info('Waiting for index to be ready...');
      await sleep(30000); // 30 seconds

      return true;
    } catch (error) {
      logger.error('Failed to create Pinecone index:', error);
      throw error;
    }
  }

  /**
   * Upsert vectors to Pinecone
   */
  async upsert(vectors: VectorRecord[], namespace: string = 'default'): Promise<number> {
    const host = await this.getIndexHost();

    try {
      // Pinecone has a limit of 100 vectors per upsert
      const batchSize = 100;
      let upserted = 0;

      for (let i = 0; i < vectors.length; i += batchSize) {
        const batch = vectors.slice(i, i + batchSize);
        
        await this.axios.post(
          `${host}/vectors/upsert`,
          {
            vectors: batch,
            namespace
          },
          {
            headers: {
              'Api-Key': this.apiKey,
              'Content-Type': 'application/json'
            }
          }
        );

        upserted += batch.length;
        logger.info(`Upserted ${upserted}/${vectors.length} vectors`);
        
        if (i + batchSize < vectors.length) {
          await sleep(500); // Rate limiting
        }
      }

      return upserted;
    } catch (error) {
      logger.error('Pinecone upsert error:', error);
      throw error;
    }
  }

  /**
   * Query vectors by similarity
   */
  async query(
    vector: number[],
    topK: number = 20,
    namespace: string = 'default',
    filter?: Record<string, any>
  ): Promise<RetrievedChunk[]> {
    const host = await this.getIndexHost();

    try {
      const queryBody: any = {
        vector,
        topK,
        namespace,
        includeMetadata: true
      };

      if (filter) {
        queryBody.filter = filter;
      }

      const response = await this.axios.post(
        `${host}/query`,
        queryBody,
        {
          headers: {
            'Api-Key': this.apiKey,
            'Content-Type': 'application/json'
          }
        }
      );

      const matches = response.data.matches || [];

      return matches.map((match: any) => ({
        id: match.id,
        score: match.score,
        text: match.metadata?.text || '',
        source: match.metadata?.source || '',
        sourceReliability: match.metadata?.sourceReliability || 0,
        title: match.metadata?.title || '',
        url: match.metadata?.url || '',
        publishedDate: match.metadata?.publishedDate || '',
        region: match.metadata?.region || '',
        section: match.metadata?.section || '',
        entities: JSON.parse(match.metadata?.entities || '[]'),
        topics: JSON.parse(match.metadata?.topics || '[]')
      }));
    } catch (error) {
      logger.error('Pinecone query error:', error);
      throw error;
    }
  }

  /**
   * Delete vectors by filter
   */
  async deleteByFilter(filter: Record<string, any>, namespace: string = 'default'): Promise<void> {
    const host = await this.getIndexHost();

    try {
      await this.axios.post(
        `${host}/vectors/delete`,
        {
          filter,
          namespace
        },
        {
          headers: {
            'Api-Key': this.apiKey,
            'Content-Type': 'application/json'
          }
        }
      );
    } catch (error) {
      logger.error('Pinecone delete error:', error);
      throw error;
    }
  }

  /**
   * Get index stats
   */
  async getStats(): Promise<any> {
    const host = await this.getIndexHost();

    try {
      const response = await this.axios.get(
        `${host}/describe_index_stats`,
        {
          headers: {
            'Api-Key': this.apiKey,
            'Content-Type': 'application/json'
          }
        }
      );

      return response.data;
    } catch (error) {
      logger.error('Pinecone stats error:', error);
      throw error;
    }
  }
}

// ============================================================
// OPENAI EMBEDDINGS
// ============================================================

/**
 * Generate embeddings for text using OpenAI
 */
async function generateEmbedding(text: string, openaiKey: string): Promise<number[]> {
  const axios = getAxios();

  try {
    const response = await axios.post(
      'https://api.openai.com/v1/embeddings',
      {
        model: EMBEDDING_MODEL,
        input: text.substring(0, 8000) // Max input length
      },
      {
        headers: {
          'Authorization': `Bearer ${openaiKey}`,
          'Content-Type': 'application/json'
        }
      }
    );

    return response.data.data[0].embedding;
  } catch (error) {
    logger.error('OpenAI embedding error:', error);
    throw error;
  }
}

/**
 * Generate embeddings for multiple texts (batched)
 */
async function generateEmbeddings(texts: string[], openaiKey: string): Promise<number[][]> {
  const axios = getAxios();

  try {
    // OpenAI allows up to 2048 inputs per batch
    const batchSize = 100;
    const allEmbeddings: number[][] = [];

    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize).map(t => t.substring(0, 8000));
      
      const response = await axios.post(
        'https://api.openai.com/v1/embeddings',
        {
          model: EMBEDDING_MODEL,
          input: batch
        },
        {
          headers: {
            'Authorization': `Bearer ${openaiKey}`,
            'Content-Type': 'application/json'
          }
        }
      );

      const embeddings = response.data.data
        .sort((a: any, b: any) => a.index - b.index)
        .map((d: any) => d.embedding);

      allEmbeddings.push(...embeddings);
      
      logger.info(`Generated embeddings ${allEmbeddings.length}/${texts.length}`);
      
      if (i + batchSize < texts.length) {
        await sleep(500); // Rate limiting
      }
    }

    return allEmbeddings;
  } catch (error) {
    logger.error('OpenAI batch embedding error:', error);
    throw error;
  }
}

// ============================================================
// TEXT PROCESSING
// ============================================================

/**
 * Chunk text into sections for embedding
 */
function chunkText(text: string, maxChunkSize: number = 500): { section: string; text: string }[] {
  const chunks: { section: string; text: string }[] = [];
  
  // Try to split by headers first
  const headerPattern = /\n##\s*(.+?)\n/g;
  const sections: { title: string; content: string }[] = [];
  
  let lastIndex = 0;
  let match;
  let currentTitle = 'Introduction';
  
  while ((match = headerPattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const content = text.slice(lastIndex, match.index).trim();
      if (content.length > 100) {
        sections.push({ title: currentTitle, content });
      }
    }
    currentTitle = match[1].trim();
    lastIndex = match.index + match[0].length;
  }
  
  // Add remaining content
  if (lastIndex < text.length) {
    const content = text.slice(lastIndex).trim();
    if (content.length > 100) {
      sections.push({ title: currentTitle, content });
    }
  }
  
  // If no headers found, split by paragraphs
  if (sections.length === 0) {
    sections.push({ title: 'Content', content: text });
  }
  
  // Now chunk each section
  for (const section of sections) {
    const words = section.content.split(/\s+/);
    
    if (words.length <= maxChunkSize) {
      chunks.push({ section: section.title, text: section.content });
    } else {
      // Split into smaller chunks
      let currentChunk: string[] = [];
      let chunkNum = 1;
      
      for (const word of words) {
        currentChunk.push(word);
        
        if (currentChunk.length >= maxChunkSize) {
          chunks.push({
            section: `${section.title} (Part ${chunkNum})`,
            text: currentChunk.join(' ')
          });
          currentChunk = [];
          chunkNum++;
        }
      }
      
      if (currentChunk.length > 50) {
        chunks.push({
          section: `${section.title} (Part ${chunkNum})`,
          text: currentChunk.join(' ')
        });
      }
    }
  }
  
  return chunks;
}

/**
 * Extract key entities from text
 */
function extractEntities(text: string): string[] {
  const entities: string[] = [];
  const textLower = text.toLowerCase();
  
  const knownEntities = [
    // Russia
    'Putin', 'Patrushev', 'Shoigu', 'Gerasimov', 'Kadyrov', 'Prigozhin', 'Medvedev',
    'Lavrov', 'Peskov', 'Bortnikov', 'Mishustin', 'Nabiullina', 'Belousov', 'Surovikin',
    'FSB', 'GRU', 'Wagner', 'Kremlin', 'Rosgvardia',
    // Ukraine
    'Zelensky', 'Syrsky', 'Zaluzhny', 'Budanov', 'Yermak', 'Umerov',
    // Iran
    'Khamenei', 'Raisi', 'IRGC', 'Quds',
    // China
    'Xi Jinping', 'PLA', 'CCP',
    // Israel/Gaza
    'Netanyahu', 'IDF', 'Hamas', 'Hezbollah', 'Sinwar', 'Gallant',
    // Locations
    'Crimea', 'Donbas', 'Kharkiv', 'Bakhmut', 'Avdiivka', 'Kursk', 'Kherson',
    'Tehran', 'Damascus', 'Beirut', 'Gaza', 'Rafah'
  ];
  
  for (const entity of knownEntities) {
    if (textLower.includes(entity.toLowerCase())) {
      entities.push(entity);
    }
  }
  
  return [...new Set(entities)];
}

/**
 * Detect topics from text
 */
function detectTopics(text: string): string[] {
  const topics: string[] = [];
  const textLower = text.toLowerCase();
  
  const topicKeywords: Record<string, string[]> = {
    'military_operations': ['offensive', 'attack', 'assault', 'advance', 'retreat', 'captured', 'liberated'],
    'casualties': ['casualties', 'losses', 'killed', 'wounded', 'attrition', 'KIA'],
    'equipment': ['tanks', 'artillery', 'drones', 'missiles', 'ammunition', 'weapons', 'HIMARS', 'F-16'],
    'mobilization': ['mobilization', 'conscription', 'recruitment', 'reserves', 'draft'],
    'politics': ['election', 'parliament', 'legislation', 'political', 'opposition', 'government'],
    'diplomacy': ['negotiations', 'talks', 'summit', 'diplomatic', 'ceasefire', 'peace'],
    'sanctions': ['sanctions', 'embargo', 'restrictions', 'frozen assets'],
    'economy': ['economic', 'budget', 'inflation', 'currency', 'trade', 'GDP'],
    'nuclear': ['nuclear', 'atomic', 'warhead', 'enrichment', 'IAEA'],
    'intelligence': ['intelligence', 'espionage', 'spy', 'covert'],
    'leadership': ['leadership', 'succession', 'power struggle', 'faction', 'purge'],
    'logistics': ['logistics', 'supply', 'ammunition', 'fuel', 'railway'],
    'air_defense': ['air defense', 'S-300', 'S-400', 'Patriot', 'NASAMS', 'intercepted'],
    'naval': ['navy', 'fleet', 'Black Sea', 'ship', 'submarine']
  };
  
  for (const [topic, keywords] of Object.entries(topicKeywords)) {
    for (const keyword of keywords) {
      if (textLower.includes(keyword.toLowerCase())) {
        topics.push(topic);
        break;
      }
    }
  }
  
  return [...new Set(topics)];
}

// ============================================================
// DOCUMENT PROCESSING PIPELINE
// ============================================================

/**
 * Process a document into chunks ready for embedding
 */
function processDocument(
  fullText: string,
  metadata: {
    source: string;
    sourceReliability: number;
    title: string;
    url: string;
    publishedDate: string;
    region: string;
  }
): DocumentChunk[] {
  const chunks = chunkText(fullText, 500);
  
  return chunks.map((chunk, index) => ({
    id: `${metadata.source}-${metadata.publishedDate}-${index}`.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
    text: chunk.text,
    source: metadata.source,
    sourceReliability: metadata.sourceReliability,
    title: metadata.title,
    url: metadata.url,
    publishedDate: metadata.publishedDate,
    region: metadata.region,
    section: chunk.section,
    chunkIndex: index,
    wordCount: chunk.text.split(/\s+/).length,
    entities: extractEntities(chunk.text),
    topics: detectTopics(chunk.text)
  }));
}

/**
 * Convert document chunks to Pinecone vectors
 */
async function chunksToVectors(
  chunks: DocumentChunk[],
  openaiKey: string
): Promise<VectorRecord[]> {
  // Generate embeddings for all chunks
  const texts = chunks.map(c => c.text);
  const embeddings = await generateEmbeddings(texts, openaiKey);
  
  // Create vector records
  return chunks.map((chunk, i) => ({
    id: chunk.id,
    values: embeddings[i],
    metadata: {
      text: chunk.text.substring(0, 30000), // Pinecone metadata limit
      source: chunk.source,
      sourceReliability: chunk.sourceReliability,
      title: chunk.title,
      url: chunk.url,
      publishedDate: chunk.publishedDate,
      region: chunk.region,
      section: chunk.section,
      entities: JSON.stringify(chunk.entities),
      topics: JSON.stringify(chunk.topics)
    }
  }));
}

// ============================================================
// RAG RETRIEVAL
// ============================================================

/**
 * Query the RAG system for relevant chunks
 */
async function queryRAG(
  question: string,
  region: string,
  topK: number = 20,
  openaiKey: string,
  pineconeKey: string
): Promise<RAGQueryResult> {
  const startTime = Date.now();
  
  // Generate embedding for the question
  const queryEmbedding = await generateEmbedding(question, openaiKey);
  
  // Query Pinecone
  const pinecone = new PineconeClient(pineconeKey);
  
  // Filter by region if specified
  const filter = region ? { region: { $eq: region } } : undefined;
  
  const chunks = await pinecone.query(queryEmbedding, topK, 'default', filter);
  
  return {
    query: question,
    chunks,
    totalFound: chunks.length,
    queryTimeMs: Date.now() - startTime
  };
}

/**
 * Format RAG results for prompt injection
 */
function formatRAGResultsForPrompt(results: RAGQueryResult): string {
  if (results.chunks.length === 0) {
    return 'No relevant historical intelligence found.';
  }
  
  const sections: string[] = [];
  
  // Group by source
  const bySource: Record<string, RetrievedChunk[]> = {};
  for (const chunk of results.chunks) {
    if (!bySource[chunk.source]) {
      bySource[chunk.source] = [];
    }
    bySource[chunk.source].push(chunk);
  }
  
  // Format each source's chunks
  for (const [source, chunks] of Object.entries(bySource)) {
    // Sort by date descending
    chunks.sort((a, b) => new Date(b.publishedDate).getTime() - new Date(a.publishedDate).getTime());
    
    sections.push(`\n📚 ${source} (${chunks.length} relevant sections)`);
    
    for (const chunk of chunks.slice(0, 5)) { // Max 5 per source
      const relevanceScore = Math.round(chunk.score * 100);
      sections.push(`\n[${chunk.publishedDate}] ${chunk.title} - ${chunk.section} (${relevanceScore}% relevant)`);
      sections.push(chunk.text.substring(0, 800) + (chunk.text.length > 800 ? '...' : ''));
      
      if (chunk.entities.length > 0) {
        sections.push(`Entities: ${chunk.entities.slice(0, 8).join(', ')}`);
      }
    }
    
    sections.push('---');
  }
  
  return sections.join('\n');
}

// ============================================================
// CLOUD FUNCTIONS
// ============================================================

/**
 * Initialize Pinecone index
 */
export const initializeRAG = onRequest(
  { 
    cors: true, 
    timeoutSeconds: 120,
    secrets: [PINECONE_API_KEY]
  },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const pinecone = new PineconeClient(PINECONE_API_KEY.value());
      await pinecone.createIndexIfNotExists();
      
      const stats = await pinecone.getStats();
      
      res.json({
        ok: true,
        message: 'RAG system initialized',
        index: PINECONE_INDEX_NAME,
        stats
      });
      
    } catch (error: any) {
      logger.error('Initialize RAG error:', error);
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

/**
 * Get RAG index stats
 */
export const getRAGStats = onRequest(
  { 
    cors: true, 
    timeoutSeconds: 30,
    secrets: [PINECONE_API_KEY]
  },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const pinecone = new PineconeClient(PINECONE_API_KEY.value());
      const stats = await pinecone.getStats();
      
      res.json({
        ok: true,
        index: PINECONE_INDEX_NAME,
        stats
      });
      
    } catch (error: any) {
      logger.error('Get RAG stats error:', error);
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

/**
 * Ingest a single document into RAG
 */
export const ingestDocument = onRequest(
  { 
    cors: true, 
    timeoutSeconds: 300,
    memory: '1GiB',
    secrets: [OPENAI_API_KEY, PINECONE_API_KEY]
  },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const { fullText, source, sourceReliability, title, url, publishedDate, region } = req.body;
      
      if (!fullText || !source || !title || !region) {
        res.status(400).json({ error: 'Missing required fields: fullText, source, title, region' });
        return;
      }
      
      // Process document into chunks
      const chunks = processDocument(fullText, {
        source,
        sourceReliability: sourceReliability || 0.8,
        title,
        url: url || '',
        publishedDate: publishedDate || new Date().toISOString().split('T')[0],
        region
      });
      
      logger.info(`Processing ${chunks.length} chunks from ${source}: ${title}`);
      
      // Generate embeddings and convert to vectors
      const vectors = await chunksToVectors(chunks, OPENAI_API_KEY.value());
      
      // Upsert to Pinecone
      const pinecone = new PineconeClient(PINECONE_API_KEY.value());
      const upserted = await pinecone.upsert(vectors);
      
      // Track in Firebase
      const db = getDb();
      await db.ref(`rag/ingested/${region}/${chunks[0].id}`).set({
        source,
        title,
        url,
        publishedDate,
        chunkCount: chunks.length,
        ingestedAt: Date.now()
      });
      
      res.json({
        ok: true,
        source,
        title,
        chunksCreated: chunks.length,
        vectorsUpserted: upserted
      });
      
    } catch (error: any) {
      logger.error('Ingest document error:', error);
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

/**
 * Query RAG for relevant intelligence
 */
export const queryRAGEndpoint = onRequest(
  { 
    cors: true, 
    timeoutSeconds: 60,
    secrets: [OPENAI_API_KEY, PINECONE_API_KEY]
  },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const question = (req.query.question || req.body?.question) as string;
      const region = (req.query.region || req.body?.region) as string;
      const topK = parseInt(req.query.topK as string) || 20;
      
      if (!question) {
        res.status(400).json({ error: 'question parameter required' });
        return;
      }
      
      const results = await queryRAG(
        question,
        region,
        topK,
        OPENAI_API_KEY.value(),
        PINECONE_API_KEY.value()
      );
      
      res.json({
        ok: true,
        ...results
      });
      
    } catch (error: any) {
      logger.error('Query RAG error:', error);
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

// ============================================================
// EXPORTS FOR ASSESSMENT INTEGRATION
// ============================================================

export {
  PineconeClient,
  generateEmbedding,
  generateEmbeddings,
  processDocument,
  chunksToVectors,
  queryRAG,
  formatRAGResultsForPrompt,
  chunkText,
  extractEntities,
  detectTopics
};
