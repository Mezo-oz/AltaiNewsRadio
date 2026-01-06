/**
 * ASSESSMENT HARDENING - FORMAL SCORING DEFINITIONS
 *
 * Deterministic scoring formulas (no ML).
 *
 * @version 1.0.0
 */
export declare const SOURCE_TIER_WEIGHTS: Record<number, number>;
export declare const RECENCY_WEIGHTS: {
    readonly VERY_FRESH: 1;
    readonly FRESH: 0.8;
    readonly RECENT: 0.5;
    readonly AGING: 0.3;
    readonly STALE: 0.1;
};
export declare function getRecencyWeight(ageHours: number): number;
/**
 * FORMULA:
 * evidenceMassScore = min(1.0, sum(tierWeight[i] * recencyWeight[i]) / NORMALIZATION_FACTOR)
 */
export declare const EVIDENCE_MASS_NORMALIZATION = 5;
/**
 * FORMULA:
 * rawDiversity = uniqueSources / max(1, totalPackets)
 * smoothedDiversity = rawDiversity * (1 + log2(uniqueSources) / 4)
 * sourceDiversityScore = min(1.0, smoothedDiversity)
 */
export declare function computeSourceDiversityScore(uniqueSources: number, totalPackets: number): number;
export declare const COST_ESTIMATES: {
    readonly DEEP_ASSESSMENT_USD: 0.08;
    readonly TRIAGE_ASSESSMENT_USD: 0.02;
    readonly FALLBACK_ASSESSMENT_USD: 0.05;
};
//# sourceMappingURL=types-scoring.d.ts.map