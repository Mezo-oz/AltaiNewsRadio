"use strict";
/**
 * BRIER SCORE - Probability Scoring
 *
 * The Brier score measures the accuracy of probabilistic predictions.
 *
 * Formula: BS = (probability - outcome)²
 *
 * Where:
 * - probability: predicted probability (0-1)
 * - outcome: actual outcome (0 or 1)
 *
 * Properties:
 * - Range: [0, 1]
 * - Perfect prediction: 0
 * - Worst prediction: 1
 * - Lower is better
 *
 * This module contains ONLY pure functions with no side effects.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.BRIER_REFERENCE = void 0;
exports.computeBrier = computeBrier;
exports.computeBrierDetailed = computeBrierDetailed;
exports.computeMeanBrier = computeMeanBrier;
exports.computeBrierBatch = computeBrierBatch;
exports.bucketPredictions = bucketPredictions;
// ============================================================
// CORE COMPUTATION
// ============================================================
/**
 * Compute Brier score for a single prediction.
 *
 * This is a PURE FUNCTION with no side effects.
 *
 * @param probability - Predicted probability (0-1)
 * @param outcome - Actual outcome (0 or 1)
 * @returns Brier score (0-1, lower is better)
 *
 * @example
 * // Perfect YES prediction
 * computeBrier(1.0, 1) // → 0.0
 *
 * @example
 * // Perfect NO prediction
 * computeBrier(0.0, 0) // → 0.0
 *
 * @example
 * // Worst possible YES prediction
 * computeBrier(0.0, 1) // → 1.0
 *
 * @example
 * // Uncertain prediction, YES outcome
 * computeBrier(0.5, 1) // → 0.25
 */
function computeBrier(probability, outcome) {
    // Validate inputs
    if (probability < 0 || probability > 1) {
        throw new Error(`Invalid probability: ${probability}. Must be in [0, 1].`);
    }
    if (outcome !== 0 && outcome !== 1) {
        throw new Error(`Invalid outcome: ${outcome}. Must be 0 or 1.`);
    }
    // Brier score formula: (p - o)²
    const error = probability - outcome;
    return error * error;
}
/**
 * Compute Brier score with detailed metadata.
 *
 * @param probability - Predicted probability (0-1)
 * @param outcome - Actual outcome (0 or 1)
 * @returns Detailed result including score and diagnostics
 */
function computeBrierDetailed(probability, outcome) {
    const brierScore = computeBrier(probability, outcome);
    const absoluteError = Math.abs(probability - outcome);
    // Correct side: predicted >50% and outcome YES, or predicted <50% and outcome NO
    // Edge case: exactly 50% is considered "correct" for either outcome
    const correctSide = probability === 0.5 ||
        (probability > 0.5 && outcome === 1) ||
        (probability < 0.5 && outcome === 0);
    return {
        brierScore,
        probability,
        outcome,
        absoluteError,
        correctSide,
    };
}
// ============================================================
// AGGREGATION
// ============================================================
/**
 * Compute average Brier score across multiple predictions.
 *
 * @param scores - Array of individual Brier scores
 * @returns Mean Brier score
 */
function computeMeanBrier(scores) {
    if (scores.length === 0) {
        throw new Error('Cannot compute mean of empty array');
    }
    const sum = scores.reduce((acc, score) => acc + score, 0);
    return sum / scores.length;
}
/**
 * Batch compute Brier scores for multiple predictions.
 *
 * @param predictions - Array of {probability, outcome} pairs
 * @returns Array of Brier scores in same order
 */
function computeBrierBatch(predictions) {
    return predictions.map(p => computeBrier(p.probability, p.outcome));
}
// ============================================================
// CALIBRATION HELPERS
// ============================================================
/**
 * Bucket predictions by probability range for calibration analysis.
 *
 * @param predictions - Array of predictions with outcomes
 * @param bucketCount - Number of buckets (default 10 for deciles)
 * @returns Buckets with predicted vs actual rates
 */
function bucketPredictions(predictions, bucketCount = 10) {
    const bucketSize = 1 / bucketCount;
    const buckets = new Map();
    // Initialize buckets
    for (let i = 0; i < bucketCount; i++) {
        buckets.set(i, { sum: 0, outcomes: 0, count: 0 });
    }
    // Assign predictions to buckets
    for (const pred of predictions) {
        // Bucket index: floor(prob * bucketCount), capped at bucketCount-1
        const bucketIdx = Math.min(Math.floor(pred.probability * bucketCount), bucketCount - 1);
        const bucket = buckets.get(bucketIdx);
        bucket.sum += pred.probability;
        bucket.outcomes += pred.outcome;
        bucket.count += 1;
    }
    // Build result
    const result = [];
    for (let i = 0; i < bucketCount; i++) {
        const bucket = buckets.get(i);
        const bucketMin = i * bucketSize;
        const bucketMax = (i + 1) * bucketSize;
        const bucketMidpoint = (bucketMin + bucketMax) / 2;
        if (bucket.count === 0) {
            result.push({
                bucketMin,
                bucketMax,
                bucketMidpoint,
                count: 0,
                meanPredicted: bucketMidpoint,
                actualRate: 0,
                calibrationError: 0,
            });
        }
        else {
            const meanPredicted = bucket.sum / bucket.count;
            const actualRate = bucket.outcomes / bucket.count;
            const calibrationError = Math.abs(meanPredicted - actualRate);
            result.push({
                bucketMin,
                bucketMax,
                bucketMidpoint,
                count: bucket.count,
                meanPredicted,
                actualRate,
                calibrationError,
            });
        }
    }
    return result;
}
// ============================================================
// REFERENCE VALUES
// ============================================================
/**
 * Reference Brier scores for common baselines.
 *
 * Useful for contextualizing model performance.
 */
exports.BRIER_REFERENCE = {
    /** Always predict 50% - expected score for random binary outcomes */
    COIN_FLIP: 0.25,
    /** Climate-style baseline - predict base rate every time */
    // For a 50% base rate, this equals COIN_FLIP
    // For a 70% base rate: (0.7 - 1)² * 0.7 + (0.7 - 0)² * 0.3 = 0.21
    /** Perfect calibration threshold - below this is good */
    GOOD_THRESHOLD: 0.15,
    /** Excellent calibration threshold */
    EXCELLENT_THRESHOLD: 0.10,
};
//# sourceMappingURL=brier-score.js.map