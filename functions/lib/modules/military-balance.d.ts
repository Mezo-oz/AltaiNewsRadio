/**
 * Military Balance Module
 *
 * Handles ingestion, storage, and retrieval of IISS Military Balance data.
 *
 * ARCHITECTURE (Hybrid):
 * 1. Firestore: militaryData/{countryCode} - Structured force data for direct lookups
 * 2. Firestore: militaryBalanceChunks/{chunkId} - Text chunks with embeddings for RAG
 *
 * USAGE:
 * - getMilitaryStats('russia') → { personnel, equipment, budget }
 * - queryMilitaryBalance('Russian tank modernization') → relevant text chunks
 * - getMilitaryContext(region, question) → combined structured + RAG for assessments
 */
interface MilitaryStats {
    country: string;
    countryCode: string;
    year: number;
    personnel: {
        active: number;
        reserve: number;
        paramilitary?: number;
    };
    equipment: {
        tanks?: number;
        apc_ifv?: number;
        artillery?: number;
        mlrs?: number;
        aircraft?: number;
        helicopters?: number;
        ships?: number;
        submarines?: number;
    };
    budget: {
        usd_billions: number;
        percent_gdp?: number;
    };
    notes?: string[];
    updatedAt: number;
    source: string;
}
interface MilitaryBalanceChunk {
    id: string;
    text: string;
    embedding: number[];
    metadata: {
        source: string;
        year: number;
        country?: string;
        region?: string;
        section?: string;
        pageRange?: string;
    };
    createdAt: number;
}
interface ForceBalanceSummary {
    region: string;
    sideA: {
        name: string;
        countries: string[];
    };
    sideB: {
        name: string;
        countries: string[];
    };
    qualitativeBalance: 'decisive_advantage_A' | 'advantage_A' | 'slight_advantage_A' | 'parity' | 'slight_advantage_B' | 'advantage_B' | 'decisive_advantage_B' | 'unclear';
    overallAssessment: string;
    domainAnalysis: {
        ground: string;
        air: string;
        naval: string;
        missiles: string;
        logistics: string;
    };
    keyFactors: string[];
    caveats: string[];
    generatedAt: number;
    cachedUntil: number;
}
/**
 * Get military stats for a specific country
 */
export declare function getMilitaryStats(countryCode: string): Promise<MilitaryStats | null>;
/**
 * Get military stats for multiple countries (for comparisons)
 */
export declare function getMultipleMilitaryStats(countryCodes: string[]): Promise<Record<string, MilitaryStats>>;
/**
 * Calculate force ratio between two countries
 */
export declare function calculateForceRatio(country1: string, country2: string, metric?: 'tanks' | 'aircraft' | 'personnel' | 'budget'): Promise<{
    ratio: number;
    details: string;
} | null>;
/**
 * Synthesize qualitative force balance assessment using LLM
 * Results are cached for 24 hours
 */
export declare function synthesizeForceBalance(region: string, sideA: {
    name: string;
    countries: string[];
}, sideB: {
    name: string;
    countries: string[];
}): Promise<ForceBalanceSummary>;
/**
 * Pre-defined regional matchups for quick synthesis
 */
export declare const REGIONAL_MATCHUPS: Record<string, {
    sideA: {
        name: string;
        countries: string[];
    };
    sideB: {
        name: string;
        countries: string[];
    };
}>;
/**
 * Query Military Balance chunks using semantic search
 */
export declare function queryMilitaryBalance(query: string, options?: {
    limit?: number;
    country?: string;
    region?: string;
    minSimilarity?: number;
}): Promise<Array<{
    chunk: MilitaryBalanceChunk;
    similarity: number;
}>>;
/**
 * Get combined Military Balance context for assessments
 * Returns both structured data and relevant text chunks
 */
export declare function getMilitaryContext(region: string, question: string): Promise<{
    structuredData: Record<string, MilitaryStats>;
    relevantChunks: string[];
    summary: string;
}>;
/**
 * Process uploaded Military Balance PDF
 * Extracts text, chunks it, generates embeddings, stores in Firestore
 */
export declare function ingestMilitaryBalancePDF(pdfText: string, year: number, options?: {
    chunkSize?: number;
    chunkOverlap?: number;
}): Promise<{
    chunksCreated: number;
    countriesExtracted: number;
}>;
/**
 * Upload and process Military Balance PDF
 */
export declare const uploadMilitaryBalance: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Manually set structured military data for a country
 */
export declare const setMilitaryData: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Query Military Balance (for testing/debugging)
 */
export declare const queryMilitaryBalanceEndpoint: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get military stats for a country
 */
export declare const getMilitaryStatsEndpoint: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get force ratio comparison
 */
export declare const getForceRatioEndpoint: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Synthesize qualitative force balance assessment
 * GET: ?region=ukraine (uses predefined matchup)
 * POST: { region, sideA: { name, countries }, sideB: { name, countries } }
 */
export declare const synthesizeForceBalanceEndpoint: import("firebase-functions/v2/https").HttpsFunction;
/**
 * List available regional matchups
 */
export declare const getRegionalMatchupsEndpoint: import("firebase-functions/v2/https").HttpsFunction;
export {};
//# sourceMappingURL=military-balance.d.ts.map