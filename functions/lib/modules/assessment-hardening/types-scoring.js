"use strict";
/**
 * ASSESSMENT HARDENING - FORMAL SCORING DEFINITIONS
 *
 * Deterministic scoring formulas (no ML).
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.COST_ESTIMATES = exports.EVIDENCE_MASS_NORMALIZATION = exports.RECENCY_WEIGHTS = exports.SOURCE_TIER_WEIGHTS = void 0;
exports.getRecencyWeight = getRecencyWeight;
exports.computeSourceDiversityScore = computeSourceDiversityScore;
// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE TIER WEIGHTS
// ═══════════════════════════════════════════════════════════════════════════════
exports.SOURCE_TIER_WEIGHTS = {
    1: 1.0, // Tier 1: Primary independent (Meduza, Kommersant)
    2: 0.7, // Tier 2: Military bloggers (Rybar)
    3: 0.4 // Tier 3: State media (TASS, RIA)
};
// ═══════════════════════════════════════════════════════════════════════════════
// RECENCY WEIGHTS
// ═══════════════════════════════════════════════════════════════════════════════
exports.RECENCY_WEIGHTS = {
    VERY_FRESH: 1.0, // < 6 hours
    FRESH: 0.8, // 6-24 hours
    RECENT: 0.5, // 24-48 hours
    AGING: 0.3, // 48-72 hours
    STALE: 0.1 // > 72 hours
};
function getRecencyWeight(ageHours) {
    if (ageHours < 6)
        return exports.RECENCY_WEIGHTS.VERY_FRESH;
    if (ageHours < 24)
        return exports.RECENCY_WEIGHTS.FRESH;
    if (ageHours < 48)
        return exports.RECENCY_WEIGHTS.RECENT;
    if (ageHours < 72)
        return exports.RECENCY_WEIGHTS.AGING;
    return exports.RECENCY_WEIGHTS.STALE;
}
// ═══════════════════════════════════════════════════════════════════════════════
// EVIDENCE MASS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * FORMULA:
 * evidenceMassScore = min(1.0, sum(tierWeight[i] * recencyWeight[i]) / NORMALIZATION_FACTOR)
 */
exports.EVIDENCE_MASS_NORMALIZATION = 5.0;
// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE DIVERSITY
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * FORMULA:
 * rawDiversity = uniqueSources / max(1, totalPackets)
 * smoothedDiversity = rawDiversity * (1 + log2(uniqueSources) / 4)
 * sourceDiversityScore = min(1.0, smoothedDiversity)
 */
function computeSourceDiversityScore(uniqueSources, totalPackets) {
    if (totalPackets === 0)
        return 0;
    const rawDiversity = uniqueSources / Math.max(1, totalPackets);
    const sourceBonus = uniqueSources > 1 ? Math.log2(uniqueSources) / 4 : 0;
    const smoothed = rawDiversity * (1 + sourceBonus);
    return Math.min(1.0, smoothed);
}
// ═══════════════════════════════════════════════════════════════════════════════
// COST ESTIMATES
// ═══════════════════════════════════════════════════════════════════════════════
exports.COST_ESTIMATES = {
    DEEP_ASSESSMENT_USD: 0.08,
    TRIAGE_ASSESSMENT_USD: 0.02,
    FALLBACK_ASSESSMENT_USD: 0.05
};
//# sourceMappingURL=types-scoring.js.map