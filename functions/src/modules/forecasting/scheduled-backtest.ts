/**
 * SCHEDULED BACKTEST - Weekly Scoring Job
 * 
 * This Cloud Function runs once per week to:
 * 1. Find all resolved markets
 * 2. Score any unscored predictions
 * 3. Update system health metrics
 * 
 * Properties:
 * - Idempotent: Safe to run multiple times
 * - Non-destructive: Never overwrites existing scores
 * - Bounded: Has timeout protection
 */

import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';

import { findAllResolvedMarkets, ResolvedMarket } from './resolve-market';
import {
  scoreAllResolvedMarkets,
  isMarketFullyScored,
  BatchScoringResult,
} from './score-resolved-market';

// Initialize admin if needed
if (!admin.apps.length) {
  admin.initializeApp();
}

// ============================================================
// TYPES
// ============================================================

/**
 * Health status stored after each run.
 */
interface BacktestHealthStatus {
  lastRun: number;
  lastSuccess: boolean;
  marketsScanned: number;
  marketsNeedingScoring: number;
  scoresWritten: number;
  errors: string[];
  duration: number;
}

// ============================================================
// SCHEDULED FUNCTION
// ============================================================

/**
 * Weekly backtest job.
 * 
 * Schedule: Every Sunday at 3:00 AM UTC
 * 
 * This timing is chosen to:
 * - Run during low-traffic hours
 * - Give markets from the week time to resolve
 * - Not conflict with other scheduled jobs
 */
export const scheduledWeeklyBacktest = onSchedule(
  {
    schedule: 'every sunday 03:00',
    timeZone: 'UTC',
    memory: '512MiB',
    timeoutSeconds: 540, // 9 minutes max
  },
  async (event) => {
    logger.info('[WeeklyBacktest] Starting scheduled backtest');
    const startTime = Date.now();
    
    const health: BacktestHealthStatus = {
      lastRun: startTime,
      lastSuccess: false,
      marketsScanned: 0,
      marketsNeedingScoring: 0,
      scoresWritten: 0,
      errors: [],
      duration: 0,
    };
    
    try {
      // 1. Find all resolved markets
      logger.info('[WeeklyBacktest] Scanning for resolved markets...');
      const resolvedMarkets = await findAllResolvedMarkets();
      health.marketsScanned = resolvedMarkets.length;
      
      logger.info(`[WeeklyBacktest] Found ${resolvedMarkets.length} resolved markets`);
      
      // 2. Filter to markets that need scoring
      const needsScoring: ResolvedMarket[] = [];
      for (const market of resolvedMarkets) {
        const fullyScored = await isMarketFullyScored(market.region, market.marketId);
        if (!fullyScored) {
          needsScoring.push(market);
        }
      }
      health.marketsNeedingScoring = needsScoring.length;
      
      logger.info(`[WeeklyBacktest] ${needsScoring.length} markets need scoring`);
      
      // 3. Score markets
      if (needsScoring.length > 0) {
        const result = await scoreAllResolvedMarkets(needsScoring);
        health.scoresWritten = result.totalScoresWritten;
        health.errors = result.errors.slice(0, 20); // Limit stored errors
        
        logger.info(`[WeeklyBacktest] Scoring complete: ${result.totalScoresWritten} scores written`);
      }
      
      health.lastSuccess = true;
      
    } catch (error: any) {
      logger.error(`[WeeklyBacktest] Fatal error: ${error.message}`);
      health.errors.push(`Fatal: ${error.message}`);
    }
    
    // 4. Update health status
    health.duration = Date.now() - startTime;
    await updateHealthStatus(health);
    
    logger.info(`[WeeklyBacktest] Complete in ${health.duration}ms`);
  }
);

// ============================================================
// MANUAL TRIGGER
// ============================================================

/**
 * Manual trigger for backtest (for testing and catch-up).
 * 
 * POST /manualBacktest
 * Body: { region?: string } - optional region filter
 */
export const manualBacktest = onRequest(
  {
    memory: '512MiB',
    timeoutSeconds: 540,
    cors: true,
  },
  async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }
    
    logger.info('[ManualBacktest] Starting manual backtest');
    const startTime = Date.now();
    
    try {
      const regionFilter = req.body?.region || req.query.region;
      
      // Find resolved markets
      let resolvedMarkets = await findAllResolvedMarkets();
      
      // Apply region filter if specified
      if (regionFilter) {
        resolvedMarkets = resolvedMarkets.filter(m => m.region === regionFilter);
        logger.info(`[ManualBacktest] Filtered to ${resolvedMarkets.length} markets in ${regionFilter}`);
      }
      
      // Filter to unscored
      const needsScoring: ResolvedMarket[] = [];
      for (const market of resolvedMarkets) {
        const fullyScored = await isMarketFullyScored(market.region, market.marketId);
        if (!fullyScored) {
          needsScoring.push(market);
        }
      }
      
      logger.info(`[ManualBacktest] ${needsScoring.length} markets need scoring`);
      
      // Score
      let result: BatchScoringResult | null = null;
      if (needsScoring.length > 0) {
        result = await scoreAllResolvedMarkets(needsScoring);
      }
      
      const duration = Date.now() - startTime;
      
      res.json({
        ok: true,
        marketsScanned: resolvedMarkets.length,
        marketsNeedingScoring: needsScoring.length,
        scoresWritten: result?.totalScoresWritten || 0,
        scoresSkipped: result?.totalScoresSkipped || 0,
        errors: result?.errors.slice(0, 10) || [],
        duration,
      });
      
    } catch (error: any) {
      logger.error(`[ManualBacktest] Error: ${error.message}`);
      res.status(500).json({
        ok: false,
        error: error.message,
      });
    }
  }
);

