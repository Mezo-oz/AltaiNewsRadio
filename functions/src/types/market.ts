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

// ============================================================
// CANONICAL MARKET
// ============================================================

export interface MarketOutcome {
  name: "Yes" | "No";
  price: number;  // 0-1, from Polymarket (market price, NOT belief)
}

export type MarketState = "OPEN" | "RESOLVED" | "VOID";

export interface MarketStatus {
  state: MarketState;
  
  // Set when state transitions to RESOLVED or VOID
  resolvedAt?: string;           // ISO timestamp
  resolutionId?: string;         // Pointer to /resolutions/{id}
  outcome?: "YES" | "NO";        // Final outcome (only if RESOLVED)
  voidReason?: string;           // Reason if VOID
}

export interface CanonicalMarket {
  // ════════════════════════════════════════════════════════════
  // IDENTITY (immutable after creation)
  // ════════════════════════════════════════════════════════════
  id: string;                      // Polymarket condition ID or slug
  slug: string;                    // URL-safe identifier
  region: string;                  // Geographic region for categorization
  
  // ════════════════════════════════════════════════════════════
  // QUESTION (immutable after creation)
  // ════════════════════════════════════════════════════════════
  question: string;                // The prediction question
  description?: string;            // Extended description
  
  // ════════════════════════════════════════════════════════════
  // MARKET MECHANICS (from Polymarket, updated on sync)
  // ════════════════════════════════════════════════════════════
  outcomes: MarketOutcome[];       // YES/NO prices from Polymarket
  volume: number;                  // Total volume traded (USD)
  liquidity: number;               // Current liquidity (USD)
  endDate?: string;                // Market end date (ISO)
  
  // ════════════════════════════════════════════════════════════
  // STATUS (explicit state machine)
  // ════════════════════════════════════════════════════════════
  status: MarketStatus;
  
  // ════════════════════════════════════════════════════════════
  // OPERATIONAL FLAGS
  // ════════════════════════════════════════════════════════════
  active: boolean;                 // Is AIE tracking this market?
  // NOTE: Snapshotting controlled by AIE_PROB_SNAPSHOT_V1 flag + pipeline logic
  
  // ════════════════════════════════════════════════════════════
  // TIMESTAMPS
  // ════════════════════════════════════════════════════════════
  createdAt: string;               // ISO: when first ingested
  lastUpdated: string;             // ISO: last Polymarket sync
  lastSnapshotAt?: string;         // ISO: last probability snapshot (pointer only)
  
  // ════════════════════════════════════════════════════════════
  // PROVENANCE
  // ════════════════════════════════════════════════════════════
  source: "polymarket";            // Where market data comes from
  sourceUrl?: string;              // Link to Polymarket page
  
  // ════════════════════════════════════════════════════════════
  // DEPRECATED (kept for backward compatibility, do not use)
  // ════════════════════════════════════════════════════════════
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

// ============================================================
// HELPER FUNCTIONS
// ============================================================

/**
 * Check if a market is open for trading/tracking
 */
export function isMarketOpen(market: CanonicalMarket): boolean {
  return market.status.state === "OPEN";
}

/**
 * Check if a market is resolved (YES or NO)
 */
export function isMarketResolved(market: CanonicalMarket): boolean {
  return market.status.state === "RESOLVED";
}

/**
 * Check if a market is voided
 */
export function isMarketVoid(market: CanonicalMarket): boolean {
  return market.status.state === "VOID";
}

/**
 * Get the YES price from market outcomes
 */
export function getYesPrice(market: CanonicalMarket): number {
  const yesOutcome = market.outcomes?.find(o => o.name === "Yes");
  return yesOutcome?.price ?? 0.5;
}