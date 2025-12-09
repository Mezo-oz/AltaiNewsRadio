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
export type IntelType = 'analysis' | 'event' | 'economic' | 'military' | 'political' | 'humanitarian' | 'security' | 'unknown';
export interface RawArticle {
    id: string;
    region: string;
    sourceId: string;
    title: string;
    url: string;
    date: string;
    text: string;
    scrapedAt: string;
}
export interface IntelPacket {
    id: string;
    region: string;
    sourceId: string;
    sourceName: string;
    sourceUrl: string;
    tier: number;
    reliability: number;
    title: string;
    text: string;
    date: string;
    type: IntelType;
    tags: string[];
    entities: {
        countries: string[];
        organizations: string[];
        persons: string[];
    };
    confidence: number;
    scrapedAt: string;
    classifiedAt: string;
    expiresAt: string;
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
/**
 * Classify a raw article using GPT-4o-mini
 */
export declare function classifyArticle(raw: RawArticle): Promise<ClassificationResult>;
/**
 * Transform raw article into classified IntelPacket
 */
export declare function createIntelPacket(raw: RawArticle): Promise<IntelPacket>;
/**
 * Store IntelPacket to Firestore
 */
export declare function storeIntelPacket(packet: IntelPacket, db: FirebaseFirestore.Firestore): Promise<void>;
/**
 * Batch store multiple packets
 */
export declare function storeIntelPacketsBatch(packets: IntelPacket[], db: FirebaseFirestore.Firestore): Promise<{
    success: number;
    failed: number;
}>;
/**
 * Get recent intel packets for a region
 */
export declare function getRecentIntel(region: string, db: FirebaseFirestore.Firestore, options?: {
    limit?: number;
    type?: IntelType;
    minTier?: number;
    since?: string;
    tags?: string[];
}): Promise<IntelPacket[]>;
/**
 * Get intel packets by entity (country/org/person)
 */
export declare function getIntelByEntity(region: string, entityType: 'countries' | 'organizations' | 'persons', entityName: string, db: FirebaseFirestore.Firestore, limit?: number): Promise<IntelPacket[]>;
/**
 * Get high-urgency intel across all regions
 */
export declare function getUrgentIntel(db: FirebaseFirestore.Firestore, regions: string[], minUrgency?: 'medium' | 'high' | 'critical'): Promise<IntelPacket[]>;
/**
 * Cleanup expired intel packets
 */
export declare function cleanupExpiredIntel(db: FirebaseFirestore.Firestore, region: string): Promise<number>;
/**
 * Get intel summary for assessment generation
 */
export declare function getIntelSummaryForRegion(region: string, db: FirebaseFirestore.Firestore, daysBack?: number): Promise<{
    totalPackets: number;
    byType: Record<IntelType, number>;
    byUrgency: Record<string, number>;
    recentHighPriority: IntelPacket[];
    topTags: Array<{
        tag: string;
        count: number;
    }>;
    topEntities: {
        countries: Array<{
            name: string;
            count: number;
        }>;
        organizations: Array<{
            name: string;
            count: number;
        }>;
    };
}>;
//# sourceMappingURL=classifyIntel.d.ts.map