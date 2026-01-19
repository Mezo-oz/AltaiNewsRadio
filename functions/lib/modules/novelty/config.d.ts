/**
 * NOVELTY CONFIGURATION
 *
 * Feature flag and constants for novelty computation.
 */
/**
 * Master switch for novelty advisory.
 *
 * - false (default): Novelty logic is completely bypassed
 * - true: Novelty percentile is computed and passed to probe
 *
 * Set via environment variable: OSINT_NOVELTY_ADVISORY_ENABLED
 */
export declare function isNoveltyEnabled(): boolean;
/**
 * Sliding window size for novelty computation.
 *
 * Each event's novelty is computed relative to the previous N events.
 * 50 events ≈ 1-2 days of typical OSINT flow.
 */
export declare const NOVELTY_WINDOW_SIZE = 50;
/**
 * Minimum baseline size for meaningful novelty computation.
 *
 * Below this threshold, novelty is undefined → return boring defaults.
 * 10 events ≈ minimum for stable percentile distribution.
 *
 * Philosophy: "If uncertain, return boring values."
 */
export declare const MIN_BASELINE_FOR_NOVELTY = 10;
/**
 * Band thresholds (AUTHORITATIVE — DO NOT CHANGE)
 *
 * These define what 'high', 'mid', 'low' mean.
 */
export declare const NOVELTY_BAND_THRESHOLDS: {
    readonly HIGH: 0.9;
    readonly LOW: 0.2;
};
/**
 * TF-IDF parameters (FROZEN — DO NOT TUNE)
 *
 * These are deliberately simple. Sophistication is not the goal.
 */
export declare const TFIDF_CONFIG: {
    /** Minimum document frequency for a term to be included */
    readonly minDf: 1;
    /** Maximum document frequency ratio (ignore terms in >90% of docs) */
    readonly maxDfRatio: 0.9;
    /** Use sublinear TF scaling: 1 + log(tf) */
    readonly sublinearTf: true;
    /** Normalize vectors to unit length */
    readonly normalize: true;
};
//# sourceMappingURL=config.d.ts.map