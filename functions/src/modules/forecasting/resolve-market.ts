/**
 * MARKET RESOLUTION - Detection and Normalization
 * 
 * This module handles detecting when markets resolve and
 * normalizing resolution outcomes to binary values.
 * 
 * It does NOT poll - it provides logic for resolution detection
 * that can be called by schedulers or triggers.
 * 
 * Market resolution sources:
 * - polymarketMarkets/{region}/{marketId}.resolved = true
 * - polymarketMarkets/{region}/{marketId}.resolution = 'YES' | 'NO'
 */

import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';
import { BinaryOutcome } from './brier-score';

// ============================================================
// TYPES
// ============================================================

/**
 * Raw market data structure (subset of fields we need).
 */
export interface MarketData {
  id?: string;
  resolved?: boolean;
  resolution?: 'YES' | 'NO' | string | null;
  resolvedAt?: number;
  endDate?: string;
  question?: string;
  title?: string;
}

/**
 * Resolution status for a market.
 */
export interface ResolutionStatus {
  /** Is the market resolved? */
  isResolved: boolean;
  
  /** Binary outcome (only present if resolved) */
  outcome?: BinaryOutcome;
  
  /** Original resolution string */
  rawResolution?: string;
  
  /** When market resolved (Unix ms, if available) */
  resolvedAt?: number;
  
  /** Reason if resolution couldn't be determined */
  error?: string;
}

/**
 * A resolved market with all metadata needed for scoring.
 */
export interface ResolvedMarket {
  region: string;
  marketId: string;
  outcome: BinaryOutcome;
  resolvedAt: number;
  question?: string;
}

// ============================================================
// RESOLUTION DETECTION
// ============================================================

/**
 * Check if a market is resolved and extract outcome.
 * 
 * Pure function - no side effects.
 * 
 * @param market - Raw market data
 * @returns Resolution status
 */
export function checkResolution(market: MarketData): ResolutionStatus {
  // Not resolved
  if (!market.resolved) {
    return { isResolved: false };
  }
  
  // Resolved but no resolution value
  if (!market.resolution) {
    return {
      isResolved: true,
      error: 'Market marked resolved but no resolution value',
    };
  }
  
  // Normalize resolution to binary outcome
  const outcome = normalizeOutcome(market.resolution);
  
  if (outcome === null) {
    return {
      isResolved: true,
      rawResolution: market.resolution,
      error: `Unknown resolution value: ${market.resolution}`,
    };
  }
  
  return {
    isResolved: true,
    outcome,
    rawResolution: market.resolution,
    resolvedAt: market.resolvedAt,
  };
}

/**
 * Normalize resolution string to binary outcome.
 * 
 * @param resolution - Raw resolution value
 * @returns 1 for YES, 0 for NO, null for unknown
 */
export function normalizeOutcome(resolution: string): BinaryOutcome | null {
  const normalized = resolution.toUpperCase().trim();
  
  switch (normalized) {
    case 'YES':
    case 'TRUE':
    case '1':
      return 1;
    
    case 'NO':
    case 'FALSE':
    case '0':
      return 0;
    
    default:
      // Unknown resolution (could be multi-outcome market, cancelled, etc.)
      return null;
  }
}

// ============================================================
// MARKET LOADING
// ============================================================

/**
 * Load a single market's data.
 */
export async function loadMarket(
  region: string,
  marketId: string
): Promise<MarketData | null> {
  try {
    const db = admin.database();
    const path = `polymarketMarkets/${region}/${marketId}`;
    
    const snapshot = await db.ref(path).once('value');
    const data = snapshot.val();
    
    if (!data) {
      return null;
    }
    
    return {
      id: marketId,
      ...data,
    };
    
  } catch (error: any) {
    logger.error(`[ResolveMarket] Failed to load ${region}/${marketId}: ${error.message}`);
    return null;
  }
}

/**
 * Load all markets for a region.
 */
export async function loadMarketsForRegion(
  region: string
): Promise<Map<string, MarketData>> {
  try {
    const db = admin.database();
    const path = `polymarketMarkets/${region}`;
    
    const snapshot = await db.ref(path).once('value');
    const data = snapshot.val();
    
    if (!data) {
      return new Map();
    }
    
    const markets = new Map<string, MarketData>();
    for (const marketId of Object.keys(data)) {
      markets.set(marketId, {
        id: marketId,
        ...data[marketId],
      });
    }
    
    return markets;
    
  } catch (error: any) {
    logger.error(`[ResolveMarket] Failed to load markets for ${region}: ${error.message}`);
    return new Map();
  }
}

/**
 * Find all resolved markets in a region.
 * 
 * @param region - Region to scan
 * @returns Array of resolved markets with outcomes
 */
export async function findResolvedMarkets(
  region: string
): Promise<ResolvedMarket[]> {
  const markets = await loadMarketsForRegion(region);
  const resolved: ResolvedMarket[] = [];
  
  for (const [marketId, market] of markets) {
    const status = checkResolution(market);
    
    if (status.isResolved && status.outcome !== undefined) {
      resolved.push({
        region,
        marketId,
        outcome: status.outcome,
        resolvedAt: status.resolvedAt || Date.now(),
        question: market.question || market.title,
      });
    }
  }
  
  logger.info(`[ResolveMarket] Found ${resolved.length} resolved markets in ${region}`);
  
  return resolved;
}

/**
 * Find all resolved markets across all known regions.
 */
export async function findAllResolvedMarkets(): Promise<ResolvedMarket[]> {
  // Known regions - should match your REGIONS constant
  const regions = [
    'ukraine', 'israel', 'iran', 'gaza', 'china',
    'syria', 'yemen', 'korea', 'venezuela', 'middle_east',
    'india_pakistan', 'thailand_cambodia', 'south_korea', 'global', 'emerging'
  ];
  
  const allResolved: ResolvedMarket[] = [];
  
  for (const region of regions) {
    const resolved = await findResolvedMarkets(region);
    allResolved.push(...resolved);
  }
  
  return allResolved;
}

// ============================================================
// RESOLUTION TIMESTAMP HELPERS
// ============================================================

/**
 * Estimate resolution time if not explicitly recorded.
 * 
 * Falls back to:
 * 1. resolvedAt field
 * 2. endDate field
 * 3. Current time
 */
export function estimateResolutionTime(market: MarketData): number {
  if (market.resolvedAt) {
    return market.resolvedAt;
  }
  
  if (market.endDate) {
    const parsed = Date.parse(market.endDate);
    if (!isNaN(parsed)) {
      return parsed;
    }
  }
  
  // Last resort: assume resolved now
  return Date.now();
}
