"use strict";
/**
 * SOURCE DIVERSITY CONFIGURATION
 *
 * Feature flag and constants for source diversity computation.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.DIVERSITY_BAND_THRESHOLDS = exports.MIN_BASELINE_FOR_DIVERSITY = exports.DIVERSITY_WINDOW_SIZE = void 0;
exports.isSourceDiversityEnabled = isSourceDiversityEnabled;
// ═══════════════════════════════════════════════════════════════════════════════
// FEATURE FLAG
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Master switch for source diversity advisory.
 *
 * - false (default): Diversity logic is completely bypassed
 * - true: Diversity score is computed and passed to probe
 *
 * Set via environment variable: OSINT_SOURCE_DIVERSITY_ADVISORY_ENABLED
 */
function isSourceDiversityEnabled() {
    const envValue = process.env.OSINT_SOURCE_DIVERSITY_ADVISORY_ENABLED;
    return envValue === 'true';
}
// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS (FROZEN v1 — DO NOT TUNE)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Sliding window size for diversity computation.
 *
 * Diversity is computed over the most recent N events.
 * 50 events ≈ 1-2 days of typical OSINT flow.
 */
exports.DIVERSITY_WINDOW_SIZE = 50;
/**
 * Minimum baseline size for meaningful diversity computation.
 *
 * Below this threshold, diversity is undefined → return undefined.
 * 10 events ≈ minimum for stable measurement.
 *
 * Philosophy: "If uncertain, don't compute."
 */
exports.MIN_BASELINE_FOR_DIVERSITY = 10;
/**
 * Band thresholds (AUTHORITATIVE — DO NOT CHANGE)
 *
 * These define what 'high', 'mid', 'low' mean.
 */
exports.DIVERSITY_BAND_THRESHOLDS = {
    HIGH: 0.60, // score >= 0.60 → 'high'
    LOW: 0.30, // score <= 0.30 → 'low'
    // MID is implicit: 0.30 < score < 0.60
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
//# sourceMappingURL=config.js.map