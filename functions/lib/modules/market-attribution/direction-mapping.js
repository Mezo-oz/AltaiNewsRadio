"use strict";
/**
 * MARKET SIGNAL ATTRIBUTION - DIRECTION MAPPING
 *
 * Mechanical transformation of probability to direction.
 *
 * This is a DISPLAY TRANSFORMATION, not a trading rule.
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * MAPPING RULES (STRICT, MECHANICAL)
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * if probability >= 50:
 *   direction = "YES"
 *   confidence = probability  (displayed as "likelihood")
 * else:
 *   direction = "NO"
 *   confidence = 100 - probability  (displayed as "likelihood")
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.deriveDirection = deriveDirection;
exports.deriveConfidence = deriveConfidence;
exports.createAssessment = createAssessment;
exports.createAssessmentFromData = createAssessmentFromData;
exports.formatAssessment = formatAssessment;
exports.formatAssessmentSimple = formatAssessmentSimple;
const types_1 = require("./types");
// ═══════════════════════════════════════════════════════════════════════════════
// DIRECTION DERIVATION (MECHANICAL)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Derive direction from probability.
 *
 * This is a MECHANICAL TRANSFORMATION:
 * - probability >= 50 → YES
 * - probability < 50 → NO
 *
 * @param probability - Raw probability (0-100)
 * @returns Direction (YES or NO)
 */
function deriveDirection(probability) {
    return probability >= 50 ? 'YES' : 'NO';
}
/**
 * Derive confidence from probability.
 *
 * Confidence represents strength in the derived direction:
 * - If YES: confidence = probability
 * - If NO: confidence = 100 - probability
 *
 * @param probability - Raw probability (0-100)
 * @returns Confidence (50-100)
 */
function deriveConfidence(probability) {
    if (probability >= 50) {
        return probability;
    }
    else {
        return 100 - probability;
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// ASSESSMENT CONSTRUCTION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Create an AltaiAssessment from raw probability and rationale.
 *
 * Applies mechanical direction mapping.
 *
 * @param probability - Raw probability (0-100)
 * @param rationale - Brief intelligence-framed rationale
 * @returns Complete AltaiAssessment
 */
function createAssessment(probability, rationale) {
    // Clamp probability to valid range
    const clampedProbability = Math.max(0, Math.min(100, probability));
    return {
        probability: clampedProbability,
        direction: deriveDirection(clampedProbability),
        confidence: deriveConfidence(clampedProbability),
        rationale,
        assessedAt: new Date().toISOString()
    };
}
/**
 * Create an AltaiAssessment from existing assessment data.
 *
 * Use this when converting from assessment pipeline output.
 *
 * @param data - Partial assessment data (must include probability)
 * @returns Complete AltaiAssessment
 */
function createAssessmentFromData(data) {
    const probability = Math.max(0, Math.min(100, data.probability));
    return {
        probability,
        direction: deriveDirection(probability),
        confidence: deriveConfidence(probability),
        rationale: data.rationale || '',
        assessedAt: data.assessedAt || new Date().toISOString()
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// DISPLAY FORMATTING (MANDATORY WORDING)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Format assessment for UI display.
 *
 * Uses MANDATORY WORDING only:
 * - "Altai assessment: YES (68% likelihood)"
 * - "Altai assessment: NO (61% likelihood)"
 *
 * @param assessment - AltaiAssessment to format
 * @returns FormattedAssessment with mandatory wording
 */
function formatAssessment(assessment) {
    // Format confidence to integer
    const confidenceInt = Math.round(assessment.confidence);
    // Construct display text with mandatory wording
    const displayText = `Altai assessment: ${assessment.direction} (${confidenceInt}% likelihood)`;
    return {
        displayText,
        sourceAttribution: types_1.SOURCE_ATTRIBUTION,
        actionLabel: types_1.ACTION_LABEL,
        disclaimer: types_1.DISCLAIMER_TEXT
    };
}
/**
 * Format assessment as a simple string.
 *
 * @param assessment - AltaiAssessment to format
 * @returns Simple display string
 */
function formatAssessmentSimple(assessment) {
    const confidenceInt = Math.round(assessment.confidence);
    return `Altai assessment: ${assessment.direction} (${confidenceInt}% likelihood)`;
}
// ═══════════════════════════════════════════════════════════════════════════════
// EXAMPLES (FOR DOCUMENTATION)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Example transformations:
 *
 * | Probability | Direction | Confidence | Display                              |
 * |-------------|-----------|------------|--------------------------------------|
 * | 68%         | YES       | 68%        | "Altai assessment: YES (68% likelihood)" |
 * | 50%         | YES       | 50%        | "Altai assessment: YES (50% likelihood)" |
 * | 49%         | NO        | 51%        | "Altai assessment: NO (51% likelihood)"  |
 * | 32%         | NO        | 68%        | "Altai assessment: NO (68% likelihood)"  |
 * | 15%         | NO        | 85%        | "Altai assessment: NO (85% likelihood)"  |
 * | 85%         | YES       | 85%        | "Altai assessment: YES (85% likelihood)" |
 */
//# sourceMappingURL=direction-mapping.js.map