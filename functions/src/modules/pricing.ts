/**
 * PRICING CLASSIFICATION MODULE
 * 
 * Centralized logic for comparing AIE probability vs market probability
 * and generating consistent pricing signals.
 * 
 * CRITICAL FIX: Ensures probabilities are normalized before comparison
 * and introduces FAIR state for near-equal probabilities.
 * 
 * @version 1.0.0
 */

import { logger } from 'firebase-functions';

// ════════════════════════════════════════════════════════════════════════════════
// CONFIGURATION
// ════════════════════════════════════════════════════════════════════════════════

/**
 * Epsilon for FAIR classification (1 percentage point = 0.01 in decimal)
 * Markets within this threshold are considered FAIR/ALIGNED
 */
export const PRICING_EPSILON = 0.01;  // 1 percentage point

/**
 * Pricing classification states
 */
export type PricingSignal = 'FAIR' | 'UNDERPRICED' | 'OVERPRICED';

/**
 * Result of pricing comparison
 */
export interface PricingResult {
  /** Pricing signal: FAIR, UNDERPRICED, or OVERPRICED */
  signal: PricingSignal;
  
  /** AIE probability normalized to 0-1 decimal */
  aieDecimal: number;
  
  /** Market probability normalized to 0-1 decimal */
  marketDecimal: number;
  
  /** Difference (AIE - Market) in decimal */
  deltaDecimal: number;
  
  /** Difference in percentage points (for display) */
  deltaPP: number;
  
  /** Human-readable explanation */
  explanation: string;
  
  /** Whether this represents a material pricing inefficiency */
  isMaterialDivergence: boolean;
}

// ════════════════════════════════════════════════════════════════════════════════
// NORMALIZATION FUNCTIONS
// ════════════════════════════════════════════════════════════════════════════════

/**
 * Normalize AIE probability (0-100) to decimal (0-1)
 * 
 * AIE stores probabilities as 0-100 integers internally.
 * This converts to 0-1 decimal for consistent comparison.
 */
export function normalizeAIE(aieProbability: number): number {
  // Handle edge cases
  if (typeof aieProbability !== 'number' || isNaN(aieProbability)) {
    logger.warn('[Pricing] Invalid AIE probability, defaulting to 0.5');
    return 0.5;
  }
  
  // AIE uses 0-100 internally
  const decimal = aieProbability / 100;
  
  // Clamp to valid range
  return Math.max(0, Math.min(1, decimal));
}

/**
 * Normalize market probability to decimal (0-1)
 * 
 * Polymarket already uses 0-1, but this handles edge cases
 * and ensures consistency.
 */
export function normalizeMarket(marketProbability: number): number {
  // Handle edge cases
  if (typeof marketProbability !== 'number' || isNaN(marketProbability)) {
    logger.warn('[Pricing] Invalid market probability, defaulting to 0.5');
    return 0.5;
  }
  
  // If value is > 1, assume it's in 0-100 format and convert
  if (marketProbability > 1) {
    logger.warn(`[Pricing] Market probability ${marketProbability} > 1, converting from 0-100 format`);
    return Math.max(0, Math.min(1, marketProbability / 100));
  }
  
  // Clamp to valid range
  return Math.max(0, Math.min(1, marketProbability));
}

// ════════════════════════════════════════════════════════════════════════════════
// PRICING CLASSIFICATION
// ════════════════════════════════════════════════════════════════════════════════

/**
 * Classify pricing based on normalized probabilities
 * 
 * CRITICAL LOGIC:
 * 1. Normalize both probabilities to 0-1 decimal
 * 2. Compare with epsilon tolerance for FAIR
 * 3. Only classify UNDER/OVERPRICED when difference is material
 * 
 * @param aieProbability - AIE probability (0-100 scale)
 * @param marketProbability - Market probability (0-1 scale)
 * @param epsilon - Tolerance for FAIR classification (default: 0.01 = 1pp)
 */
