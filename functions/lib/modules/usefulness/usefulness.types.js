"use strict";
/**
 * USEFULNESS METADATA - Canonical Schema
 * =======================================
 *
 * Structural metadata attached to normalized intel records.
 * This is a bridge layer - no intelligence, no ML, no heuristics.
 *
 * Purpose:
 *   - Provide a stable schema for future usefulness scoring
 *   - Enable downstream filtering without behavior changes
 *   - Future-proof with explicit versioning
 *
 * Default behavior:
 *   - All intel starts at score=0.5, confidence=0.3
 *   - No scoring logic exists yet (intentionally)
 *   - Structure first, intelligence later
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.USEFULNESS_TAGS = exports.USEFULNESS_THRESHOLDS = exports.USEFULNESS_DEFAULTS = void 0;
exports.hasUsefulness = hasUsefulness;
exports.meetsUsefulnessThreshold = meetsUsefulnessThreshold;
// =============================================================================
// DEFAULTS
// =============================================================================
/**
 * Default usefulness values for unscored intel.
 *
 * Rationale:
 *   - score=0.5: Neutral, neither high nor low value
 *   - confidence=0.3: Low confidence (we haven't scored it)
 *   - applied=false: Not yet consumed by any assessment
 */
exports.USEFULNESS_DEFAULTS = {
    score: 0.5,
    confidence: 0.3,
    reason: 'default-unscored',
    tags: [],
    applied: false,
    version: 1,
};
// =============================================================================
// THRESHOLDS (configurable, not enforced here)
// =============================================================================
/**
 * Recommended thresholds for downstream consumers.
 * These are NOT enforced by the bridge - just documented constants.
 */
exports.USEFULNESS_THRESHOLDS = {
    /** Minimum score to include intel in assessment context */
    MIN_ASSESSMENT_SCORE: 0.6,
    /** Minimum confidence to trust the score */
    MIN_CONFIDENCE: 0.5,
    /** Score below which intel is considered low-value */
    LOW_VALUE_THRESHOLD: 0.3,
    /** Score above which intel is considered high-value */
    HIGH_VALUE_THRESHOLD: 0.7,
};
// =============================================================================
// TYPE GUARDS
// =============================================================================
/**
 * Type guard: Check if an object has valid usefulness metadata.
 */
function hasUsefulness(obj) {
    if (typeof obj !== 'object' || obj === null)
        return false;
    const candidate = obj;
    if (!candidate.usefulness || typeof candidate.usefulness !== 'object')
        return false;
    const u = candidate.usefulness;
    return (typeof u.score === 'number' &&
        typeof u.confidence === 'number' &&
        typeof u.reason === 'string' &&
        Array.isArray(u.tags) &&
        typeof u.applied === 'boolean' &&
        typeof u.createdAt === 'number' &&
        u.version === 1);
}
/**
 * Type guard: Check if usefulness score meets minimum threshold.
 */
function meetsUsefulnessThreshold(usefulness, minScore = exports.USEFULNESS_THRESHOLDS.MIN_ASSESSMENT_SCORE) {
    return usefulness.score >= minScore;
}
// =============================================================================
// TAG CONSTANTS (for consistency)
// =============================================================================
/**
 * Standard usefulness tags.
 * Use these for consistency; custom tags are also allowed.
 */
exports.USEFULNESS_TAGS = {
    // Content type
    KINETIC: 'kinetic', // Physical military action
    DIPLOMATIC: 'diplomatic', // Diplomatic/political
    ECONOMIC: 'economic', // Economic/sanctions
    HUMANITARIAN: 'humanitarian', // Humanitarian situation
    // Relationship to existing assessments
    CONFIRMATION: 'confirmation', // Confirms existing model belief
    CONTRADICTION: 'contradiction', // Contradicts existing model belief
    NOVEL: 'novel', // New information not in model
    // Source characteristics
    PRIMARY: 'primary', // Primary/firsthand source
    SECONDARY: 'secondary', // Secondary/aggregated source
    OFFICIAL: 'official', // Official government/org source
    OSINT: 'osint', // Open source intelligence
    // Timeliness
    BREAKING: 'breaking', // Very recent (<1h)
    RECENT: 'recent', // Recent (<24h)
    STALE: 'stale', // Potentially outdated
};
//# sourceMappingURL=usefulness.types.js.map