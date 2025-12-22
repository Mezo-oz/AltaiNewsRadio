/**
 * SCORE RESOLVED MARKET - Resolution → Scoring Pipeline
 * 
 * This module implements the pipeline:
 * 
 *   market resolved →
 *     load all PredictionSnapshots →
 *       compute Brier score for each →
 *         write results
 * 
 * Storage path: brier_scores/{region}/{marketId}/{assessmentHash}
 * 
 * The pipeline is:
 * - Idempotent: Safe to run multiple times
 * - Non-destructive: Never overwrites existing scores
 * - Auditable: Full trace from prediction to score
 */

import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';
import {
  PredictionSnapshot,
  loadSnapshotsForMarket,
} from './prediction-snapshot';
import {
  BinaryOutcome,
  computeBrier,
} from './brier-score';
import {
  ResolvedMarket,
  checkResolution,
  loadMarket,
} from './resolve-market';

// ============================================================
// TYPES
// ============================================================

/**
 * Brier score result for a single prediction.
 * 
 * Stored at: brier_scores/{region}/{marketId}/{assessmentHash}
 */
export interface BrierResult {
  /** Schema version */
  schemaVersion: 1;
  
  /** Hash linking back to the prediction snapshot and assessment */
  assessmentHash: string;
  
  /** Predicted probability (0-1) at time of assessment */
  probability: number;
  
  /** Actual outcome (0 = NO, 1 = YES) */
  outcome: BinaryOutcome;
  
  /** Computed Brier score (0-1, lower is better) */
  brierScore: number;
  
  /** When market resolved (Unix ms) */
  resolvedAt: number;
  
  /** When this score was computed (Unix ms) */
  scoredAt: number;
  
  /** Region (denormalized for querying) */
  region: string;
  
  /** Market ID (denormalized for querying) */
  marketId: string;
  
  /** Engine version that made the prediction */
  engineVersion: string;
}

/**
 * Result of scoring a single market.
 */
export interface ScoringResult {
  region: string;
  marketId: string;
  snapshotsFound: number;
  scoresWritten: number;
  scoresSkipped: number;
  errors: string[];
}

/**
 * Result of a batch scoring run.
 */
export interface BatchScoringResult {
  marketsProcessed: number;
  totalScoresWritten: number;
  totalScoresSkipped: number;
  errors: string[];
  results: ScoringResult[];
}

// ============================================================
// TYPE GUARDS
// ============================================================

export function isBrierResult(obj: unknown): obj is BrierResult {
  if (typeof obj !== 'object' || obj === null) return false;
  const result = obj as Record<string, unknown>;
  return (
    result.schemaVersion === 1 &&
    typeof result.assessmentHash === 'string' &&
    typeof result.probability === 'number' &&
    (result.outcome === 0 || result.outcome === 1) &&
    typeof result.brierScore === 'number' &&
    typeof result.resolvedAt === 'number' &&
    typeof result.scoredAt === 'number'
  );
}

// ============================================================
// SCORE STORAGE
// ============================================================

/**
 * Check if a Brier score already exists.
 */
async function scoreExists(
  region: string,
  marketId: string,
  assessmentHash: string
): Promise<boolean> {
  try {
    const db = admin.database();
    const path = `brier_scores/${region}/${marketId}/${assessmentHash}`;
    
    const snapshot = await db.ref(path).once('value');
    return snapshot.exists();
    
  } catch (error) {
    return false;
  }
}

/**
 * Write a Brier score result.
 * 
 * This is a WRITE-ONCE operation. Existing scores are never overwritten.
 */
async function writeBrierResult(result: BrierResult): Promise<boolean> {
  try {
    const db = admin.database();
    const path = `brier_scores/${result.region}/${result.marketId}/${result.assessmentHash}`;
    
    // Check if already exists (idempotent)
    const existing = await db.ref(path).once('value');
    if (existing.exists()) {
      logger.debug(`[ScoreMarket] Score already exists: ${path}`);
      return false;
    }
    
    // Write score
    await db.ref(path).set(result);
    
    logger.debug(`[ScoreMarket] Written: ${path}, Brier=${result.brierScore.toFixed(4)}`);
    return true;
    
  } catch (error: any) {
    logger.error(`[ScoreMarket] Write failed: ${error.message}`);
    return false;
  }
}

// ============================================================
// SCORING PIPELINE
// ============================================================

/**
 * Score all predictions for a single resolved market.
 * 
 * Pipeline:
 * 1. Load all PredictionSnapshots for this market
 * 2. For each snapshot, compute Brier score
 * 3. Write BrierResult (skip if already exists)
 * 
 * @param resolvedMarket - Market with known outcome
 * @returns Scoring result with counts
 */
