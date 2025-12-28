/**
 * Canonical Market Schema (V1.1)
 *
 * Path: /polymarketMarkets/{region}/{marketId}
 *
 * INVARIANT: This object contains MARKET DATA, not AIE beliefs.
 * - Beliefs live in /probability_snapshots/
 * - Scores live in /shadow_scores/
 * - Resolutions live in /resolutions/
 */
export interface MarketOutcome {
    name: "Yes" | "No";
    price: number;
}
export type MarketState = "OPEN" | "RESOLVED" | "VOID";
export interface MarketStatus {
    state: MarketState;
    resolvedAt?: string;
    resolutionId?: string;
    outcome?: "YES" | "NO";
    voidReason?: string;
}
export interface CanonicalMarket {
    id: string;
    slug: string;
    region: string;
    question: string;
    description?: string;
    outcomes: MarketOutcome[];
    volume: number;
    liquidity: number;
    endDate?: string;
    status: MarketStatus;
    active: boolean;
    createdAt: string;
    lastUpdated: string;
    lastSnapshotAt?: string;
    source: "polymarket";
    sourceUrl?: string;
    /** @deprecated Use outcomes[0].price instead */
    probability?: number;
    /** @deprecated Use status.state === "RESOLVED" instead */
    resolved?: boolean;
    /** @deprecated Use status.outcome instead */
    resolution?: "YES" | "NO";
    /** @deprecated Beliefs live in /probability_snapshots/ */
    assessment?: unknown;
    /** @deprecated Beliefs live in /probability_snapshots/ */
    ensemble?: unknown;
}
/**
 * Check if a market is open for trading/tracking
 */
export declare function isMarketOpen(market: CanonicalMarket): boolean;
/**
 * Check if a market is resolved (YES or NO)
 */
export declare function isMarketResolved(market: CanonicalMarket): boolean;
/**
 * Check if a market is voided
 */
export declare function isMarketVoid(market: CanonicalMarket): boolean;
/**
 * Get the YES price from market outcomes
 */
export declare function getYesPrice(market: CanonicalMarket): number;
//# sourceMappingURL=market.d.ts.map