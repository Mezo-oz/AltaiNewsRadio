/**
 * REGRESSION TEST THRESHOLDS
 *
 * Defines acceptable variation between expected and actual probe outputs.
 * These are intentionally tight — we want to catch drift early.
 *
 * v1.1 - Added confidence inflation guard
 */
export declare const THRESHOLDS: {
    delta: number;
    probeProbability: number;
    confidenceLevels: readonly ["very_low", "low", "moderate", "high"];
    maxConfidenceDrift: number;
    requireExactMatch: string[];
    maxDeltaForHighConfidence: number;
};
/**
 * Confidence level index for comparison
 */
export declare function getConfidenceIndex(level: string): number;
/**
 * Check if confidence drift is within tolerance
 */
export declare function isConfidenceDriftAcceptable(expected: string, actual: string): boolean;
/**
 * Check for confidence inflation pathology
 * High confidence with tiny delta is suspicious
 */
export declare function hasConfidenceInflationPathology(delta: number, confidence: string): boolean;
//# sourceMappingURL=thresholds.d.ts.map