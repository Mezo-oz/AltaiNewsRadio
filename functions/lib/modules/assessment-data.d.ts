/**
 * ASSESSMENT DATA LAYER
 *
 * Provides FULL article text to the assessment system.
 *
 * Design Principles:
 * 1. NEVER truncate content - LLM gets everything
 * 2. Every piece of data is auditable (source URL included)
 * 3. Intelligent token management - prioritize by relevance & reliability
  * 4. Single source of truth: osint_packets/{country}/{packetId} (CANONICAL)
 *    NOTE: Dual-path reads active during migration from /packets/ nesting
 *
 * v1 FIX: Now queries osint_packets as canonical source with cross-regional fallback
 */
export interface ArticleForAssessment {
    id: string;
    url: string;
    source: string;
    sourceType: 'wire' | 'analysis' | 'news' | 'telegram' | 'government';
    reliability: number;
    reliabilityTier: 'tier1' | 'tier2' | 'tier3';
    assessmentRole?: 'primary_analysis' | 'primary_reporting' | 'confirmation_only' | 'market_context' | 'experimental';
    title: string;
    fullText: string;
    wordCount: number;
    extractionStatus?: 'ok' | 'partial' | 'selector_fail' | 'too_short' | 'blocked' | 'paywall' | 'quarantined';
    quarantineReason?: string;
    regions: string[];
    publishedAt: number | null;
    fetchedAt: number;
    ageHours: number;
}
export interface AssessmentContext {
    region: string;
    marketQuestion: string;
    tier1Articles: ArticleForAssessment[];
    tier2Articles: ArticleForAssessment[];
    tier3Articles: ArticleForAssessment[];
    totalArticles: number;
    totalWords: number;
    oldestArticleHours: number;
    newestArticleHours: number;
    sourcesCovered: string[];
    /** Number of distinct sources used (for edge gating) */
    distinctSourceCount: number;
    /** Total articles/packets used (for edge gating) */
    articlesUsed: number;
    /** Source concentration - fraction of articles from dominant source */
    dominantSourceFraction: number;
    /** Name of the dominant source */
    dominantSourceName: string;
    /**
     * Whether edge badge should be shown in UI.
     * FALSE if: confidence === 'low' OR distinctSourceCount < 2 OR articlesUsed < 30
     * When false, UI should show: "Model estimate differs from market, but confidence
     * is limited due to sparse or concentrated intelligence."
     */
    showEdgeBadge: boolean;
    /** Reason why edge badge is hidden (for debugging/UI) */
    edgeGatingReason?: string;
}
export interface FormattedIntelligence {
    promptText: string;
    articlesIncluded: {
        id: string;
        url: string;
        source: string;
        wordCount: number;
    }[];
    totalTokensEstimate: number;
    selectionStats?: {
        available: number;
        selected: number;
        dropped: {
            noFullText: number;
            tooShort: number;
            badExtractionStatus: number;
            sourceLimitExceeded: number;
            nonNarrativeRole: number;
        };
        byTier: {
            tier1: number;
            tier2: number;
            tier3: number;
        };
        byType: Record<string, number>;
        bySource: Record<string, number>;
        confidenceDegraded: boolean;
        degradationReason?: string;
    };
}
/**
 * Geopolitically linked regions for cross-regional intelligence gathering.
 * When primary region has thin data, we pull from related regions.
 * This is INTENTIONAL per system design.
 */
declare const RELATED_REGIONS: Record<string, string[]>;
/**
 * Region aliases - some regions may be stored under different keys
 */
declare const REGION_ALIASES: Record<string, string[]>;
/**
 * Get all regions to query for a target region (including related)
 */
declare function getRegionsToQuery(targetRegion: string, includeRelated?: boolean): string[];
/**
 * Load recent articles for a region - UNIFIED LOADER
 *
 * v1 FIX: Queries BOTH osint_packets (canonical) and articles_by_region (secondary)
 * with cross-regional fallback when data is thin.
 */
export declare function loadArticlesForRegion(region: string, options?: {
    maxArticles?: number;
    maxAgeHours?: number;
    minReliability?: number;
    minWordCount?: number;
    sourceTypes?: ('wire' | 'analysis' | 'news' | 'telegram' | 'government')[];
    includeCrossRegional?: boolean;
    opsMode?: boolean;
}): Promise<ArticleForAssessment[]>;
/**
 * Load articles relevant to a specific market question
 */
export declare function loadArticlesForMarket(region: string, marketQuestion: string, options?: {
    maxArticles?: number;
    maxAgeHours?: number;
    opsMode?: boolean;
}): Promise<ArticleForAssessment[]>;
/** Maximum fraction of articles from any single source */
export declare const MAX_SINGLE_SOURCE_FRACTION = 0.6;
/** Minimum distinct sources required for high-confidence context */
export declare const MIN_DISTINCT_SOURCES = 2;
/** Minimum articles for edge badge eligibility */
export declare const MIN_ARTICLES_FOR_EDGE = 30;
/**
 * Build assessment context for a market
 *
 * v1 FIX: Uses cross-regional data, fallback time windows, and source diversity
 */
export interface BuildContextOptions {
    confidenceLevel?: 'high' | 'medium' | 'low';
    opsMode?: boolean;
}
export declare function buildAssessmentContext(region: string, marketQuestion: string, options?: BuildContextOptions): Promise<AssessmentContext>;
/**
 * Format articles for LLM prompt - CURATED EVIDENCE PACK
 */
export declare function formatArticlesForPrompt(articles: ArticleForAssessment[], options?: {
    maxItems?: number;
    maxWordsPerArticle?: number;
    maxTotalWords?: number;
    includeFullText?: boolean;
}): FormattedIntelligence;
/**
 * Format context for BLUF-style assessment
 */
export declare function formatContextForBLUF(context: AssessmentContext): FormattedIntelligence;
declare function extractKeywords(question: string): string[];
/**
 * Legacy function for backwards compatibility with old assessment code
 */
export declare function getRecentIntelForAssessment(region: string, limit?: number): Promise<any[]>;
export declare function getAssessmentAuditTrail(region: string, marketId: string): Promise<{
    assessmentTimestamp: number;
    articlesUsed: {
        id: string;
        url: string;
        source: string;
        wordCount: number;
    }[];
    totalWordsProvided: number;
    sourcesCovered: string[];
}>;
export declare function verifyAssessmentSources(articlesUsed: {
    id: string;
    url: string;
}[]): Promise<{
    verified: number;
    missing: string[];
    corrupted: string[];
}>;
export { extractKeywords, getRegionsToQuery, RELATED_REGIONS, REGION_ALIASES };
//# sourceMappingURL=assessment-data.d.ts.map