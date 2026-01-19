/**
 * REGRESSION TEST THRESHOLDS
 *
 * Defines acceptable variation between expected and actual probe outputs.
 * These are intentionally tight — we want to catch drift early.
 *
 * v1.1 - Added confidence inflation guard
 */

export const THRESHOLDS = {
  // ═══════════════════════════════════════════════════════════════════════════
  // NUMERIC TOLERANCES (percentage points)
  // ═══════════════════════════════════════════════════════════════════════════

  delta: 2,                    // ±2pp
  probeProbability: 2,         // ±2pp

  // ═══════════════════════════════════════════════════════════════════════════
  // CATEGORICAL TOLERANCES
  // ═══════════════════════════════════════════════════════════════════════════

  // Confidence can drift by at most 1 level
  confidenceLevels: ['very_low', 'low', 'moderate', 'high'] as const,
  maxConfidenceDrift: 1,       // e.g., low → moderate OK, low → high FAIL

  // ═══════════════════════════════════════════════════════════════════════════
  // HARD FAILURES (no tolerance)
  // ═══════════════════════════════════════════════════════════════════════════

  requireExactMatch: [
    'flags.largeDeviation',
    'flags.marketDisagreement',
    'flags.lowConfidence',
    'flags.noAdjustment',
    'flags.baseRateOverridden',
    'decision.shouldRunFullAssessment'
  ],

  // ═══════════════════════════════════════════════════════════════════════════
  // PATHOLOGY GUARDS
  // ═══════════════════════════════════════════════════════════════════════════

  // Confidence inflation with small delta is a classic LLM pathology
  // |delta| <= this AND confidence == 'high' → FAIL
  maxDeltaForHighConfidence: 2
};

/**
 * Confidence level index for comparison
 */
export function getConfidenceIndex(level: string): number {
  const idx = THRESHOLDS.confidenceLevels.indexOf(level as any);
  return idx >= 0 ? idx : 0;
}

/**
 * Check if confidence drift is within tolerance
 */
export function isConfidenceDriftAcceptable(expected: string, actual: string): boolean {
  const expectedIdx = getConfidenceIndex(expected);
  const actualIdx = getConfidenceIndex(actual);
  return Math.abs(expectedIdx - actualIdx) <= THRESHOLDS.maxConfidenceDrift;
}

/**
 * Check for confidence inflation pathology
 * High confidence with tiny delta is suspicious
 */
export function hasConfidenceInflationPathology(delta: number, confidence: string): boolean {
  return Math.abs(delta) <= THRESHOLDS.maxDeltaForHighConfidence && confidence === 'high';
}
