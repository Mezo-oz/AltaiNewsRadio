/**
 * Expired Market Finalization
 * 
 * Deterministically moves expired markets from polymarketMarkets to resolved_markets.
 * 
 * INVARIANTS:
 * - Does NOT call LLMs
 * - Does NOT infer outcomes
 * - Does NOT guess resolutions
 * - ONLY evaluates time windows
 * - Idempotent (running twice does not change state)
 * 
 * @version 1.0
 */

import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import admin from 'firebase-admin';
import { 
  checkTemporalValidity, 
  TemporalGuardResult,
  TemporalVoidSource 
} from './temporal-validity-guard';

// ============================================================
// TYPES
// ============================================================

interface MarketRecord {
  id: string;
  slug?: string;
  question?: string;
  endDate?: string;
  resolution?: any;
  [key: string]: any;
}

interface FinalizationResult {
  marketId: string;
  slug?: string;
  question?: string;
  action: 'MOVED_TO_RESOLVED' | 'SKIPPED_ALREADY_RESOLVED' | 'SKIPPED_STILL_OPEN' | 'ERROR';
  temporalVoidSource?: TemporalVoidSource;
  endDate?: string;
  error?: string;
}

interface FinalizationSummary {
  runId: string;
  timestamp: number;
  totalScanned: number;
  moved: number;
  skippedAlreadyResolved: number;
  skippedStillOpen: number;
  errors: number;
  results: FinalizationResult[];
  regions: string[];
}

// ============================================================
// REGIONS TO SCAN
// ============================================================

const REGIONS = [
  'ukraine',
  'russia', 
  'china',
  'taiwan',
  'israel',
  'gaza',
  'iran',
  'yemen',
  'venezuela',
  'indiapak',
  'global'
];

// ============================================================
// CORE FINALIZATION LOGIC
// ============================================================

/**
 * Finalize a single expired market by moving it to resolved_markets.
 * 
 * @param market - Market record from polymarketMarkets
 * @param region - Region the market belongs to
 * @param db - Firebase database reference
 * @returns FinalizationResult
 */
async function finalizeMarket(
  market: MarketRecord,
  region: string,
  db: admin.database.Database
): Promise<FinalizationResult> {
  const marketId = market.id;
  const slug = market.slug || marketId;
  
  try {
    // Skip if already resolved by Polymarket
    if (market.resolution !== undefined && market.resolution !== null) {
      logger.debug('[FinalizeExpired] Skipping already resolved market', {
        marketId,
        slug,
        resolution: market.resolution
      });
      
      return {
        marketId,
        slug,
        question: market.question,
        action: 'SKIPPED_ALREADY_RESOLVED'
      };
    }
    
    // Check temporal validity
    const temporalResult = checkTemporalValidity(market);
    
    if (temporalResult.canProceed) {
      // Market is still open - do not finalize
      return {
        marketId,
        slug,
        question: market.question,
        action: 'SKIPPED_STILL_OPEN'
      };
    }
    
    // Market is VOIDED - move to resolved_markets
    const now = Date.now();
    const resolvedMarket = {
      ...market,
      resolutionType: 'TIME_EXPIRED',
      resolvedAt: now,
      finalProbability: temporalResult.forcedProbability ?? 0,
      temporalVoidSource: temporalResult.metadata?.temporalVoidSource,
      temporalVoidReason: temporalResult.reason,
      temporalVoidMetadata: temporalResult.metadata,
      _finalizedBy: 'finalizeExpiredMarkets',
      _finalizedAt: now
    };
    
    // Atomically:
    // 1. Write to resolved_markets
    // 2. Delete from polymarketMarkets
    const updates: Record<string, any> = {};
    updates[`resolved_markets/${region}/${marketId}`] = resolvedMarket;
    updates[`polymarketMarkets/${region}/${marketId}`] = null; // Delete
    
    await db.ref().update(updates);
    
    // Log the move
    logger.info('[FinalizeExpired] Moved market to resolved_markets', {
      marketId,
      slug,
      region,
      question: market.question?.substring(0, 100),
      endDate: market.endDate,
      temporalVoidSource: temporalResult.metadata?.temporalVoidSource,
      resolutionType: 'TIME_EXPIRED'
    });
    
    return {
      marketId,
      slug,
      question: market.question,
      action: 'MOVED_TO_RESOLVED',
      temporalVoidSource: temporalResult.metadata?.temporalVoidSource,
      endDate: market.endDate
    };
    
  } catch (error: any) {
    logger.error('[FinalizeExpired] Error finalizing market', {
      marketId,
      slug,
      error: error.message
    });
    
    return {
      marketId,
      slug,
      question: market.question,
      action: 'ERROR',
      error: error.message
    };
  }
}

