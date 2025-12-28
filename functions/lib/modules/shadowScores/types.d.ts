/**
 * Shadow Scoring Types (V1.1)
 *
 * Paths:
 * - /shadow_scores/{marketId}/brier
 * - /shadow_scores/{marketId}/directional
 * - /shadow_scores/_calibration/{bucket}
 * - /shadow_scores/_calibration/summary
 *
 * INVARIANT: Shadow scores are read-only computations.
 * They never feed back into beliefs or learning.
 */
export interface BrierScoreV1 {
    schemaVersion: 1;
    marketId: string;
    region: string;
    brierScore: number;
    forecastProbability: number;
    outcome: 0 | 1;
    snapshotId: string;
    snapshotType: "POST_UPDATE" | "PRE_UPDATE";
    resolutionId: string;
    runContextId: string;
    scoredAt: string;
    systemVersion: string;
}
export interface DirectionalScoreV1 {
    schemaVersion: 1;
    marketId: string;
    region: string;
    correct: boolean;
    forecastProbability: number;
    outcome: 0 | 1;
    confidence: number;
    snapshotId: string;
    resolutionId: string;
    scoredAt: string;
    systemVersion: string;
}
export type CalibrationBucketName = "0.0-0.1" | "0.1-0.2" | "0.2-0.3" | "0.3-0.4" | "0.4-0.5" | "0.5-0.6" | "0.6-0.7" | "0.7-0.8" | "0.8-0.9" | "0.9-1.0";
export interface CalibrationBucketV1 {
    schemaVersion: 1;
    bucket: CalibrationBucketName;
    marketCount: number;
    yesCount: number;
    expectedFrequency: number;
    observedFrequency: number;
    calibrationError: number;
    marketIds: string[];
    computedAt: string;
    systemVersion: string;
    runContextId: string;
}
export interface CalibrationSummaryV1 {
    schemaVersion: 1;
    overconfidenceScore: number;
    underconfidenceScore: number;
    netBias: number;
    meanBrierScore: number;
    totalMarkets: number;
    voidedMarkets: number;
    unscorableMarkets: number;
    computedAt: string;
    systemVersion: string;
    runContextId: string;
}
export interface ShadowScoringRun {
    runId: string;
    runContextId: string;
    startedAt: string;
    completedAt: string;
    marketsScored: number;
    marketsSkipped: number;
    marketsVoid: number;
    marketsUnscorable: number;
    errors: string[];
    systemVersion: string;
}
/**
 * Determine which calibration bucket a probability falls into
 */
export declare function getBucketForProbability(probability: number): CalibrationBucketName;
/**
 * Get the midpoint of a calibration bucket
 */
export declare function getBucketMidpoint(bucket: CalibrationBucketName): number;
/**
 * All bucket names for iteration
 */
export declare const ALL_CALIBRATION_BUCKETS: CalibrationBucketName[];
//# sourceMappingURL=types.d.ts.map