/**
 * Intel Classifier Module
 * 
 * Transforms raw scraped articles into structured IntelPackets
 * with automatic classification using GPT-4o-mini.
 * 
 * Flow:
 * 1. Raw article comes in from scraper
 * 2. Classifier determines type, tags, entities, confidence
 * 3. IntelPacket is stored to Firestore with full metadata
 * 4. Optionally embedded to Pinecone for RAG retrieval
 */

import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';
import { 
  getSourceById, 
  getTierReliability, 
  SourceConfig 
} from './sourceRegistry';

// ============================================================================
// TYPES
// ============================================================================

export type IntelType = 
  | 'analysis'      // Strategic/analytical pieces
  | 'event'         // Breaking news, incidents
  | 'economic'      // Economic indicators, sanctions, trade
  | 'military'      // Force movements, exercises, acquisitions
  | 'political'     // Elections, policy changes, diplomatic
  | 'humanitarian'  // Refugees, casualties, aid
  | 'security'      // Terrorism, crime, internal security
  | 'unknown';

export interface RawArticle {
  id: string;
  region: string;
  sourceId: string;
  title: string;
  url: string;
  date: string;          // ISO timestamp
  text: string;
  scrapedAt: string;     // ISO timestamp
}

export interface IntelPacket {
  id: string;
  region: string;
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  tier: number;
  reliability: number;
  
  // Content
  title: string;
  text: string;
  date: string;
  
  // Classification
  type: IntelType;
  tags: string[];
  entities: {
    countries: string[];
    organizations: string[];
    persons: string[];
  };
  confidence: number;    // 0-1, classifier confidence
  
  // Lifecycle
  scrapedAt: string;
  classifiedAt: string;
  expiresAt: string;     // Based on tier max age
  
  // Optional enrichment
  summary?: string;
  sentiment?: 'positive' | 'negative' | 'neutral' | 'mixed';
  urgency?: 'low' | 'medium' | 'high' | 'critical';
}

export interface ClassificationResult {
  type: IntelType;
  tags: string[];
  entities: {
    countries: string[];
    organizations: string[];
    persons: string[];
  };
  confidence: number;
  summary: string;
  sentiment: 'positive' | 'negative' | 'neutral' | 'mixed';
  urgency: 'low' | 'medium' | 'high' | 'critical';
}

// ============================================================================
// CLASSIFIER
// ============================================================================

/**
 * Classify a raw article using GPT-4o-mini
 */
export async function classifyArticle(
  raw: RawArticle
): Promise<ClassificationResult> {
  const OpenAI = require('openai');
  const openai = new OpenAI();
  
  // Truncate text to save tokens
  const truncatedText = raw.text.slice(0, 2000);
  
  const prompt = `Classify this article for a geopolitical intelligence system.

REGION: ${raw.region}
SOURCE: ${raw.sourceId}
TITLE: ${raw.title}
DATE: ${raw.date}

TEXT:
${truncatedText}

TASK: Analyze and classify this article.

Return ONLY valid JSON:
{
  "type": "analysis|event|economic|military|political|humanitarian|security|unknown",
  "tags": ["up to 6 short descriptive tags like 'ceasefire', 'election', 'sanctions', 'airstrike'"],
  "entities": {
    "countries": ["country names mentioned"],
    "organizations": ["org names like NATO, Hamas, Wagner"],
    "persons": ["key persons mentioned"]
  },
  "confidence": 0.0-1.0,
  "summary": "1-2 sentence summary of key intel value",
  "sentiment": "positive|negative|neutral|mixed",
  "urgency": "low|medium|high|critical"
}`;

  try {
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      messages: [
        { 
          role: 'system', 
          content: 'You are a precise intelligence classifier. Output only valid JSON. Be specific with tags and entities. Assess urgency based on time-sensitivity and impact.' 
        },
        { role: 'user', content: prompt }
      ],
      temperature: 0.3,
      max_tokens: 500
    });
    
    const parsed = JSON.parse(completion.choices[0].message.content);
    
    return {
      type: parsed.type || 'unknown',
      tags: parsed.tags || [],
      entities: {
        countries: parsed.entities?.countries || [],
        organizations: parsed.entities?.organizations || [],
        persons: parsed.entities?.persons || []
      },
      confidence: parsed.confidence || 0.5,
      summary: parsed.summary || '',
      sentiment: parsed.sentiment || 'neutral',
      urgency: parsed.urgency || 'low'
    };
    
  } catch (error: any) {
    logger.error('Classification error:', error);
    
    // Return default classification on error
    return {
      type: 'unknown',
      tags: [],
      entities: { countries: [], organizations: [], persons: [] },
      confidence: 0.1,
      summary: '',
      sentiment: 'neutral',
      urgency: 'low'
    };
  }
}

