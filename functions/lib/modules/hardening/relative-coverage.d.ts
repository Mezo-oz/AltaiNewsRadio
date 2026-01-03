/**
 * Relative Coverage Computation
 *
 * PRESENTATION-LAYER normalization for "Coverage" display.
 * Answers: "How well covered is this market compared to similar events?"
 *
 * INVARIANT: Does NOT affect probability computation
 * INVARIANT: Does NOT affect abstention logic
 * INVARIANT: Does NOT introduce learning or ML
 * INVARIANT: Does NOT auto-inflate coverage
 * INVARIANT: All normalization is deterministic and auditable
 *
 * @version 1.0
 */
import { MarketClass } from './market-ontology';
export type CoverageBand = 'LOW' | 'MEDIUM' | 'HIGH';
export interface CoverageInput {
    signalCount: number;
    recencyHours: number;
    sourceDiversity: number;
    avgSourceReliability: number;
}
export interface RelativeCoverageResult {
    band: CoverageBand;
    percentile: number;
    score: number;
    marketClass: MarketClass;
    region?: string;
    provisional: boolean;
    auditLog: string[];
}
export interface CoverageSnapshot {
    coverage: {
        band: CoverageBand;
        percentile: number;
        score: number;
        marketClass: string;
        region?: string;
        provisional: boolean;
    };
}
declare const COVERAGE_CAPS: {
    readonly signalCount: 20;
    readonly recencyHours: 72;
    readonly sourceDiversity: 5;
};
declare const COVERAGE_WEIGHTS: {
    readonly signal: 0.4;
    readonly recency: 0.3;
    readonly diversity: 0.2;
    readonly reliability: 0.1;
};
declare const BAND_THRESHOLDS: {
    readonly HIGH: 70;
    readonly MEDIUM: 35;
};
declare const MIN_HISTORICAL_POINTS = 10;
/**
 * Compute raw coverage score.
 *
 * Normalizes each term to [0,1] using fixed caps.
 * Returns scalar coverageScore ∈ [0,1]
 *
 * DEFENSIVE: Guards against undefined/NaN inputs
 */
export declare function computeCoverageScore(input: CoverageInput): number;
/**
 * Compute relative coverage compared to historical baselines.
 *
 * INVARIANT: Does not affect probability computation
 * INVARIANT: Does not affect abstention logic
 * DEFENSIVE: Gracefully handles missing data, returns provisional results
 */
export declare function computeRelativeCoverage(params: {
    coverageScore: number;
    marketClass: MarketClass;
    region?: string;
}): RelativeCoverageResult;
/**
 * Compute full relative coverage from raw inputs.
 *
 * This is the main entry point for coverage computation.
 */
export declare function computeFullCoverage(params: {
    signalCount: number;
    recencyHours: number;
    sourceDiversity: number;
    avgSourceReliability: number;
    marketClass: MarketClass;
    region?: string;
}): RelativeCoverageResult;
/**
 * Fallback to absolute coverage if relative cannot be computed.
 *
 * Used for backward compatibility.
 */
export declare function computeAbsoluteCoverageFallback(input: CoverageInput): {
    band: CoverageBand;
    score: number;
    warning: string;
};
/**
 * Generate coverage snapshot for assessment output.
 */
export declare function generateCoverageSnapshot(result: RelativeCoverageResult): CoverageSnapshot;
/**
 * Get tooltip text for coverage display.
 */
export declare function getCoverageTooltip(): string;
/**
 * Get coverage band description.
 */
export declare function getCoverageBandDescription(band: CoverageBand): string;
/**
 * Seed baselines from historical data.
 *
 * Call this at startup with historical assessment data.
 */
export declare function seedBaselines(historicalData: Array<{
    marketClass: MarketClass;
    region?: string;
    coverageScore: number;
    timestamp: number;
}>): void;
/**
 * Get baseline statistics for debugging.
 */
export declare function getBaselineStats(): Map<string, {
    count: number;
    avgScore: number;
}>;
/**
 * Clear all baselines (for testing).
 */
export declare function clearBaselines(): void;
export { COVERAGE_CAPS, COVERAGE_WEIGHTS, BAND_THRESHOLDS, MIN_HISTORICAL_POINTS };
//# sourceMappingURL=relative-coverage.d.ts.map