export async function scoreResolvedMarket(
  resolvedMarket: ResolvedMarket
): Promise<ScoringResult> {
  const { region, marketId, outcome, resolvedAt } = resolvedMarket;
  const result: ScoringResult = {
    region,
    marketId,
    snapshotsFound: 0,
    scoresWritten: 0,
    scoresSkipped: 0,
    errors: [],
  };
  
  logger.info(`[ScoreMarket] Scoring ${region}/${marketId}, outcome=${outcome}`);
  
  // 1. Load all prediction snapshots
  const snapshots = await loadSnapshotsForMarket(region, marketId);
  result.snapshotsFound = snapshots.length;
  
  if (snapshots.length === 0) {
    logger.info(`[ScoreMarket] No snapshots found for ${region}/${marketId}`);
    return result;
  }
  
  logger.info(`[ScoreMarket] Found ${snapshots.length} snapshots for ${region}/${marketId}`);
  
  // 2. Score each snapshot
  for (const snapshot of snapshots) {
    try {
      // Check if already scored
      const exists = await scoreExists(region, marketId, snapshot.assessmentHash);
      if (exists) {
        result.scoresSkipped++;
        continue;
      }
      
      // Compute Brier score
      const brierScore = computeBrier(snapshot.probability, outcome);
      
      // Build result
      const brierResult: BrierResult = {
        schemaVersion: 1,
        assessmentHash: snapshot.assessmentHash,
        probability: snapshot.probability,
        outcome,
        brierScore,
        resolvedAt,
        scoredAt: Date.now(),
        region,
        marketId,
        engineVersion: snapshot.engineVersion,
      };
      
      // Write result
      const written = await writeBrierResult(brierResult);
      if (written) {
        result.scoresWritten++;
      } else {
        result.scoresSkipped++;
      }
      
    } catch (error: any) {
      result.errors.push(`${snapshot.assessmentHash}: ${error.message}`);
    }
  }
  
  logger.info(`[ScoreMarket] ${region}/${marketId}: ${result.scoresWritten} written, ${result.scoresSkipped} skipped`);
  
  return result;
}

/**
 * Score a market by ID (loads market data and checks resolution).
 * 
 * @param region - Region identifier
 * @param marketId - Market identifier
 * @returns Scoring result, or null if market not resolved
 */
export async function scoreMarketById(
  region: string,
  marketId: string
): Promise<ScoringResult | null> {
  // Load market
  const market = await loadMarket(region, marketId);
  if (!market) {
    logger.warn(`[ScoreMarket] Market not found: ${region}/${marketId}`);
    return null;
  }
  
  // Check resolution
  const status = checkResolution(market);
  if (!status.isResolved) {
    logger.debug(`[ScoreMarket] Market not resolved: ${region}/${marketId}`);
    return null;
  }
  
  if (status.outcome === undefined) {
    logger.warn(`[ScoreMarket] Cannot determine outcome for ${region}/${marketId}: ${status.error}`);
    return null;
  }
  
  // Build resolved market
  const resolvedMarket: ResolvedMarket = {
    region,
    marketId,
    outcome: status.outcome,
    resolvedAt: status.resolvedAt || Date.now(),
    question: market.question || market.title,
  };
  
  // Score it
  return scoreResolvedMarket(resolvedMarket);
}

// ============================================================
// BATCH SCORING
// ============================================================

/**
 * Score all resolved markets that don't have complete scores.
 * 
 * This is the main entry point for the weekly backtest job.
 * 
 * @param resolvedMarkets - Markets to score
 * @returns Batch result summary
 */
export async function scoreAllResolvedMarkets(
  resolvedMarkets: ResolvedMarket[]
): Promise<BatchScoringResult> {
  const batchResult: BatchScoringResult = {
    marketsProcessed: 0,
    totalScoresWritten: 0,
    totalScoresSkipped: 0,
    errors: [],
    results: [],
  };
  
  logger.info(`[ScoreMarket] Batch scoring ${resolvedMarkets.length} markets`);
  
  for (const market of resolvedMarkets) {
    try {
      const result = await scoreResolvedMarket(market);
      
      batchResult.marketsProcessed++;
      batchResult.totalScoresWritten += result.scoresWritten;
      batchResult.totalScoresSkipped += result.scoresSkipped;
      batchResult.errors.push(...result.errors);
      batchResult.results.push(result);
      
    } catch (error: any) {
      batchResult.errors.push(`${market.region}/${market.marketId}: ${error.message}`);
    }
  }
  
  logger.info(`[ScoreMarket] Batch complete: ${batchResult.marketsProcessed} markets, ${batchResult.totalScoresWritten} scores written`);
  
  return batchResult;
}

// ============================================================
// SCORE LOADING
// ============================================================

/**
 * Load all Brier scores for a market.
 */
export async function loadScoresForMarket(
  region: string,
  marketId: string
): Promise<BrierResult[]> {
  try {
    const db = admin.database();
    const path = `brier_scores/${region}/${marketId}`;
    
    const snapshot = await db.ref(path).once('value');
    const data = snapshot.val();
    
    if (!data) {
      return [];
    }
    
    const scores: BrierResult[] = [];
    for (const hash of Object.keys(data)) {
      const score = data[hash];
      if (isBrierResult(score)) {
        scores.push(score);
      }
    }
    
    // Sort by scoredAt (oldest first)
    scores.sort((a, b) => a.scoredAt - b.scoredAt);
    
    return scores;
    
  } catch (error: any) {
    logger.error(`[ScoreMarket] Load failed for ${region}/${marketId}: ${error.message}`);
    return [];
  }
}

/**
 * Check if a market has been fully scored.
 * 
 * Returns true if all prediction snapshots have corresponding scores.
 */
export async function isMarketFullyScored(
  region: string,
  marketId: string
): Promise<boolean> {
  const snapshots = await loadSnapshotsForMarket(region, marketId);
  if (snapshots.length === 0) {
    return true; // No predictions = nothing to score
  }
  
  const scores = await loadScoresForMarket(region, marketId);
  const scoredHashes = new Set(scores.map(s => s.assessmentHash));
  
  // Check if all snapshots have been scored
  return snapshots.every(snap => scoredHashes.has(snap.assessmentHash));
}