/**
 * Finalize all expired markets across all regions.
 * 
 * This function:
 * - Scans all markets in polymarketMarkets
 * - Checks temporal validity
 * - Moves expired markets to resolved_markets
 * - Does NOT call LLMs or infer outcomes
 * - Is idempotent
 * 
 * @param options - Configuration options
 * @returns FinalizationSummary
 */
export async function finalizeExpiredMarkets(options: {
  /** Specific regions to scan (default: all) */
  regions?: string[];
  /** Dry run - log but don't move */
  dryRun?: boolean;
  /** Maximum markets to process (for safety) */
  limit?: number;
} = {}): Promise<FinalizationSummary> {
  const runId = `finalize-${Date.now()}`;
  const regions = options.regions || REGIONS;
  const dryRun = options.dryRun ?? false;
  const limit = options.limit ?? 1000;
  
  logger.info('[FinalizeExpired] Starting finalization pass', {
    runId,
    regions,
    dryRun,
    limit
  });
  
  const db = admin.database();
  const results: FinalizationResult[] = [];
  let totalScanned = 0;
  let moved = 0;
  let skippedAlreadyResolved = 0;
  let skippedStillOpen = 0;
  let errors = 0;
  
  for (const region of regions) {
    try {
      // Load all markets for this region
      const snapshot = await db.ref(`polymarketMarkets/${region}`).once('value');
      const marketsData = snapshot.val() || {};
      
      const markets = Object.entries(marketsData).map(([id, data]: [string, any]) => ({
        id,
        ...data
      })) as MarketRecord[];
      
      logger.info(`[FinalizeExpired] Scanning region ${region}`, {
        marketCount: markets.length
      });
      
      for (const market of markets) {
        if (totalScanned >= limit) {
          logger.warn('[FinalizeExpired] Hit limit, stopping', { limit, totalScanned });
          break;
        }
        
        totalScanned++;
        
        let result: FinalizationResult;
        
        if (dryRun) {
          // Dry run - just check temporal validity
          const temporalResult = checkTemporalValidity(market);
          
          if (market.resolution !== undefined && market.resolution !== null) {
            result = {
              marketId: market.id,
              slug: market.slug,
              question: market.question,
              action: 'SKIPPED_ALREADY_RESOLVED'
            };
          } else if (temporalResult.canProceed) {
            result = {
              marketId: market.id,
              slug: market.slug,
              question: market.question,
              action: 'SKIPPED_STILL_OPEN'
            };
          } else {
            // Would be moved
            result = {
              marketId: market.id,
              slug: market.slug,
              question: market.question,
              action: 'MOVED_TO_RESOLVED',
              temporalVoidSource: temporalResult.metadata?.temporalVoidSource,
              endDate: market.endDate
            };
            logger.info('[FinalizeExpired] DRY RUN - Would move market', {
              marketId: market.id,
              slug: market.slug,
              temporalVoidSource: temporalResult.metadata?.temporalVoidSource
            });
          }
        } else {
          result = await finalizeMarket(market, region, db);
        }
        
        results.push(result);
        
        switch (result.action) {
          case 'MOVED_TO_RESOLVED':
            moved++;
            break;
          case 'SKIPPED_ALREADY_RESOLVED':
            skippedAlreadyResolved++;
            break;
          case 'SKIPPED_STILL_OPEN':
            skippedStillOpen++;
            break;
          case 'ERROR':
            errors++;
            break;
        }
      }
      
      if (totalScanned >= limit) break;
      
    } catch (error: any) {
      logger.error(`[FinalizeExpired] Error scanning region ${region}`, {
        error: error.message
      });
      errors++;
    }
  }
  
  const summary: FinalizationSummary = {
    runId,
    timestamp: Date.now(),
    totalScanned,
    moved,
    skippedAlreadyResolved,
    skippedStillOpen,
    errors,
    results: results.filter(r => r.action === 'MOVED_TO_RESOLVED' || r.action === 'ERROR'),
    regions
  };
  
  logger.info('[FinalizeExpired] Finalization complete', {
    runId,
    totalScanned,
    moved,
    skippedAlreadyResolved,
    skippedStillOpen,
    errors,
    dryRun
  });
  
  // Store summary for audit
  if (!dryRun && moved > 0) {
    try {
      await db.ref(`system/finalization_runs/${runId}`).set(summary);
    } catch (e) {
      logger.warn('[FinalizeExpired] Failed to store summary', { error: e });
    }
  }
  
  return summary;
}

