/**
 * Indicator Saturation Tracking
 *
 * DESCRIPTIVE ONLY - No auto-weighting, no learning
 *
 * Purpose:
 * - Track how often indicators have fired recently
 * - Identify when an indicator is "saturated" (fired many times)
 * - Provide metadata for human analysts to interpret
 *
 * INVARIANT: This module does NOT modify probabilities
 * INVARIANT: This module does NOT auto-weight indicators
 * INVARIANT: All data is descriptive metadata only
 *
 * @version 1.0
 */
export type SaturationLevel = 'LOW' | 'MED' | 'HIGH';
export interface IndicatorObservation {
    indicatorId: string;
    observedAt: number;
    value: any;
    source?: string;
    context?: string;
}
export interface IndicatorSaturationMetadata {
    indicatorId: string;
    recentObservations: number;
    baselineExpectation: number;
    saturationLevel: SaturationLevel;
    observationWindow: number;
    lastObservedAt: number | null;
    firstObservedAt: number | null;
    observationRate: number;
    isAnomalous: boolean;
    metadata: {
        computedAt: number;
        windowDays: number;
    };
}
export interface SaturationTracker {
    indicatorId: string;
    observations: IndicatorObservation[];
    baselineExpectation: number;
    windowMs: number;
}
/**
 * Record an indicator observation.
 *
 * INVARIANT: Descriptive only - does not affect probabilities
 */
export declare function recordObservation(observation: IndicatorObservation): void;
/**
 * Get saturation metadata for an indicator.
 *
 * INVARIANT: Returns descriptive data only
 * INVARIANT: Does not modify any weights or probabilities
 */
export declare function getIndicatorSaturation(indicatorId: string, windowMs?: number): IndicatorSaturationMetadata;
/**
 * Get saturation metadata for multiple indicators.
 */
export declare function getMultipleIndicatorSaturation(indicatorIds: string[], windowMs?: number): Map<string, IndicatorSaturationMetadata>;
/**
 * Get all saturated indicators (HIGH level).
 */
export declare function getSaturatedIndicators(windowMs?: number): IndicatorSaturationMetadata[];
/**
 * Get all anomalous indicators.
 */
export declare function getAnomalousIndicators(windowMs?: number): IndicatorSaturationMetadata[];
/**
 * Format saturation metadata for assessment audit.
 *
 * INVARIANT: Descriptive only - for logging/display
 */
export declare function formatSaturationForAudit(saturationData: Map<string, IndicatorSaturationMetadata>): string;
/**
 * Clear all observations (for testing).
 */
export declare function clearAllObservations(): void;
/**
 * Set baseline expectation for an indicator type.
 */
export declare function setBaselineExpectation(indicatorType: string, expectation: number): void;
/**
 * Export saturation data for audit purposes.
 */
export declare function exportSaturationAudit(): {
    timestamp: number;
    indicators: IndicatorSaturationMetadata[];
    saturatedCount: number;
    anomalousCount: number;
};
//# sourceMappingURL=indicator-saturation.d.ts.map