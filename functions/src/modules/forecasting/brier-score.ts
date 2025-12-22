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

// ============================================================
// TYPES
// ============================================================

/**
 * Binary outcome (YES = 1, NO = 0)
 */
export type BinaryOutcome = 0 | 1;

/**
 * Result of Brier score computation with metadata.
 */
export interface BrierScoreResult {
  /** The computed Brier score (0-1, lower is better) */
  brierScore: number;
  
  /** Input probability (0-1) */
  probability: number;
  
  /** Actual outcome */
  outcome: BinaryOutcome;
  
  /** Absolute error |probability - outcome| */
  absoluteError: number;
  
  /** Whether prediction was on correct side (prob > 0.5 matched outcome) */
  correctSide: boolean;
}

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
export function computeBrier(probability: number, outcome: BinaryOutcome): number {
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
export function computeBrierDetailed(
  probability: number,
  outcome: BinaryOutcome
): BrierScoreResult {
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
export function computeMeanBrier(scores: number[]): number {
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
export function computeBrierBatch(
  predictions: Array<{ probability: number; outcome: BinaryOutcome }>
): number[] {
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
export function bucketPredictions(
  predictions: Array<{ probability: number; outcome: BinaryOutcome }>,
  bucketCount: number = 10
): Array<{
  bucketMin: number;
  bucketMax: number;
  bucketMidpoint: number;
  count: number;
  meanPredicted: number;
  actualRate: number;
  calibrationError: number;
}> {
  const bucketSize = 1 / bucketCount;
  const buckets: Map<number, { sum: number; outcomes: number; count: number }> = new Map();
  
  // Initialize buckets
  for (let i = 0; i < bucketCount; i++) {
    buckets.set(i, { sum: 0, outcomes: 0, count: 0 });
  }
  
  // Assign predictions to buckets
  for (const pred of predictions) {
    // Bucket index: floor(prob * bucketCount), capped at bucketCount-1
    const bucketIdx = Math.min(
      Math.floor(pred.probability * bucketCount),
      bucketCount - 1
    );
    
    const bucket = buckets.get(bucketIdx)!;
    bucket.sum += pred.probability;
    bucket.outcomes += pred.outcome;
    bucket.count += 1;
  }
  
  // Build result
  const result: Array<{
    bucketMin: number;
    bucketMax: number;
    bucketMidpoint: number;
    count: number;
    meanPredicted: number;
    actualRate: number;
    calibrationError: number;
  }> = [];
  
  for (let i = 0; i < bucketCount; i++) {
    const bucket = buckets.get(i)!;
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
    } else {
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
export const BRIER_REFERENCE = {
  /** Always predict 50% - expected score for random binary outcomes */
  COIN_FLIP: 0.25,
  
  /** Climate-style baseline - predict base rate every time */
  // For a 50% base rate, this equals COIN_FLIP
  // For a 70% base rate: (0.7 - 1)² * 0.7 + (0.7 - 0)² * 0.3 = 0.21
  
  /** Perfect calibration threshold - below this is good */
  GOOD_THRESHOLD: 0.15,
  
  /** Excellent calibration threshold */
  EXCELLENT_THRESHOLD: 0.10,
} as const;
