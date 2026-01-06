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
import { AssessmentDirection, AltaiAssessment, FormattedAssessment } from './types';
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
export declare function deriveDirection(probability: number): AssessmentDirection;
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
export declare function deriveConfidence(probability: number): number;
/**
 * Create an AltaiAssessment from raw probability and rationale.
 *
 * Applies mechanical direction mapping.
 *
 * @param probability - Raw probability (0-100)
 * @param rationale - Brief intelligence-framed rationale
 * @returns Complete AltaiAssessment
 */
export declare function createAssessment(probability: number, rationale: string): AltaiAssessment;
/**
 * Create an AltaiAssessment from existing assessment data.
 *
 * Use this when converting from assessment pipeline output.
 *
 * @param data - Partial assessment data (must include probability)
 * @returns Complete AltaiAssessment
 */
export declare function createAssessmentFromData(data: {
    probability: number;
    rationale?: string;
    assessedAt?: string;
}): AltaiAssessment;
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
export declare function formatAssessment(assessment: AltaiAssessment): FormattedAssessment;
/**
 * Format assessment as a simple string.
 *
 * @param assessment - AltaiAssessment to format
 * @returns Simple display string
 */
export declare function formatAssessmentSimple(assessment: AltaiAssessment): string;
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
//# sourceMappingURL=direction-mapping.d.ts.map