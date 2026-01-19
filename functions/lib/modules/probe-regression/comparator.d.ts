/**
 * PROBE OUTPUT COMPARATOR
 *
 * Compares actual probe output to expected baseline.
 * Returns detailed diff report.
 *
 * v1.1 - Added field normalization, baseRateOverridden check, confidence inflation guard
 */
import { ProbeOutput, ProbeDecision, ProbeFlags } from '../probe-mode/types';
export interface ExpectedBaseline {
    delta: number;
    probeProbability: number;
    probeConfidence: 'very_low' | 'low' | 'moderate' | 'high';
    flags: {
        largeDeviation: boolean;
        marketDisagreement: boolean;
        lowConfidence: boolean;
        noAdjustment: boolean;
        baseRateOverridden: boolean;
    };
    decision: {
        shouldRunFullAssessment: boolean;
        reason: string;
    };
    evidenceDirections?: ('up' | 'down' | 'neutral')[];
}
/**
 * Normalized probe output with consistent field names
 * Handles v1.0 (finalProbability/confidence) and v1.1 (probeProbability/probeConfidence)
 */
export interface NormalizedProbeOutput {
    marketId: string;
    baseRate: number;
    delta: number;
    probeProbability: number;
    probeConfidence: 'very_low' | 'low' | 'moderate' | 'high';
    evidenceEvaluations: {
        id: string;
        direction: 'up' | 'down' | 'neutral';
        justification: string;
    }[];
    deltaRationale: string;
    caveats: string[];
    flags: ProbeFlags;
}
export interface ComparisonDiff {
    field: string;
    expected: any;
    actual: any;
    reason: string;
    severity: 'warning' | 'failure';
}
export interface ComparisonResult {
    fixture: string;
    status: 'PASS' | 'FAIL' | 'WARN';
    diffs: ComparisonDiff[];
    summary: string;
}
/**
 * Normalize probe output to consistent field names.
 * Handles both v1.0 and v1.1 field naming conventions.
 *
 * v1.0 used: finalProbability, confidence
 * v1.1 uses: probeProbability, probeConfidence
 */
export declare function normalizeProbeOutput(probe: ProbeOutput): NormalizedProbeOutput;
export declare function compareProbeOutput(fixture: string, expected: ExpectedBaseline, actual: NormalizedProbeOutput, actualDecision: ProbeDecision): ComparisonResult;
//# sourceMappingURL=comparator.d.ts.map