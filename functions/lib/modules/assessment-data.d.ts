/**
 * ASSESSMENT DATA LAYER
 *
 * Provides FULL article text to the assessment system.
 *
 * Design Principles:
 * 1. NEVER truncate content - LLM gets everything
 * 2. Every piece of data is auditable (source URL included)
 * 3. Intelligent token management - prioritize by relevance & reliability
 * 4. Single source of truth: /articles/{id}
 *
 * This replaces the fragmented data loading in:
 * - deepAssessmentV2.ts (formatOsintSummary - 200 char limit)
 * - assessments.ts (formatIntelForPrompt - 300 char limit)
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
 * Load recent articles for a region - returns FULL text
 *
 * GUARDRAIL: Hard fail if article is incomplete (no snippets allowed)
 */
export declare function loadArticlesForRegion(region: string, options?: {
    maxArticles?: number;
    maxAgeHours?: number;
    minReliability?: number;
    minWordCount?: number;
    sourceTypes?: ('wire' | 'analysis' | 'news' | 'telegram' | 'government')[];
}): Promise<ArticleForAssessment[]>;
/**
 * Load articles relevant to a specific market question
 */
export declare function loadArticlesForMarket(region: string, marketQuestion: string, options?: {
    maxArticles?: number;
    maxAgeHours?: number;
}): Promise<ArticleForAssessment[]>;
/**
 * Build complete assessment context
 */
export declare function buildAssessmentContext(region: string, marketQuestion: string): Promise<AssessmentContext>;
/**
 * Format articles for LLM prompt - CURATED EVIDENCE PACK
 *
 * Key insight from review: 45k words is TOO MUCH for the LLM.
 * We need a BOUNDED evidence pack: 8-15 items max, prioritized by:
 * - Tier (tier1 first)
 * - Recency
 * - Relevance to question
 * - Source diversity
 *
 * GUARDRAILS:
 * 1. Validate each article (fullText, wordCount, extractionStatus)
 * 2. Enforce diversity (max per source, min tiers)
 * 3. Track selection rationale
 * 4. Degrade confidence if <6 valid items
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
 * Still returns full text, but in the old format
 */
export declare function getRecentIntelForAssessment(region: string, limit?: number): Promise<any[]>;
/**
 * Get audit trail for an assessment
 */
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
/**
 * Verify all data sources for an assessment
 */
export declare function verifyAssessmentSources(articlesUsed: {
    id: string;
    url: string;
}[]): Promise<{
    verified: number;
    missing: string[];
    corrupted: string[];
}>;
export { extractKeywords };
//# sourceMappingURL=assessment-data.d.ts.map