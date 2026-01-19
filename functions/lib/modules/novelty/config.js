"use strict";
/**
 * NOVELTY CONFIGURATION
 *
 * Feature flag and constants for novelty computation.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.TFIDF_CONFIG = exports.NOVELTY_BAND_THRESHOLDS = exports.MIN_BASELINE_FOR_NOVELTY = exports.NOVELTY_WINDOW_SIZE = void 0;
exports.isNoveltyEnabled = isNoveltyEnabled;
// ═══════════════════════════════════════════════════════════════════════════════
// FEATURE FLAG
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Master switch for novelty advisory.
 *
 * - false (default): Novelty logic is completely bypassed
 * - true: Novelty percentile is computed and passed to probe
 *
 * Set via environment variable: OSINT_NOVELTY_ADVISORY_ENABLED
 */
function isNoveltyEnabled() {
    const envValue = process.env.OSINT_NOVELTY_ADVISORY_ENABLED;
    return envValue === 'true';
}
// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS (FROZEN v1 — DO NOT TUNE)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Sliding window size for novelty computation.
 *
 * Each event's novelty is computed relative to the previous N events.
 * 50 events ≈ 1-2 days of typical OSINT flow.
 */
exports.NOVELTY_WINDOW_SIZE = 50;
/**
 * Minimum baseline size for meaningful novelty computation.
 *
 * Below this threshold, novelty is undefined → return boring defaults.
 * 10 events ≈ minimum for stable percentile distribution.
 *
 * Philosophy: "If uncertain, return boring values."
 */
exports.MIN_BASELINE_FOR_NOVELTY = 10;
/**
 * Band thresholds (AUTHORITATIVE — DO NOT CHANGE)
 *
 * These define what 'high', 'mid', 'low' mean.
 */
exports.NOVELTY_BAND_THRESHOLDS = {
    HIGH: 0.90, // percentile >= 0.90 → 'high'
    LOW: 0.20, // percentile <= 0.20 → 'low'
    // MID is implicit: 0.20 < percentile < 0.90
};
/**
 * TF-IDF parameters (FROZEN — DO NOT TUNE)
 *
 * These are deliberately simple. Sophistication is not the goal.
 */
exports.TFIDF_CONFIG = {
    /** Minimum document frequency for a term to be included */
    minDf: 1,
    /** Maximum document frequency ratio (ignore terms in >90% of docs) */
    maxDfRatio: 0.90,
    /** Use sublinear TF scaling: 1 + log(tf) */
    sublinearTf: true,
    /** Normalize vectors to unit length */
    normalize: true,
};
//# sourceMappingURL=config.js.map