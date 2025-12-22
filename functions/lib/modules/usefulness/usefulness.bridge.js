"use strict";
/**
 * USEFULNESS BRIDGE
 * =================
 *
 * Pure function that attaches usefulness metadata to normalized intel.
 *
 * THIS IS INTENTIONALLY BORING:
 *   - No ML
 *   - No heuristics
 *   - No scoring logic
 *   - Just structure
 *
 * Future versions may add scoring, but this version exists purely
 * to establish the schema and integration point.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.attachUsefulness = attachUsefulness;
exports.attachUsefulnessBatch = attachUsefulnessBatch;
exports.ensureUsefulness = ensureUsefulness;
exports.markAsApplied = markAsApplied;
exports.updateUsefulness = updateUsefulness;
exports.filterByUsefulness = filterByUsefulness;
exports.hasUsefulIntel = hasUsefulIntel;
exports.getUsefulnessStats = getUsefulnessStats;
const usefulness_types_1 = require("./usefulness.types");
// =============================================================================
// BRIDGE FUNCTION
// =============================================================================
/**
 * Attach default usefulness metadata to a normalized intel record.
 *
 * This is a PURE FUNCTION:
 *   - Does not mutate the input
 *   - Does not have side effects
 *   - Returns a new object with usefulness attached
 *
 * @param intel - Normalized intel record
 * @returns Intel with usefulness metadata attached
 *
 * @example
 * ```ts
 * const raw = await fetchRawIntel();
 * const normalized = normalizeIntel(raw);
 * const withUsefulness = attachUsefulness(normalized);
 * await storeIntel(withUsefulness);
 * ```
 */
function attachUsefulness(intel) {
    const now = Date.now();
    // Log attachment (structured, minimal)
    console.log(`[usefulness] default applied | score=${usefulness_types_1.USEFULNESS_DEFAULTS.score} | intel=${intel.id}`);
    return Object.assign(Object.assign({}, intel), { usefulness: {
            score: usefulness_types_1.USEFULNESS_DEFAULTS.score,
            confidence: usefulness_types_1.USEFULNESS_DEFAULTS.confidence,
            reason: usefulness_types_1.USEFULNESS_DEFAULTS.reason,
            tags: [...usefulness_types_1.USEFULNESS_DEFAULTS.tags], // Shallow copy to prevent mutation
            applied: usefulness_types_1.USEFULNESS_DEFAULTS.applied,
            createdAt: now,
            version: usefulness_types_1.USEFULNESS_DEFAULTS.version,
        } });
}
/**
 * Attach usefulness to multiple intel records.
 * Convenience wrapper for batch processing.
 *
 * @param intelRecords - Array of normalized intel
 * @returns Array of intel with usefulness attached
 */
function attachUsefulnessBatch(intelRecords) {
    console.log(`[usefulness] batch attaching | count=${intelRecords.length}`);
    return intelRecords.map(attachUsefulness);
}
// =============================================================================
// SAFE UPGRADE (for existing data)
// =============================================================================
/**
 * Ensure intel has usefulness metadata.
 * If already present, returns as-is. If missing, attaches defaults.
 *
 * Use this when processing data that may or may not have usefulness.
 *
 * @param intel - Intel that may or may not have usefulness
 * @returns Intel guaranteed to have usefulness metadata
 */
function ensureUsefulness(intel) {
    if ((0, usefulness_types_1.hasUsefulness)(intel)) {
        // Already has valid usefulness - return as-is
        return intel;
    }
    // Missing or invalid usefulness - attach defaults
    console.log(`[usefulness] backfill applied | intel=${intel.id}`);
    return attachUsefulness(intel);
}
// =============================================================================
// MUTATION HELPERS (for assessment consumption)
// =============================================================================
/**
 * Mark intel as having been applied to an assessment.
 * Returns a new object - does NOT mutate input.
 *
 * Call this after intel has been included in an assessment context.
 *
 * @param intel - Intel with usefulness
 * @returns Updated intel with applied=true
 */
