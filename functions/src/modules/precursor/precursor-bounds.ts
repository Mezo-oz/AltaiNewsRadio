/**
 * Precursor Bounds Module
 * 
 * Provides probability bounds for precursor-only assessments.
 * 
 * INVARIANTS:
 * - PRECURSOR_ONLY assessments MUST be bounded
 * - Bounds are determined by market class
 * - Confidence MUST be forced to 'low'
 * - Pricing signal MUST be 'SPECULATIVE'
 * - No UNDERPRICED/OVERPRICED claims in T1
 * 
 * @version 1.1 - Added deterministic templates, bound pressure tracking
 */

import { logger } from 'firebase-functions';
import {
  PrecursorBounds,
  DEFAULT_PRECURSOR_BOUNDS,
  EvidenceTier,
  PrecursorBlock,
  PrecursorSummary,
  PrecursorSignal,
  UPGRADE_CONDITION_TEMPLATES,
  INVALIDATION_CONDITION_TEMPLATES,
  SignalDirection
} from './types';

// ============================================================
// BOUNDS RETRIEVAL
// ============================================================

/**
 * Get probability bounds for a precursor-only assessment.
 * 
 * @param marketClass - Market classification
 * @param marketType - Market type (optional)
 * @returns PrecursorBounds with min/max and reason
 */
export function getPrecursorBounds(
  marketClass?: string,
  marketType?: string
): PrecursorBounds {
  // Check for great power conflict (special case)
  if (marketType && isGreatPowerConflictType(marketType)) {
    return {
      ...DEFAULT_PRECURSOR_BOUNDS.great_power_conflict,
      marketClass: 'great_power_conflict'
    };
  }
  
  // Check market class
  if (marketClass && DEFAULT_PRECURSOR_BOUNDS[marketClass]) {
    return {
      ...DEFAULT_PRECURSOR_BOUNDS[marketClass],
      marketClass
    };
  }
  
  // Return default bounds
  return {
    ...DEFAULT_PRECURSOR_BOUNDS.DEFAULT,
    marketClass: marketClass || 'default'
  };
}

/**
 * Check if market type indicates great power conflict.
 */
function isGreatPowerConflictType(marketType: string): boolean {
  const gpTypes = ['nato_russia', 'us_china', 'nuclear', 'general_great_power'];
  return gpTypes.includes(marketType.toLowerCase());
}

// ============================================================
// BOUNDS ENFORCEMENT
// ============================================================

/**
 * Clamp probability to precursor bounds.
 * 
 * INVARIANT: If evidenceTier=PRECURSOR_ONLY, probability MUST be in [min, max]
 * 
 * @param probability - Raw probability (0-100)
 * @param bounds - Precursor bounds
 * @returns Clamped probability and whether clamping was applied
 */
export function clampToPrecursorBounds(
  probability: number,
  bounds: PrecursorBounds
): { clamped: number; wasApplied: boolean; direction: 'min' | 'max' | null } {
  const minPct = bounds.min * 100;
  const maxPct = bounds.max * 100;
  
  if (probability < minPct) {
    logger.info('[PrecursorBounds] Clamping to min bound', {
      original: probability,
      clamped: minPct,
      bounds
    });
    return { clamped: minPct, wasApplied: true, direction: 'min' };
  }
  
  if (probability > maxPct) {
    logger.info('[PrecursorBounds] Clamping to max bound', {
      original: probability,
      clamped: maxPct,
      bounds
    });
    return { clamped: maxPct, wasApplied: true, direction: 'max' };
  }
  
  return { clamped: probability, wasApplied: false, direction: null };
}

/**
 * Enforce all precursor-only constraints on assessment.
 * 
 * @param assessment - Assessment object to modify
 * @param tier - Evidence tier
 * @param bounds - Precursor bounds
 * @param signals - Precursor signals
 * @param summary - Precursor summary
 * @param marketClass - Market classification for templates
 * @returns Modified assessment with precursor constraints applied
 */