/**
 * Calculate expiration time based on source tier
 */
function calculateExpiration(tier: number): string {
  const maxAgeHours: Record<number, number> = {
    1: 168,  // 1 week
    2: 72,   // 3 days
    3: 336,  // 2 weeks
    4: 24    // 1 day
  };
  
  const hours = maxAgeHours[tier] || 168;
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);
  return expiresAt.toISOString();
}

/**
 * Transform raw article into classified IntelPacket
 */
export async function createIntelPacket(
  raw: RawArticle
): Promise<IntelPacket> {
  // Get source info
  const source = getSourceById(raw.sourceId);
  const tier = source?.tier || 2;
  const reliability = getTierReliability(tier as 1 | 2 | 3 | 4);
  
  // Classify the article
  const classification = await classifyArticle(raw);
  
  // Build the packet
  const packet: IntelPacket = {
    id: raw.id,
    region: raw.region,
    sourceId: raw.sourceId,
    sourceName: source?.name || raw.sourceId,
    sourceUrl: raw.url,
    tier,
    reliability,
    
    title: raw.title,
    text: raw.text,
    date: raw.date,
    
    type: classification.type,
    tags: classification.tags,
    entities: classification.entities,
    confidence: classification.confidence,
    
    scrapedAt: raw.scrapedAt,
    classifiedAt: new Date().toISOString(),
    expiresAt: calculateExpiration(tier),
    
    summary: classification.summary,
    sentiment: classification.sentiment,
    urgency: classification.urgency
  };
  
  return packet;
}

// ============================================================================
// STORAGE
// ============================================================================

/**
 * Store IntelPacket to Firestore
 */
export async function storeIntelPacket(
  packet: IntelPacket,
  db: FirebaseFirestore.Firestore
): Promise<void> {
  // Store in region-specific subcollection
  await db
    .collection('intel')
    .doc(packet.region)
    .collection('packets')
    .doc(packet.id)
    .set(packet);
  
  logger.info(`Stored intel packet: ${packet.id} (${packet.type}) for ${packet.region}`);
}

/**
 * Batch store multiple packets
 */
export async function storeIntelPacketsBatch(
  packets: IntelPacket[],
  db: FirebaseFirestore.Firestore
): Promise<{ success: number; failed: number }> {
  let success = 0;
  let failed = 0;
  
  // Firestore batch limit is 500
  const batchSize = 400;
  
  for (let i = 0; i < packets.length; i += batchSize) {
    const batch = db.batch();
    const chunk = packets.slice(i, i + batchSize);
    
    for (const packet of chunk) {
      const ref = db
        .collection('intel')
        .doc(packet.region)
        .collection('packets')
        .doc(packet.id);
      batch.set(ref, packet);
    }
    
    try {
      await batch.commit();
      success += chunk.length;
    } catch (error: any) {
      logger.error('Batch store error:', error);
      failed += chunk.length;
    }
  }
  
  return { success, failed };
}

// ============================================================================
// RETRIEVAL
// ============================================================================

/**
 * Get recent intel packets for a region
 */
export async function getRecentIntel(
  region: string,
  db: FirebaseFirestore.Firestore,
  options: {
    limit?: number;
    type?: IntelType;
    minTier?: number;
    since?: string;
    tags?: string[];
  } = {}
): Promise<IntelPacket[]> {
  const { limit = 20, type, minTier, since, tags } = options;
  
  let query: FirebaseFirestore.Query = db
    .collection('intel')
    .doc(region)
    .collection('packets')
    .orderBy('date', 'desc');
  
  if (type) {
    query = query.where('type', '==', type);
  }
  
  if (minTier) {
    query = query.where('tier', '<=', minTier);
  }
  
  if (since) {
    query = query.where('date', '>=', since);
  }
  
  query = query.limit(limit);
  
  const snapshot = await query.get();
  const packets: IntelPacket[] = [];
  
  snapshot.forEach(doc => {
    const packet = doc.data() as IntelPacket;
    
    // Filter by tags if specified (Firestore can't do array-contains-any with other filters easily)
    if (tags && tags.length > 0) {
      const hasTag = tags.some(t => packet.tags.includes(t));
      if (!hasTag) return;
    }
    
    packets.push(packet);
  });
  
  return packets;
}

/**
 * Get intel packets by entity (country/org/person)
 */
