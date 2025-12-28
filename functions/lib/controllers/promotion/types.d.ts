/**
 * Promotion Engine Types (V1.1)
 *
 * Design-only governance layer.
 * Nothing here enables learning or mutates state.
 */
export type PromotionLevel = 0 | 1 | 2 | 3;
export interface PromotionEligibility {
    eligibleLevel: PromotionLevel;
    promotionEligible: boolean;
    reasons: string[];
    metrics: {
        resolvedCount: number;
        scoringCoverage: number;
        invariantFailures: number;
        resolutionSpanDays?: number;
    };
    gates: {
        dataSufficiency: boolean;
        scoringCoverage: boolean;
        calibrationStability: boolean;
        temporalCoverage: boolean;
        invariantIntegrity: boolean;
    };
}
//# sourceMappingURL=types.d.ts.map