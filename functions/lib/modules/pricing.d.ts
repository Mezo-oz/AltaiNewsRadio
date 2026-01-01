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
/**
 * Epsilon for FAIR classification (1 percentage point = 0.01 in decimal)
 * Markets within this threshold are considered FAIR/ALIGNED
 */
export declare const PRICING_EPSILON = 0.01;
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
/**
 * Normalize AIE probability (0-100) to decimal (0-1)
 *
 * AIE stores probabilities as 0-100 integers internally.
 * This converts to 0-1 decimal for consistent comparison.
 */
export declare function normalizeAIE(aieProbability: number): number;
/**
 * Normalize market probability to decimal (0-1)
 *
 * Polymarket already uses 0-1, but this handles edge cases
 * and ensures consistency.
 */
export declare function normalizeMarket(marketProbability: number): number;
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
export declare function classifyPricing(aieProbability: number, marketProbability: number, epsilon?: number): PricingResult;
/**
 * Get pricing signal only (lightweight)
 */
export declare function getPricingSignal(aieProbability: number, marketProbability: number, epsilon?: number): PricingSignal;
/**
 * Check if pricing represents a material divergence
 */
export declare function isMaterialDivergence(aieProbability: number, marketProbability: number, epsilon?: number): boolean;
/**
 * Format pricing data for API response
 *
 * Provides consistent, normalized output for external APIs.
 * All probabilities are in 0-1 decimal format.
 */
export declare function formatPricingForAPI(aieProbability: number, marketProbability: number): {
    probabilityAIE: number;
    probabilityMarket: number;
    divergence: number;
    pricing: PricingSignal;
    pricingExplanation: string;
    probabilityUnit: 'decimal';
};
/**
 * Get display-friendly text for pricing signal
 */
export declare function getPricingDisplayText(signal: PricingSignal): string;
/**
 * Get emoji indicator for pricing signal
 */
export declare function getPricingEmoji(signal: PricingSignal): string;
/**
 * Test cases for pricing logic validation
 *
 * Run these to verify the logic is correct:
 * - 3% vs 3% → FAIR
 * - 4% vs 3% → UNDERPRICED
 * - 2% vs 3% → OVERPRICED
 */
export declare function validatePricingLogic(): {
    passed: boolean;
    results: string[];
};
declare const _default: {
    PRICING_EPSILON: number;
    normalizeAIE: typeof normalizeAIE;
    normalizeMarket: typeof normalizeMarket;
    classifyPricing: typeof classifyPricing;
    getPricingSignal: typeof getPricingSignal;
    isMaterialDivergence: typeof isMaterialDivergence;
    formatPricingForAPI: typeof formatPricingForAPI;
    getPricingDisplayText: typeof getPricingDisplayText;
    getPricingEmoji: typeof getPricingEmoji;
    validatePricingLogic: typeof validatePricingLogic;
};
export default _default;
//# sourceMappingURL=pricing.d.ts.map