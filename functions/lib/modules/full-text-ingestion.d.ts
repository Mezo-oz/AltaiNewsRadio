/**
 * Full-Text Article Ingestion System (HARDENED)
 *
 * Includes:
 * ✅ Minimum text length gate (no silent garbage)
 * ✅ URL canonicalization + content hashing (no duplicates)
 * ✅ Heartbeat/lastSuccess tracking
 * ✅ ISW section structure preservation
 * ✅ Source reliability tiers
 *
 * Add to: functions/src/modules/full-text-ingestion.ts
 */
interface ExtractedSection {
    header: string;
    content: string;
}
interface ExtractedArticle {
    url: string;
    canonicalUrl: string;
    contentHash: string;
    title: string;
    content: string;
    cleanText: string;
    sections?: ExtractedSection[];
    wordCount: number;
    publishedDate: string | null;
    author: string | null;
    source: string;
    sourceReliability: number;
    sourceReliabilityTier: 'tier1' | 'tier2' | 'tier3';
    sourceType: 'wire' | 'analysis' | 'news' | 'government';
    sourceBias: string;
    fetchedAt: number;
    quality: 'high' | 'medium' | 'low';
    regions: string[];
}
export declare function extractFullArticle(url: string): Promise<ExtractedArticle | null>;
export declare const dailyFullTextIngestion: import("firebase-functions/v2/scheduler").ScheduleFunction;
export declare const ingestArticle: import("firebase-functions/v2/https").HttpsFunction;
export declare const testExtraction: import("firebase-functions/v2/https").HttpsFunction;
export declare const listSources: import("firebase-functions/v2/https").HttpsFunction;
export declare const sourceHealth: import("firebase-functions/v2/https").HttpsFunction;
export {};
//# sourceMappingURL=full-text-ingestion.d.ts.map