/**
 * LOW-EVIDENCE FALLBACK FORECAST GENERATOR
 * 
 * When precursor tier returns NONE but base rate exists, produce a bounded
 * low-confidence forecast instead of abstaining indefinitely.
 * 
 * HARD CONSTRAINTS:
 * - confidence must always be "low"
 * - evidenceTier = "WEAK"
 * - fallbackUsed: true required
 * - Probability defaults to base rate; ±5% only if weak signals exist
 * - If no base rate exists, abstain as before
 * - No trend extrapolation, no narrative-driven shifts
 * 
 * @version 4.4
 */

import { logger } from 'firebase-functions';
import { classifyEventClass, EpistemicEventClass, EPISTEMIC_PRIORS } from '../epistemic-guardrails';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface FallbackForecastResult {
  success: true;
  marketId: string;
  region: string;
  probability: number;
  confidence: 'low';
  evidenceTier: 'WEAK';
  fallbackUsed: true;
  fallbackReason: string;
  baseRate: number;
  eventClass: EpistemicEventClass;
  explanation: string;
  timestamp: number;
  _note: string;
}

export interface FallbackAbstentionResult {
  success: false;
  status: 'ABSTAINED';
  marketId: string;
  region: string;
  reason: string;
  _note: string;
}

export type FallbackResult = FallbackForecastResult | FallbackAbstentionResult;

// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════

const MAX_DELTA = 0.05;  // ±5% max adjustment
const MIN_PROBABILITY = 0.05;
const MAX_PROBABILITY = 0.95;

// ═══════════════════════════════════════════════════════════════════════════════
// FALLBACK GENERATOR
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Generate a bounded low-evidence fallback forecast when tier=NONE.
 * 
 * INVARIANTS:
 * - confidence is ALWAYS "low"
 * - evidenceTier is ALWAYS "WEAK"
 * - fallbackUsed is ALWAYS true
 * - probability is clamped to [0.05, 0.95]
 * - delta from base rate is at most ±5%
 */
export function generateFallbackForecast(
  marketId: string,
  region: string,
  marketQuestion: string,
  weakSignalCount: number = 0,
  weakNetDirection: 'UP' | 'DOWN' | 'NEUTRAL' = 'NEUTRAL'
): FallbackResult {
  const eventClass = classifyEventClass(marketQuestion);
  const priors = EPISTEMIC_PRIORS[eventClass];
  
  if (!priors || priors.baseRatePrior === undefined) {
    logger.warn('[V4 Fallback] No base rate available, abstaining', {
      marketId, region, eventClass
    });
    return {
      success: false,
      status: 'ABSTAINED',
      marketId,
      region,
      reason: `No base rate available for event class: ${eventClass}`,
      _note: 'Fallback requires base rate. Abstention preserved.'
    };
  }
  
  const baseRate = priors.baseRatePrior;
  
  // Calculate probability adjustment (±5% max)
  let delta = 0;
  if (weakSignalCount > 0 && weakNetDirection !== 'NEUTRAL') {
    const signalFactor = Math.min(weakSignalCount, 3) / 3;
    delta = MAX_DELTA * signalFactor * (weakNetDirection === 'UP' ? 1 : -1);
  }
  
  // Calculate and clamp probability
  let probability = baseRate + delta;
  probability = Math.max(MIN_PROBABILITY, Math.min(MAX_PROBABILITY, probability));
  probability = Math.round(probability * 100) / 100;
  
  const explanation = generateFallbackExplanation(
    eventClass,
    baseRate,
    probability,
    weakSignalCount,
    weakNetDirection
  );
  
  logger.info('[V4 Fallback] Generated low-evidence forecast', {
    marketId, region, eventClass, baseRate, delta, probability,
    weakSignalCount, weakNetDirection
  });
  
  return {
    success: true,
    marketId,
    region,
    probability,
    confidence: 'low',
    evidenceTier: 'WEAK',
    fallbackUsed: true,
    fallbackReason: 'NO_RELEVANT_SIGNALS',
    baseRate,
    eventClass,
    explanation,
    timestamp: Date.now(),
    _note: 'Low-evidence fallback forecast anchored to historical base rate.'
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXPLANATION GENERATOR
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Generate explicit explanation text for fallback forecasts.
 * This is NOT cosmetic - it is trust-preserving.
 */
function generateFallbackExplanation(
  eventClass: EpistemicEventClass,
  baseRate: number,
  probability: number,
  weakSignalCount: number,
  weakNetDirection: 'UP' | 'DOWN' | 'NEUTRAL'
): string {
  const baseRatePercent = Math.round(baseRate * 100);
  const probPercent = Math.round(probability * 100);
  
  const priors = EPISTEMIC_PRIORS[eventClass];
  const factContext = priors?.facts?.[0] || 'Historical precedent informs this estimate.';
  
  let explanation = `No direct precursor or confirmatory signals were detected. ` +
    `Given the absence of relevant indicators, this assessment issues a low-confidence forecast ` +
    `anchored to the historical base rate of ${baseRatePercent}% for ${eventClass.replace(/_/g, ' ').toLowerCase()} events.`;
  
  if (weakSignalCount > 0 && weakNetDirection !== 'NEUTRAL') {
    const direction = weakNetDirection === 'UP' ? 'upward' : 'downward';
    explanation += ` ${weakSignalCount} weak contextual signal(s) with net ${direction} direction ` +
      `produced a modest adjustment to ${probPercent}%.`;
  }
  
  explanation += ` ${factContext}`;
  explanation += ` This forecast should be treated with appropriate skepticism pending concrete evidence.`;
  
  return explanation;
}