export function classifyPricing(
  aieProbability: number,
  marketProbability: number,
  epsilon: number = PRICING_EPSILON
): PricingResult {
  // Step 1: Normalize to decimals
  const aieDecimal = normalizeAIE(aieProbability);
  const marketDecimal = normalizeMarket(marketProbability);
  
  // Step 2: Calculate delta
  const deltaDecimal = aieDecimal - marketDecimal;
  const deltaPP = Math.round(deltaDecimal * 100);  // Percentage points for display
  
  // Step 3: Classify with epsilon tolerance
  let signal: PricingSignal;
  let explanation: string;
  let isMaterialDivergence: boolean;
  
  if (Math.abs(deltaDecimal) < epsilon) {
    // FAIR: Within epsilon tolerance
    signal = 'FAIR';
    explanation = 'Altai model and market consensus are aligned. No material pricing inefficiency detected.';
    isMaterialDivergence = false;
  } else if (deltaDecimal > 0) {
    // UNDERPRICED: AIE thinks YES is more likely than market
    signal = 'UNDERPRICED';
    explanation = `Altai model estimates ${(aieDecimal * 100).toFixed(0)}% probability, while market prices ${(marketDecimal * 100).toFixed(0)}%. This ${Math.abs(deltaPP)}pp gap suggests the market may underestimate the YES outcome.`;
    isMaterialDivergence = true;
  } else {
    // OVERPRICED: AIE thinks YES is less likely than market
    signal = 'OVERPRICED';
    explanation = `Altai model estimates ${(aieDecimal * 100).toFixed(0)}% probability, while market prices ${(marketDecimal * 100).toFixed(0)}%. This ${Math.abs(deltaPP)}pp gap suggests the market may overestimate the YES outcome.`;
    isMaterialDivergence = true;
  }
  
  return {
    signal,
    aieDecimal,
    marketDecimal,
    deltaDecimal,
    deltaPP,
    explanation,
    isMaterialDivergence
  };
}

/**
 * Get pricing signal only (lightweight)
 */
export function getPricingSignal(
  aieProbability: number,
  marketProbability: number,
  epsilon: number = PRICING_EPSILON
): PricingSignal {
  return classifyPricing(aieProbability, marketProbability, epsilon).signal;
}

/**
 * Check if pricing represents a material divergence
 */
export function isMaterialDivergence(
  aieProbability: number,
  marketProbability: number,
  epsilon: number = PRICING_EPSILON
): boolean {
  return classifyPricing(aieProbability, marketProbability, epsilon).isMaterialDivergence;
}

// ════════════════════════════════════════════════════════════════════════════════
// API OUTPUT HELPERS
// ════════════════════════════════════════════════════════════════════════════════

/**
 * Format pricing data for API response
 * 
 * Provides consistent, normalized output for external APIs.
 * All probabilities are in 0-1 decimal format.
 */
export function formatPricingForAPI(
  aieProbability: number,
  marketProbability: number
): {
  probabilityAIE: number;
  probabilityMarket: number;
  divergence: number;
  pricing: PricingSignal;
  pricingExplanation: string;
  probabilityUnit: 'decimal';
} {
  const result = classifyPricing(aieProbability, marketProbability);
  
  return {
    probabilityAIE: result.aieDecimal,
    probabilityMarket: result.marketDecimal,
    divergence: result.deltaDecimal,
    pricing: result.signal,
    pricingExplanation: result.explanation,
    probabilityUnit: 'decimal'
  };
}

/**
 * Get display-friendly text for pricing signal
 */
export function getPricingDisplayText(signal: PricingSignal): string {
  switch (signal) {
    case 'FAIR':
      return 'ALIGNED';
    case 'UNDERPRICED':
      return 'BULLISH';
    case 'OVERPRICED':
      return 'BEARISH';
    default:
      return 'UNKNOWN';
  }
}

/**
 * Get emoji indicator for pricing signal
 */
