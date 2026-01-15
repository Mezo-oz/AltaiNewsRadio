/**
 * OUTCOME RESOLUTION STORE
 *
 * Stores and manages market outcome resolutions for evaluation.
 *
 * Schema: /market_outcomes/{marketId}
 *   {
 *     "resolved": true,
 *     "outcome": 0 | 1,
 *     "resolutionTime": "...",
 *     "notes": "...",
 *     "resolvedBy": "..."
 *   }
 *
 * SAFETY: This module ONLY writes to /market_outcomes/ - an isolated audit path.
 * It does NOT modify canonical assessment paths or model parameters.
 */
import { MarketOutcome } from './types';
/**
 * Resolve a market outcome.
 *
 * This marks a market as resolved with its actual outcome (0 or 1).
 * Used for computing Brier scores and calibration metrics.
 */
export declare function resolveMarketOutcome(params: {
    marketId: string;
    outcome: 0 | 1;
    notes: string;
    resolvedBy?: string;
}): Promise<MarketOutcome>;
/**
 * Get the outcome for a specific market.
 */
export declare function getMarketOutcome(marketId: string): Promise<MarketOutcome | null>;
/**
 * List all resolved markets.
 */
export declare function listResolvedMarkets(): Promise<Array<{
    marketId: string;
    outcome: MarketOutcome;
}>>;
/**
 * Get outcomes for a list of market IDs.
 * Useful for batch evaluation.
 */
export declare function getMarketOutcomes(marketIds: string[]): Promise<Map<string, MarketOutcome | null>>;
/**
 * Unresolved a market (for corrections).
 * This does NOT delete the record, just marks it as unresolved.
 */
export declare function unresolveMarket(marketId: string, reason: string, unresolvedBy?: string): Promise<void>;
//# sourceMappingURL=outcome-store.d.ts.map