export async function getIntelByEntity(
  region: string,
  entityType: 'countries' | 'organizations' | 'persons',
  entityName: string,
  db: FirebaseFirestore.Firestore,
  limit: number = 20
): Promise<IntelPacket[]> {
  const snapshot = await db
    .collection('intel')
    .doc(region)
    .collection('packets')
    .where(`entities.${entityType}`, 'array-contains', entityName)
    .orderBy('date', 'desc')
    .limit(limit)
    .get();
  
  const packets: IntelPacket[] = [];
  snapshot.forEach(doc => packets.push(doc.data() as IntelPacket));
  
  return packets;
}

/**
 * Get high-urgency intel across all regions
 */
export async function getUrgentIntel(
  db: FirebaseFirestore.Firestore,
  regions: string[],
  minUrgency: 'medium' | 'high' | 'critical' = 'high'
): Promise<IntelPacket[]> {
  const urgencyLevels = ['low', 'medium', 'high', 'critical'];
  const minIndex = urgencyLevels.indexOf(minUrgency);
  const validUrgencies = urgencyLevels.slice(minIndex);
  
  const allPackets: IntelPacket[] = [];
  
  for (const region of regions) {
    const snapshot = await db
      .collection('intel')
      .doc(region)
      .collection('packets')
      .where('urgency', 'in', validUrgencies)
      .orderBy('date', 'desc')
      .limit(50)
      .get();
    
    snapshot.forEach(doc => allPackets.push(doc.data() as IntelPacket));
  }
  
  // Sort by date and return
  return allPackets.sort((a, b) => 
    new Date(b.date).getTime() - new Date(a.date).getTime()
  );
}

/**
 * Cleanup expired intel packets
 */
export async function cleanupExpiredIntel(
  db: FirebaseFirestore.Firestore,
  region: string
): Promise<number> {
  const now = new Date().toISOString();
  
  const snapshot = await db
    .collection('intel')
    .doc(region)
    .collection('packets')
    .where('expiresAt', '<', now)
    .limit(500)
    .get();
  
  if (snapshot.empty) return 0;
  
  const batch = db.batch();
  snapshot.docs.forEach(doc => batch.delete(doc.ref));
  await batch.commit();
  
  logger.info(`Cleaned up ${snapshot.size} expired packets from ${region}`);
  return snapshot.size;
}

// ============================================================================
// AGGREGATION HELPERS
// ============================================================================

/**
 * Get intel summary for assessment generation
 */
export async function getIntelSummaryForRegion(
  region: string,
  db: FirebaseFirestore.Firestore,
  daysBack: number = 7
): Promise<{
  totalPackets: number;
  byType: Record<IntelType, number>;
  byUrgency: Record<string, number>;
  recentHighPriority: IntelPacket[];
  topTags: Array<{ tag: string; count: number }>;
  topEntities: {
    countries: Array<{ name: string; count: number }>;
    organizations: Array<{ name: string; count: number }>;
  };
}> {
  const since = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString();
  
  const snapshot = await db
    .collection('intel')
    .doc(region)
    .collection('packets')
    .where('date', '>=', since)
    .get();
  
  const packets: IntelPacket[] = [];
  snapshot.forEach(doc => packets.push(doc.data() as IntelPacket));
  
  // Aggregate stats
  const byType: Record<string, number> = {};
  const byUrgency: Record<string, number> = {};
  const tagCounts: Record<string, number> = {};
  const countryCounts: Record<string, number> = {};
  const orgCounts: Record<string, number> = {};
  
  for (const p of packets) {
    byType[p.type] = (byType[p.type] || 0) + 1;
    byUrgency[p.urgency || 'low'] = (byUrgency[p.urgency || 'low'] || 0) + 1;
    
    for (const tag of p.tags) {
      tagCounts[tag] = (tagCounts[tag] || 0) + 1;
    }
    
    for (const country of p.entities.countries) {
      countryCounts[country] = (countryCounts[country] || 0) + 1;
    }
    
    for (const org of p.entities.organizations) {
      orgCounts[org] = (orgCounts[org] || 0) + 1;
    }
  }
  
  // Sort and pick top
  const topTags = Object.entries(tagCounts)
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
  
  const topCountries = Object.entries(countryCounts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
  
  const topOrgs = Object.entries(orgCounts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
  
  // Get high priority recent
  const recentHighPriority = packets
    .filter(p => p.urgency === 'high' || p.urgency === 'critical' || p.tier === 1)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 5);
  
  return {
    totalPackets: packets.length,
    byType: byType as Record<IntelType, number>,
    byUrgency,
    recentHighPriority,
    topTags,
    topEntities: {
      countries: topCountries,
      organizations: topOrgs
    }
  };
}