/**
 * SOURCE DIVERSITY CONFIGURATION
 *
 * Feature flag and constants for source diversity computation.
 */
/**
 * Master switch for source diversity advisory.
 *
 * - false (default): Diversity logic is completely bypassed
 * - true: Diversity score is computed and passed to probe
 *
 * Set via environment variable: OSINT_SOURCE_DIVERSITY_ADVISORY_ENABLED
 */
export declare function isSourceDiversityEnabled(): boolean;
/**
 * Sliding window size for diversity computation.
 *
 * Diversity is computed over the most recent N events.
 * 50 events ≈ 1-2 days of typical OSINT flow.
 */
export declare const DIVERSITY_WINDOW_SIZE = 50;
/**
 * Minimum baseline size for meaningful diversity computation.
 *
 * Below this threshold, diversity is undefined → return undefined.
 * 10 events ≈ minimum for stable measurement.
 *
 * Philosophy: "If uncertain, don't compute."
 */
export declare const MIN_BASELINE_FOR_DIVERSITY = 10;
/**
 * Band thresholds (AUTHORITATIVE — DO NOT CHANGE)
 *
 * These define what 'high', 'mid', 'low' mean.
 */
export declare const DIVERSITY_BAND_THRESHOLDS: {
    readonly HIGH: 0.6;
    readonly LOW: 0.3;
};
/**
 * SOURCE IDENTITY HIERARCHY (Documentation)
 *
 * When computing diversity, prefer more specific source identifiers:
 *
 * 1. BEST:  Channel-level identity
 *           "telegram:war_monitor", "twitter:@osint_defender"
 *           → Distinguishes individual accounts/channels
 *
 * 2. OKAY:  Type-level identity (fallback)
 *           "osint", "official", "media"
 *           → Groups all sources of same type together
 *           → Use computeDiversityFromEvidencePacket() for this
 *
 * Channel-level is preferred because:
 * - Two Telegram channels are more independent than one
 * - Type-level collapses genuinely different sources
 * - Echo detection requires channel granularity
 *
 * If your data only has sourceType, the fallback works but
 * will undercount true diversity (which is conservative/safe).
 */
//# sourceMappingURL=config.d.ts.map