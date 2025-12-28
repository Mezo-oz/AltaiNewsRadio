/**
 * Brier Score Computation (V1.1)
 *
 * Computes Brier score and directional accuracy for a resolved market.
 *
 * INVARIANT: This is shadow scoring - READ-ONLY, no feedback.
 * Scores are written to /shadow_scores/, never to beliefs or markets.
 */
/**
 * Compute Brier score for a single prediction
 *
 * Brier Score = (forecast - outcome)²
 * - forecast: probability as 0-1
 * - outcome: 1 for YES, 0 for NO
 *
 * Range: 0 (perfect) to 1 (worst)
 */
export declare function computeBrierScore(forecastProbability: number, // 0-100 scale
outcome: 0 | 1): number;
/**
 * Compute directional correctness
 *
 * Returns true if:
 * - forecast >= 50% and outcome = YES, or
 * - forecast < 50% and outcome = NO
 */
export declare function computeDirectionalCorrectness(forecastProbability: number, // 0-100 scale
outcome: 0 | 1): boolean;
/**
 * Compute confidence (how far from 50%)
 */
export declare function computeConfidence(forecastProbability: number): number;
export interface ScoreMarketResult {
    scored: boolean;
    reason?: string;
    brierScore?: number;
    directionalCorrect?: boolean;
}
/**
 * Score a single resolved market
 *
 * Writes:
 * - /shadow_scores/{marketId}/brier
 * - /shadow_scores/{marketId}/directional
 */
export declare function scoreSingleMarket(resolutionId: string, runContextId: string): Promise<ScoreMarketResult>;
export interface ScoreAllResult {
    scored: number;
    skipped: number;
    void: number;
    unscorable: number;
    alreadyScored: number;
    errors: number;
}
/**
 * Score all unscored resolved markets
 */
export declare function scoreAllUnscored(runContextId: string): Promise<ScoreAllResult>;
//# sourceMappingURL=computeBrier.d.ts.map