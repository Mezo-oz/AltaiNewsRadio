/**
 * Precursor Bounds Module
 *
 * Provides probability bounds for precursor-only assessments.
 *
 * INVARIANTS:
 * - PRECURSOR_ONLY assessments MUST be bounded
 * - Bounds are determined by market class
 * - Confidence MUST be forced to 'low'
 * - Pricing signal MUST be 'SPECULATIVE'
 * - No UNDERPRICED/OVERPRICED claims in T1
 *
 * @version 1.1 - Added deterministic templates, bound pressure tracking
 */
import { PrecursorBounds, EvidenceTier, PrecursorBlock, PrecursorSummary, PrecursorSignal } from './types';
/**
 * Get probability bounds for a precursor-only assessment.
 *
 * @param marketClass - Market classification
 * @param marketType - Market type (optional)
 * @returns PrecursorBounds with min/max and reason
 */
export declare function getPrecursorBounds(marketClass?: string, marketType?: string): PrecursorBounds;
/**
 * Check if market type indicates great power conflict.
 */
declare function isGreatPowerConflictType(marketType: string): boolean;
/**
 * Clamp probability to precursor bounds.
 *
 * INVARIANT: If evidenceTier=PRECURSOR_ONLY, probability MUST be in [min, max]
 *
 * @param probability - Raw probability (0-100)
 * @param bounds - Precursor bounds
 * @returns Clamped probability and whether clamping was applied
 */
export declare function clampToPrecursorBounds(probability: number, bounds: PrecursorBounds): {
    clamped: number;
    wasApplied: boolean;
    direction: 'min' | 'max' | null;
};
/**
 * Enforce all precursor-only constraints on assessment.
 *
 * @param assessment - Assessment object to modify
 * @param tier - Evidence tier
 * @param bounds - Precursor bounds
 * @param signals - Precursor signals
 * @param summary - Precursor summary
 * @param marketClass - Market classification for templates
 * @returns Modified assessment with precursor constraints applied
 */
export declare function enforcePrecursorConstraints<T extends {
    probability: number;
    confidence: 'high' | 'medium' | 'low';
    pricing?: {
        signal: string;
        explanation: string;
        isMaterialDivergence: boolean;
    };
}>(assessment: T, tier: EvidenceTier, bounds: PrecursorBounds, signals: PrecursorSignal[], summary: PrecursorSummary, marketClass?: string): T & {
    evidenceTier: EvidenceTier;
    precursor?: PrecursorBlock;
};
/**
 * Validate that precursor constraints are properly applied.
 */
export declare function validatePrecursorConstraints(assessment: {
    probability: number;
    confidence: string;
    evidenceTier?: EvidenceTier;
    precursor?: PrecursorBlock;
    pricing?: {
        signal: string;
    };
}): {
    valid: boolean;
    errors: string[];
};
export { isGreatPowerConflictType };
//# sourceMappingURL=precursor-bounds.d.ts.map