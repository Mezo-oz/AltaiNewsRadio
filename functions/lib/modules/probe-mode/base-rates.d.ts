/**
 * BASE RATE LIBRARY
 *
 * Historical base rates for common geopolitical event types.
 * These are STARTING POINTS, not predictions.
 *
 * Sources:
 * - UCDP (Uppsala Conflict Data Program)
 * - Archigos (political leaders dataset)
 * - ISW (Institute for the Study of War)
 * - Historical analysis
 */
import { BaseRate } from './types';
export declare const BASE_RATES: Record<string, BaseRate>;
/**
 * Get base rate for a market type, with fallback to unknown_binary
 */
export declare function getBaseRate(marketType: string): BaseRate;
/**
 * Infer market type from question text (simple keyword heuristics)
 * Returns key into BASE_RATES
 */
export declare function inferMarketType(question: string): string;
//# sourceMappingURL=base-rates.d.ts.map