export function enforcePrecursorConstraints<T extends {
  probability: number;
  confidence: 'high' | 'medium' | 'low';
  pricing?: { signal: string; explanation: string; isMaterialDivergence: boolean };
}>(
  assessment: T,
  tier: EvidenceTier,
  bounds: PrecursorBounds,
  signals: PrecursorSignal[],
  summary: PrecursorSummary,
  marketClass?: string
): T & {
  evidenceTier: EvidenceTier;
  precursor?: PrecursorBlock;
} {
  // If not precursor-only, just add tier and return
  if (tier !== 'PRECURSOR_ONLY') {
    return {
      ...assessment,
      evidenceTier: tier
    };
  }
  
  // Clamp probability
  const { clamped } = clampToPrecursorBounds(assessment.probability, bounds);
  
  // Force confidence to low
  const confidence: 'low' = 'low';
  
  // Force pricing to SPECULATIVE (no UNDERPRICED/OVERPRICED in T1)
  const pricing = {
    signal: 'SPECULATIVE',
    explanation: `Precursor-only assessment based on indirect signals. ${assessment.pricing?.explanation || ''}`.trim(),
    isMaterialDivergence: false // Cannot claim divergence with only precursor evidence
  };
  
  // Determine bound pressure
  const boundPressure = determineBoundPressure(clamped, bounds);
  
  // Get signal types for template selection
  const signalTypes = new Set(signals.map(s => s.type));
  const effectiveClass = marketClass || bounds.marketClass || 'DEFAULT';
  
  // Generate deterministic conditions
  const upgradeConditions = generateUpgradeConditions(effectiveClass, signalTypes);
  const invalidationConditions = generateInvalidationConditions(
    effectiveClass,
    summary.netDirection
  );
  
  // Check for flags/warnings
  const flags: string[] = [];
  
  if (boundPressure === 'AT_MAX') {
    flags.push('PROBABILITY_AT_UPPER_BOUND');
  }
  if (boundPressure === 'AT_MIN') {
    flags.push('PROBABILITY_AT_LOWER_BOUND');
  }
  if (signals.some(s => s.type === 'NEGATIVE_EVIDENCE')) {
    flags.push('NEGATIVE_EVIDENCE_PRESENT');
  }
  
  // Build precursor block
  const precursor: PrecursorBlock = {
    enabled: true,
    signalsUsed: signals,
    summary,
    bounds,
    upgradeConditions,
    invalidationConditions,
    boundPressure,
    flags: flags.length > 0 ? flags : undefined
  };
  
  logger.info('[PrecursorBounds] Constraints enforced', {
    originalProbability: assessment.probability,
    clampedProbability: clamped,
    originalConfidence: assessment.confidence,
    forcedConfidence: 'low',
    originalPricing: assessment.pricing?.signal,
    forcedPricing: 'SPECULATIVE',
    boundPressure,
    flags
  });
  
  return {
    ...assessment,
    probability: clamped,
    confidence,
    pricing,
    evidenceTier: tier,
    precursor
  };
}

// ============================================================
// DETERMINISTIC CONDITION GENERATION
// ============================================================

/**
 * Generate upgrade conditions from deterministic templates.
 * NEVER uses LLM - purely template-based selection.
 * 
 * @param marketClass - Market classification
 * @param signalTypes - Signal types present
 */
function generateUpgradeConditions(
  marketClass: string,
  signalTypes: Set<string>
): string[] {
  // Get templates for market class or fallback to DEFAULT
  const templates = UPGRADE_CONDITION_TEMPLATES[marketClass] || UPGRADE_CONDITION_TEMPLATES.DEFAULT;
  
  // Return first 3-4 most relevant conditions
  return templates.slice(0, 4);
}

/**
 * Generate invalidation conditions from deterministic templates.
 * NEVER uses LLM - purely template-based selection.
 * 
 * @param marketClass - Market classification  
 * @param predominantDirection - UP or DOWN direction
 */
function generateInvalidationConditions(
  marketClass: string,
  predominantDirection: SignalDirection | 'NEUTRAL'
): string[] {
  // Get templates for market class or fallback to DEFAULT
  const templates = INVALIDATION_CONDITION_TEMPLATES[marketClass] || INVALIDATION_CONDITION_TEMPLATES.DEFAULT;
  
  // Select based on predominant direction
  const direction = predominantDirection === 'NEUTRAL' ? 'UP' : predominantDirection;
  const directionTemplates = templates[direction] || templates.UP;
  
  // Return first 3-4 conditions
  return directionTemplates.slice(0, 4);
}

/**
 * Determine bound pressure indicator.
 * Shows if probability is near boundary edges.
 */
function determineBoundPressure(
  probability: number,
  bounds: PrecursorBounds
): 'AT_MAX' | 'AT_MIN' | 'MID' {
  const minPct = bounds.min * 100;
  const maxPct = bounds.max * 100;
  const range = maxPct - minPct;
  const buffer = range * 0.15; // 15% of range is "near edge"
  
  if (probability >= maxPct - buffer) {
    return 'AT_MAX';
  }
  if (probability <= minPct + buffer) {
    return 'AT_MIN';
  }
  return 'MID';
}

// ============================================================
// VALIDATION
// ============================================================

/**
 * Validate that precursor constraints are properly applied.
 */
export function validatePrecursorConstraints(assessment: {
  probability: number;
  confidence: string;
  evidenceTier?: EvidenceTier;
  precursor?: PrecursorBlock;
  pricing?: { signal: string };
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  // Only validate if precursor-only
  if (assessment.evidenceTier !== 'PRECURSOR_ONLY') {
    return { valid: true, errors: [] };
  }
  
  // Must have precursor block
  if (!assessment.precursor) {
    errors.push('PRECURSOR_ONLY assessment missing precursor block');
  }
  
  // Confidence must be low
  if (assessment.confidence !== 'low') {
    errors.push(`PRECURSOR_ONLY assessment has confidence='${assessment.confidence}' (must be 'low')`);
  }
  
  // Pricing must be SPECULATIVE
  if (assessment.pricing && assessment.pricing.signal !== 'SPECULATIVE') {
    errors.push(`PRECURSOR_ONLY assessment has pricing.signal='${assessment.pricing.signal}' (must be 'SPECULATIVE')`);
  }
  
  // Check bounds if present
  if (assessment.precursor?.bounds) {
    const { min, max } = assessment.precursor.bounds;
    const prob = assessment.probability / 100;
    
    if (prob < min - 0.001 || prob > max + 0.001) {
      errors.push(`Probability ${assessment.probability}% outside bounds [${min * 100}%, ${max * 100}%]`);
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

// ============================================================
// EXPORTS
// ============================================================

export { isGreatPowerConflictType };
