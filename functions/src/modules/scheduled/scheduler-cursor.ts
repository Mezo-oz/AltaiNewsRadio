/**
 * SCHEDULER CURSOR
 * 
 * FIX #6: Persistent cursor for cost ceiling.
 * Manages state across scheduler runs.
 * 
 * @version 1.0.0
 */

import { getDb } from '../../utils';
import { logger } from 'firebase-functions';
import { getConfig } from '../core/config';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface Market {
  marketId: string;
  country: string;
  question: string;
  active: boolean;
}

export interface SchedulerCursor {
  lastMarketId: string;
  lastRunAt: string;
  marketsProcessed: number;
  cycleId: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════════════════════

const DEFAULT_MAX_MARKETS_PER_RUN = 20;

export async function getMaxMarketsPerRun(): Promise<number> {
  try {
    const config = await getConfig();
    return (config as any).maxMarketsPerRun ?? DEFAULT_MAX_MARKETS_PER_RUN;
  } catch {
    return DEFAULT_MAX_MARKETS_PER_RUN;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// CURSOR MANAGEMENT
// ═══════════════════════════════════════════════════════════════════════════════

export async function getCursor(): Promise<SchedulerCursor | null> {
  const db = getDb();
  
  try {
    const snap = await db.ref('assessment_scheduler_cursor').once('value');
    return snap.exists() ? snap.val() : null;
  } catch {
    return null;
  }
}

export async function saveCursor(cursor: SchedulerCursor): Promise<void> {
  const db = getDb();
  await db.ref('assessment_scheduler_cursor').set(cursor);
}

export async function resetCursor(): Promise<void> {
  const db = getDb();
  await db.ref('assessment_scheduler_cursor').remove();
}

// ═══════════════════════════════════════════════════════════════════════════════
// MARKET LOADER
// ═══════════════════════════════════════════════════════════════════════════════

export async function getActiveMarkets(): Promise<Market[]> {
  try {
    const db = getDb();
    const snapshot = await db.ref('markets')
      .orderByChild('active')
      .equalTo(true)
      .once('value');
    
    if (!snapshot.exists()) return [];
    
    const markets: Market[] = [];
    snapshot.forEach((child: any) => {
      markets.push({ marketId: child.key, ...child.val() });
    });
    
    // Sort by marketId for deterministic cursor-based pagination
    markets.sort((a, b) => a.marketId.localeCompare(b.marketId));
    
    return markets;
    
  } catch (error: any) {
    logger.error(`[Scheduler] Failed to load markets: ${error.message}`);
    return [];
  }
}

/**
 * Get next batch of markets starting from cursor.
 */
export async function getNextBatch(
  allMarkets: Market[],
  cursor: SchedulerCursor | null,
  maxPerRun: number
): Promise<{ markets: Market[]; isNewCycle: boolean }> {
  
  if (!cursor) {
    // Start from beginning
    return {
      markets: allMarkets.slice(0, maxPerRun),
      isNewCycle: true
    };
  }
  
  // Find position after cursor
  const cursorIndex = allMarkets.findIndex(m => m.marketId === cursor.lastMarketId);
  
  if (cursorIndex === -1 || cursorIndex >= allMarkets.length - 1) {
    // Cursor not found or at end - start new cycle
    return {
      markets: allMarkets.slice(0, maxPerRun),
      isNewCycle: true
    };
  }
  
  // Continue from cursor position
  const startIndex = cursorIndex + 1;
  return {
    markets: allMarkets.slice(startIndex, startIndex + maxPerRun),
    isNewCycle: false
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// STATUS
// ═══════════════════════════════════════════════════════════════════════════════

export async function getSchedulerProgress(): Promise<{
  cursor: SchedulerCursor | null;
  totalMarkets: number;
  maxMarketsPerRun: number;
  cycleProgress: string;
  estimatedCycleRuns: number;
}> {
  const cursor = await getCursor();
  const allMarkets = await getActiveMarkets();
  const maxPerRun = await getMaxMarketsPerRun();
  
  let progress = 0;
  if (cursor && allMarkets.length > 0) {
    const cursorIndex = allMarkets.findIndex(m => m.marketId === cursor.lastMarketId);
    progress = cursorIndex >= 0 ? Math.round((cursorIndex + 1) / allMarkets.length * 100) : 0;
  }
  
  return {
    cursor,
    totalMarkets: allMarkets.length,
    maxMarketsPerRun: maxPerRun,
    cycleProgress: `${progress}%`,
    estimatedCycleRuns: Math.ceil(allMarkets.length / maxPerRun)
  };
}