export function getPricingEmoji(signal: PricingSignal): string {
  switch (signal) {
    case 'FAIR':
      return '◆';
    case 'UNDERPRICED':
      return '▲';
    case 'OVERPRICED':
      return '▼';
    default:
      return '?';
  }
}

// ════════════════════════════════════════════════════════════════════════════════
// VALIDATION
// ════════════════════════════════════════════════════════════════════════════════

/**
 * Test cases for pricing logic validation
 * 
 * Run these to verify the logic is correct:
 * - 3% vs 3% → FAIR
 * - 4% vs 3% → UNDERPRICED  
 * - 2% vs 3% → OVERPRICED
 */
export function validatePricingLogic(): { passed: boolean; results: string[] } {
  const results: string[] = [];
  let passed = true;
  
  // Test 1: 3% vs 3% → FAIR
  const test1 = classifyPricing(3, 0.03);
  if (test1.signal !== 'FAIR') {
    results.push(`❌ Test 1 FAILED: 3% vs 3% expected FAIR, got ${test1.signal}`);
    passed = false;
  } else {
    results.push(`✓ Test 1 PASSED: 3% vs 3% → FAIR`);
  }
  
  // Test 2: 4% vs 3% → UNDERPRICED (AIE higher)
  const test2 = classifyPricing(4, 0.03);
  if (test2.signal !== 'UNDERPRICED') {
    results.push(`❌ Test 2 FAILED: 4% vs 3% expected UNDERPRICED, got ${test2.signal}`);
    passed = false;
  } else {
    results.push(`✓ Test 2 PASSED: 4% vs 3% → UNDERPRICED`);
  }
  
  // Test 3: 2% vs 3% → OVERPRICED (AIE lower)
  const test3 = classifyPricing(2, 0.03);
  if (test3.signal !== 'OVERPRICED') {
    results.push(`❌ Test 3 FAILED: 2% vs 3% expected OVERPRICED, got ${test3.signal}`);
    passed = false;
  } else {
    results.push(`✓ Test 3 PASSED: 2% vs 3% → OVERPRICED`);
  }
  
  // Test 4: Edge case - within epsilon (3.5% vs 3%) → FAIR
  const test4 = classifyPricing(3.5, 0.03);  // 0.035 vs 0.03 = 0.005 < 0.01 epsilon
  if (test4.signal !== 'FAIR') {
    results.push(`❌ Test 4 FAILED: 3.5% vs 3% expected FAIR (within epsilon), got ${test4.signal}`);
    passed = false;
  } else {
    results.push(`✓ Test 4 PASSED: 3.5% vs 3% → FAIR (within epsilon)`);
  }
  
  // Test 5: Just outside epsilon (4% vs 2.9%) → UNDERPRICED
  const test5 = classifyPricing(4, 0.029);  // 0.04 vs 0.029 = 0.011 > 0.01 epsilon
  if (test5.signal !== 'UNDERPRICED') {
    results.push(`❌ Test 5 FAILED: 4% vs 2.9% expected UNDERPRICED, got ${test5.signal}`);
    passed = false;
  } else {
    results.push(`✓ Test 5 PASSED: 4% vs 2.9% → UNDERPRICED`);
  }
  
  // Test 6: Large divergence
  const test6 = classifyPricing(65, 0.42);  // 23pp difference
  if (test6.signal !== 'UNDERPRICED' || test6.deltaPP !== 23) {
    results.push(`❌ Test 6 FAILED: 65% vs 42% expected UNDERPRICED with 23pp delta`);
    passed = false;
  } else {
    results.push(`✓ Test 6 PASSED: 65% vs 42% → UNDERPRICED (+23pp)`);
  }
  
  return { passed, results };
}

// ════════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ════════════════════════════════════════════════════════════════════════════════

export default {
  PRICING_EPSILON,
  normalizeAIE,
  normalizeMarket,
  classifyPricing,
  getPricingSignal,
  isMaterialDivergence,
  formatPricingForAPI,
  getPricingDisplayText,
  getPricingEmoji,
  validatePricingLogic
};