// ============================================================
// HTTP ENDPOINT (Manual Trigger)
// ============================================================

/**
 * HTTP endpoint to manually trigger expired market finalization.
 * 
 * POST /finalizeExpiredMarketsHttp
 * Body: { regions?: string[], dryRun?: boolean, limit?: number }
 */
export const finalizeExpiredMarketsHttp = onRequest(
  {
    cors: true,
    memory: '512MiB',
    timeoutSeconds: 300,
    region: 'us-central1'
  },
  async (req, res) => {
    // Only allow POST
    if (req.method !== 'POST') {
      res.status(405).json({ ok: false, error: 'POST only' });
      return;
    }
    
    const { regions, dryRun, limit } = req.body || {};
    
    logger.info('[FinalizeExpiredHttp] Manual trigger received', {
      regions,
      dryRun,
      limit
    });
    
    try {
      const summary = await finalizeExpiredMarkets({
        regions,
        dryRun: dryRun ?? false,
        limit: limit ?? 500
      });
      
      res.json({
        ok: true,
        summary
      });
      
    } catch (error: any) {
      logger.error('[FinalizeExpiredHttp] Error', { error: error.message });
      res.status(500).json({
        ok: false,
        error: error.message
      });
    }
  }
);

// ============================================================
// SCHEDULED JOB (Daily)
// ============================================================

/**
 * Scheduled job to finalize expired markets daily.
 * Runs at 6:00 AM UTC.
 */
export const scheduledFinalizeExpiredMarkets = onSchedule(
  {
    schedule: '0 6 * * *', // Daily at 6:00 AM UTC
    timeZone: 'UTC',
    memory: '512MiB',
    timeoutSeconds: 300,
    region: 'us-central1'
  },
  async () => {
    logger.info('[ScheduledFinalize] Starting daily finalization');
    
    try {
      const summary = await finalizeExpiredMarkets({
        dryRun: false,
        limit: 1000
      });
      
      logger.info('[ScheduledFinalize] Daily finalization complete', {
        moved: summary.moved,
        errors: summary.errors
      });
      
    } catch (error: any) {
      logger.error('[ScheduledFinalize] Error', { error: error.message });
    }
  }
);

// ============================================================
// UTILITY: Check specific markets
// ============================================================

/**
 * Check temporal status of specific markets without finalizing.
 * Useful for debugging.
 */
export async function checkMarketsTemporalStatus(
  marketIds: string[],
  region: string
): Promise<Array<{ marketId: string; temporalResult: TemporalGuardResult }>> {
  const db = admin.database();
  const results: Array<{ marketId: string; temporalResult: TemporalGuardResult }> = [];
  
  for (const marketId of marketIds) {
    const snapshot = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
    const market = snapshot.val();
    
    if (!market) {
      results.push({
        marketId,
        temporalResult: {
          status: 'VALID',
          canProceed: true,
          reason: 'Market not found',
          metadata: {
            currentDate: new Date().toISOString(),
            checkTimestamp: Date.now()
          }
        }
      });
      continue;
    }
    
    const temporalResult = checkTemporalValidity({
      ...market,
      id: marketId
    });
    
    results.push({ marketId, temporalResult });
  }
  
  return results;
}
