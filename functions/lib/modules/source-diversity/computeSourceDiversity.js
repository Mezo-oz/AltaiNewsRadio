"use strict";
/**
 * SOURCE DIVERSITY COMPUTATION MODULE
 *
 * Pure, deterministic source counting implementation.
 *
 * NO TF-IDF.
 * NO embeddings.
 * NO text analysis.
 * NO neural networks.
 * NO credibility inference.
 *
 * This is deliberately simple. It just counts unique sources.
 * Source Diversity measures channel independence; base rates govern belief.
 *
 * SCORE INTERPRETATION
 * ════════════════════
 *
 * diversityScore = uniqueSourceCount / windowSize
 *
 * This measures CONCENTRATION, not absolute source count.
 *
 * | Sources | Window | Score | Band | Meaning |
 * |---------|--------|-------|------|---------|
 * | 3       | 5      | 0.60  | high | Each source contributes ~equally |
 * | 3       | 50     | 0.06  | low  | Few sources dominate |
 * | 30      | 50     | 0.60  | high | Many independent voices |
 * | 50      | 50     | 1.00  | high | Every event from unique source |
 *
 * A low score doesn't mean "few sources exist" — it means
 * "the window is dominated by a small number of sources."
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeSourceDiversity = computeSourceDiversity;
exports.getSourceDiversityAdvisory = getSourceDiversityAdvisory;
exports.computeSourceDiversityDetailed = computeSourceDiversityDetailed;
exports.computeDiversityFromEvidencePacket = computeDiversityFromEvidencePacket;
const config_1 = require("./config");
// ═══════════════════════════════════════════════════════════════════════════════
// BAND ASSIGNMENT
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Assign diversity band based on score.
 *
 * Thresholds are AUTHORITATIVE and FROZEN.
 */
function assignBand(score) {
    if (score >= config_1.DIVERSITY_BAND_THRESHOLDS.HIGH) {
        return 'high';
    }
    else if (score <= config_1.DIVERSITY_BAND_THRESHOLDS.LOW) {
        return 'low';
    }
    else {
        return 'mid';
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE NORMALIZATION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Normalize source channel identifier for comparison.
 *
 * - Lowercases
 * - Trims whitespace
 * - No other transformation (we want exact equality)
 */
function normalizeSource(source) {
    return source.toLowerCase().trim();
}
// ═══════════════════════════════════════════════════════════════════════════════
// DIVERSITY COMPUTATION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Compute source diversity for a window of OSINT events.
 *
 * diversityScore = uniqueSourceCount / windowSize
 *
 * This reflects CONCENTRATION, not absolute count:
 * - 3 sources in 5 events  = 0.60 (high)
 * - 3 sources in 50 events = 0.06 (low)
 *
 * @param events - Window of recent events (ordered, oldest first)
 * @returns Source diversity advisory or undefined if insufficient data
 */
function computeSourceDiversity(events) {
    // ═══════════════════════════════════════════════════════════════════════════
    // GUARD: Insufficient data → return undefined
    // Philosophy: "If uncertain, don't compute."
    // ═══════════════════════════════════════════════════════════════════════════
    if (events.length < config_1.MIN_BASELINE_FOR_DIVERSITY) {
        return undefined;
    }
    // ═══════════════════════════════════════════════════════════════════════════
    // COUNT UNIQUE SOURCES
    // ═══════════════════════════════════════════════════════════════════════════
    const uniqueSources = new Set();
    for (const event of events) {
        const normalizedSource = normalizeSource(event.sourceChannel);
        uniqueSources.add(normalizedSource);
    }
    // ═══════════════════════════════════════════════════════════════════════════
    // COMPUTE DIVERSITY SCORE
    //
    // diversityScore = uniqueSourceCount / windowSize
    // Clamped to [0, 1]
    // ═══════════════════════════════════════════════════════════════════════════
    const windowSize = events.length;
    const uniqueCount = uniqueSources.size;
    const diversityScore = Math.max(0, Math.min(1, uniqueCount / windowSize));
    return {
        diversityScore,
        diversityBand: assignBand(diversityScore),
    };
}
/**
 * Get SourceDiversityAdvisory for a window, or undefined if disabled or insufficient.
 *
 * This is the primary integration point for probe mode.
 *
 * @param events - Window of recent OSINT events
 * @param enabled - Feature flag state
 * @returns SourceDiversityAdvisory or undefined
 */
function getSourceDiversityAdvisory(events, enabled) {
    if (!enabled) {
        return undefined;
    }
    if (events.length < config_1.MIN_BASELINE_FOR_DIVERSITY) {
        return undefined;
    }
    return computeSourceDiversity(events);
}
/**
 * Compute detailed diversity output with metadata.
 *
 * Use this for debugging and analysis.
 */
function computeSourceDiversityDetailed(events) {
    if (events.length < config_1.MIN_BASELINE_FOR_DIVERSITY) {
        return undefined;
    }
    const uniqueSources = new Set();
    for (const event of events) {
        const normalizedSource = normalizeSource(event.sourceChannel);
        uniqueSources.add(normalizedSource);
    }
    const windowSize = events.length;
    const uniqueCount = uniqueSources.size;
    const diversityScore = Math.max(0, Math.min(1, uniqueCount / windowSize));
    return {
        uniqueSourceCount: uniqueCount,
        windowSize,
        diversityScore,
        diversityBand: assignBand(diversityScore),
        sources: Array.from(uniqueSources).sort(),
    };
}
/**
 * Convenience function to compute diversity from evidence packet.
 *
 * Maps evidence items to SourceDiversityInput using sourceType as channel.
 * Use this when you don't have explicit source channel identifiers.
 *
 * NOTE: This uses type-level identity (osint, official, media), which
 * is less precise than channel-level identity (telegram:xyz).
 * It will undercount true diversity, which is conservative/safe.
 */
function computeDiversityFromEvidencePacket(evidencePacket) {
    const inputs = evidencePacket.map(e => ({
        id: e.id,
        sourceChannel: e.sourceType,
        timestamp: e.timestamp,
    }));
    return computeSourceDiversity(inputs);
}
//# sourceMappingURL=computeSourceDiversity.js.map