function markAsApplied(intel) {
    if (intel.usefulness.applied) {
        // Already applied - no change needed
        return intel;
    }
    console.log(`[usefulness] marked applied | intel=${intel.id}`);
    return Object.assign(Object.assign({}, intel), { usefulness: Object.assign(Object.assign({}, intel.usefulness), { applied: true }) });
}
/**
 * Update usefulness score and reason.
 * Returns a new object - does NOT mutate input.
 *
 * Use this when a scoring system (future) provides a real score.
 *
 * @param intel - Intel with usefulness
 * @param score - New score (0.0-1.0)
 * @param confidence - Confidence in the score (0.0-1.0)
 * @param reason - Human-readable reason
 * @param tags - Optional tags to add
 * @returns Updated intel with new usefulness values
 */
function updateUsefulness(intel, score, confidence, reason, tags = []) {
    // Clamp values to valid range
    const clampedScore = Math.max(0, Math.min(1, score));
    const clampedConfidence = Math.max(0, Math.min(1, confidence));
    console.log(`[usefulness] updated | score=${clampedScore.toFixed(2)} | confidence=${clampedConfidence.toFixed(2)} | intel=${intel.id}`);
    return Object.assign(Object.assign({}, intel), { usefulness: Object.assign(Object.assign({}, intel.usefulness), { score: clampedScore, confidence: clampedConfidence, reason, tags: [...intel.usefulness.tags, ...tags] }) });
}
// =============================================================================
// FILTERING HELPERS (for assessment trigger integration)
// =============================================================================
/**
 * Filter intel records by minimum usefulness score.
 *
 * @param records - Array of intel with usefulness
 * @param minScore - Minimum score threshold (default: 0.6)
 * @returns Filtered array meeting the threshold
 */
function filterByUsefulness(records, minScore = 0.6) {
    const filtered = records.filter(r => r.usefulness.score >= minScore);
    console.log(`[usefulness] filtered | total=${records.length} | passed=${filtered.length} | threshold=${minScore}`);
    return filtered;
}
/**
 * Check if ANY records meet the usefulness threshold.
 * Useful for assessment trigger gating.
 *
 * @param records - Array of intel with usefulness
 * @param minScore - Minimum score threshold (default: 0.6)
 * @returns True if at least one record meets threshold
 */
function hasUsefulIntel(records, minScore = 0.6) {
    const hasUseful = records.some(r => r.usefulness.score >= minScore);
    if (!hasUseful) {
        console.log(`[usefulness] gate check FAILED | count=${records.length} | threshold=${minScore} | max_score=${Math.max(...records.map(r => r.usefulness.score), 0).toFixed(2)}`);
    }
    return hasUseful;
}
// =============================================================================
// STATS HELPER (for debugging/monitoring)
// =============================================================================
/**
 * Get summary statistics for usefulness across intel records.
 * Useful for debugging and monitoring.
 */
function getUsefulnessStats(records) {
    if (records.length === 0) {
        return {
            total: 0,
            applied: 0,
            unapplied: 0,
            avgScore: 0,
            avgConfidence: 0,
            aboveThreshold: 0,
            belowThreshold: 0,
        };
    }
    const applied = records.filter(r => r.usefulness.applied).length;
    const aboveThreshold = records.filter(r => r.usefulness.score >= 0.6).length;
    const avgScore = records.reduce((sum, r) => sum + r.usefulness.score, 0) / records.length;
    const avgConfidence = records.reduce((sum, r) => sum + r.usefulness.confidence, 0) / records.length;
    return {
        total: records.length,
        applied,
        unapplied: records.length - applied,
        avgScore: Math.round(avgScore * 100) / 100,
        avgConfidence: Math.round(avgConfidence * 100) / 100,
        aboveThreshold,
        belowThreshold: records.length - aboveThreshold,
    };
}
//# sourceMappingURL=usefulness.bridge.js.map