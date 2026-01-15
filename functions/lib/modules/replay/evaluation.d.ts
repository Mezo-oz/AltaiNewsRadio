/**
 * EVALUATION METRICS
 *
 * Computes Brier scores, calibration buckets, and other evaluation metrics.
 *
 * SAFETY: This module is STRICTLY READ-ONLY:
 * - Never modifies base rates
 * - Never modifies parameters
 * - Never modifies assessment paths
 * - All outputs go to /metrics/evaluation/{date}
 */
import { EvaluationMetrics } from './types';
/**
 * Compute Brier score for a single prediction.
 *
 * Brier Score = (probability - outcome)²
 * Lower is better. Range: [0, 1]
 */
export declare function computeBrierScore(probability: number, outcome: 0 | 1): number;
/**
 * Compute average Brier score for multiple predictions.
 */
export declare function computeAverageBrierScore(predictions: Array<{
    probability: number;
    outcome: 0 | 1;
}>): number;
/**
 * Compute calibration buckets.
 *
 * Groups predictions by probability range (0-10%, 10-20%, ..., 90-100%)
 * and compares predicted probability to actual outcome rate.
 */
export declare function computeCalibrationBuckets(predictions: Array<{
    probability: number;
    outcome: 0 | 1;
}>): Array<{
    bucket: string;
    predicted: number;
    actual: number;
    count: number;
}>;
/**
 * Run a full evaluation across all resolved markets.
 *
 * This function:
 * 1. Gets all resolved markets from /market_outcomes/
 * 2. Gets the latest replay (or assessment) for each market
 * 3. Computes Brier scores and calibration
 * 4. Stores results in /metrics/evaluation/{date}
 *
 * SAFETY: This is STRICTLY READ-ONLY with respect to:
 * - Assessment paths
 * - Model parameters
 * - Base rates
 */
export declare function runEvaluation(date?: string): Promise<EvaluationMetrics>;
/**
 * Get historical evaluation metrics.
 */
export declare function getEvaluationHistory(startDate: string, endDate: string): Promise<EvaluationMetrics[]>;
//# sourceMappingURL=evaluation.d.ts.map