// ============================================================
// HEALTH STATUS
// ============================================================

/**
 * Update backtest health status in Firebase.
 */
async function updateHealthStatus(health: BacktestHealthStatus): Promise<void> {
  try {
    const db = admin.database();
    
    // Update current status
    await db.ref('system/backtest/status').set(health);
    
    // Append to history (keep last 30 runs)
    const historyRef = db.ref('system/backtest/history');
    await historyRef.push({
      ...health,
      timestamp: Date.now(),
    });
    
    // Prune old history
    const historySnap = await historyRef.orderByChild('timestamp').once('value');
    const history = historySnap.val();
    if (history) {
      const keys = Object.keys(history);
      if (keys.length > 30) {
        // Delete oldest entries
        const toDelete = keys.slice(0, keys.length - 30);
        const updates: Record<string, null> = {};
        for (const key of toDelete) {
          updates[key] = null;
        }
        await historyRef.update(updates);
      }
    }
    
  } catch (error: any) {
    logger.error(`[WeeklyBacktest] Failed to update health: ${error.message}`);
  }
}

/**
 * Get backtest health status.
 */
export const getBacktestStatus = onRequest(
  {
    memory: '128MiB',
    timeoutSeconds: 30,
    cors: true,
  },
  async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }
    
    try {
      const db = admin.database();
      const snapshot = await db.ref('system/backtest/status').once('value');
      const status = snapshot.val();
      
      if (!status) {
        res.json({
          ok: true,
          status: 'never_run',
          message: 'Backtest has never been run',
        });
        return;
      }
      
      res.json({
        ok: true,
        ...status,
      });
      
    } catch (error: any) {
      res.status(500).json({
        ok: false,
        error: error.message,
      });
    }
  }
);

// ============================================================
// AGGREGATION ENDPOINT
// ============================================================

/**
 * Get aggregate Brier statistics.
 * 
 * This is a read-only endpoint for monitoring model performance.
 */
export const getBrierStats = onRequest(
  {
    memory: '256MiB',
    timeoutSeconds: 60,
    cors: true,
  },
  async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }
    
    try {
      const db = admin.database();
      const regionFilter = req.query.region as string | undefined;
      
      // Load all Brier scores
      let path = 'brier_scores';
      if (regionFilter) {
        path = `brier_scores/${regionFilter}`;
      }
      
      const snapshot = await db.ref(path).once('value');
      const data = snapshot.val();
      
      if (!data) {
        res.json({
          ok: true,
          count: 0,
          meanBrier: null,
          message: 'No scores found',
        });
        return;
      }
      
      // Collect all scores
      const scores: number[] = [];
      const byRegion: Record<string, number[]> = {};
      const byOutcome: { yes: number[]; no: number[] } = { yes: [], no: [] };
      
      // Handle region-specific or all-regions query
      const regionsData = regionFilter ? { [regionFilter]: data } : data;
      
      for (const [region, markets] of Object.entries(regionsData)) {
        if (!byRegion[region]) byRegion[region] = [];
        
        for (const [marketId, hashes] of Object.entries(markets as any)) {
          for (const [hash, result] of Object.entries(hashes as any)) {
            const score = (result as any).brierScore;
            const outcome = (result as any).outcome;
            
            if (typeof score === 'number') {
              scores.push(score);
              byRegion[region].push(score);
              
              if (outcome === 1) byOutcome.yes.push(score);
              else if (outcome === 0) byOutcome.no.push(score);
            }
          }
        }
      }
      
      // Compute aggregates
      const mean = (arr: number[]) => arr.length > 0 
        ? arr.reduce((a, b) => a + b, 0) / arr.length 
        : null;
      
      res.json({
        ok: true,
        count: scores.length,
        meanBrier: mean(scores),
        byRegion: Object.fromEntries(
          Object.entries(byRegion).map(([r, s]) => [r, { count: s.length, mean: mean(s) }])
        ),
        byOutcome: {
          yes: { count: byOutcome.yes.length, mean: mean(byOutcome.yes) },
          no: { count: byOutcome.no.length, mean: mean(byOutcome.no) },
        },
      });
      
    } catch (error: any) {
      res.status(500).json({
        ok: false,
        error: error.message,
      });
    }
  }
);
