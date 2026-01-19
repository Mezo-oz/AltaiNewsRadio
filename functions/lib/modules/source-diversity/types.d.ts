/**
 * SOURCE DIVERSITY ADVISORY TYPES
 *
 * Source Diversity is ADVISORY ONLY. It provides context, not authority.
 *
 * - ❌ Does NOT modify probabilities
 * - ❌ Does NOT override base rates
 * - ❌ Does NOT force decisions
 * - ❌ Does NOT infer credibility
 * - ✅ Counts independent channels
 * - ✅ Enriches reasoning text
 * - ✅ Is safely ignorable
 *
 * IMPORTANT: Multiple independent sources can all be wrong.
 * Independence ≠ correctness.
 *
 * This signal is STRUCTURAL, not SEMANTIC.
 * It does not use TF-IDF, embeddings, or text analysis.
 */
export interface SourceDiversityAdvisory {
    /**
     * Ratio of unique sources to window size.
     * Range: [0, 1]
     *
     * - 0.80 = 80% of events come from unique sources (high diversity)
     * - 0.50 = 50% unique (moderate diversity)
     * - 0.10 = 10% unique (low diversity, concentrated)
     *
     * Computed as: uniqueSourceCount / windowSize
     *
     * ⚠️ NOTE: This score reflects CONCENTRATION, not absolute number of sources.
     *
     * Examples:
     * - 3 sources in 5 events  = 0.60 (high) — each source speaks once or twice
     * - 3 sources in 50 events = 0.06 (low) — few sources dominate the window
     *
     * Both are correct and meaningful — they indicate different situations.
     * The first suggests diverse reporting; the second suggests echo/repetition.
     */
    diversityScore: number;
    /**
     * Categorical band for easy interpretation.
     *
     * - 'high': score >= 0.60 (many independent sources)
     * - 'mid': 0.30 < score < 0.60 (some diversity)
     * - 'low': score <= 0.30 (single-source / echo)
     */
    diversityBand: 'low' | 'mid' | 'high';
}
export interface SourceDiversityInput {
    /** Unique identifier for the event */
    id: string;
    /**
     * Source channel identifier.
     *
     * PREFER channel-level identity over type-level:
     * - GOOD: "telegram:war_monitor", "twitter:@osint_defender"
     * - OKAY: "osint", "official", "media" (fallback)
     *
     * Examples:
     * - "telegram:war_monitor"
     * - "twitter:@oslogsint"
     * - "rss:reuters_world"
     * - "official:mod_ukraine"
     *
     * The exact format doesn't matter as long as it's consistent.
     * This is used for equality comparison only.
     */
    sourceChannel: string;
    /** Timestamp for ordering */
    timestamp: string;
}
export interface SourceDiversityOutput {
    uniqueSourceCount: number;
    windowSize: number;
    diversityScore: number;
    diversityBand: 'low' | 'mid' | 'high';
    /** List of unique sources found */
    sources: string[];
}
//# sourceMappingURL=types.d.ts.map