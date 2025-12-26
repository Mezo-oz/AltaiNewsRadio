/**
 * Brier Score Computation (V1.1)
 * 
 * Computes Brier score and directional accuracy for a resolved market.
 * 
 * INVARIANT: This is shadow scoring - READ-ONLY, no feedback.
 * Scores are written to /shadow_scores/, never to beliefs or markets.
 */

import { logger } from "firebase-functions";
import { getDb } from "../../utils";
import { selectFinalSnapshot } from "./selectFinalSnapshot";
import type { ResolutionEvent } from "../resolution/types";
import type { BrierScoreV1, DirectionalScoreV1 } from "./types";

// System version for audit trail
const SYSTEM_VERSION =
  process.env.AIE_VERSION ??
  process.env.GIT_SHA ??
  "dev";

// ============================================================
// BRIER SCORE FORMULA
// ============================================================

/**
 * Compute Brier score for a single prediction
 * 
 * Brier Score = (forecast - outcome)²
 * - forecast: probability as 0-1
 * - outcome: 1 for YES, 0 for NO
 * 
 * Range: 0 (perfect) to 1 (worst)
 */
export function computeBrierScore(
  forecastProbability: number,  // 0-100 scale
  outcome: 0 | 1
): number {
  // Normalize to 0-1
  const forecast = forecastProbability > 1 
    ? forecastProbability / 100 
    : forecastProbability;
  
  const error = forecast - outcome;
  return error * error;
}

/**
 * Compute directional correctness
 * 
 * Returns true if:
 * - forecast >= 50% and outcome = YES, or
 * - forecast < 50% and outcome = NO
 */
export function computeDirectionalCorrectness(
  forecastProbability: number,  // 0-100 scale
  outcome: 0 | 1
): boolean {
  const p = forecastProbability > 1 ? forecastProbability : forecastProbability * 100;
  
  if (outcome === 1) {
    return p >= 50;
  } else {
    return p < 50;
  }
}

/**
 * Compute confidence (how far from 50%)
 */
export function computeConfidence(forecastProbability: number): number {
  const p = forecastProbability > 1 ? forecastProbability : forecastProbability * 100;
  return Math.abs(p - 50) / 50;
}

// ============================================================
// SCORE A SINGLE MARKET
// ============================================================

export interface ScoreMarketResult {
  scored: boolean;
  reason?: string;
  brierScore?: number;
  directionalCorrect?: boolean;
}

/**
 * Score a single resolved market
 * 
 * Writes:
 * - /shadow_scores/{marketId}/brier
 * - /shadow_scores/{marketId}/directional
 */
export async function scoreSingleMarket(
  resolutionId: string,
  runContextId: string
): Promise<ScoreMarketResult> {
  const db = getDb();

  // ════════════════════════════════════════════════════════════
  // 1. GET RESOLUTION
  // ════════════════════════════════════════════════════════════
  const resSnap = await db.ref(`resolutions/${resolutionId}`).once("value");
  if (!resSnap.exists()) {
    return { scored: false, reason: "resolution_not_found" };
  }
  const resolution = resSnap.val() as ResolutionEvent;

  // ════════════════════════════════════════════════════════════
  // 2. SKIP VOID MARKETS
  // ════════════════════════════════════════════════════════════
  if (resolution.outcomeNumeric === null) {
    return { scored: false, reason: "void_market" };
  }

  const marketId = resolution.marketId;
  const outcome = resolution.outcomeNumeric;

  // ════════════════════════════════════════════════════════════
  // 3. CHECK IF ALREADY SCORED
  // ════════════════════════════════════════════════════════════
  const existingScore = await db.ref(`shadow_scores/${marketId}/brier`).once("value");
  if (existingScore.exists()) {
    return { scored: false, reason: "already_scored" };
  }

  // ════════════════════════════════════════════════════════════
  // 4. SELECT FINAL SNAPSHOT
  // ════════════════════════════════════════════════════════════
  const selected = await selectFinalSnapshot(marketId, resolution.effectiveAt);
  if (!selected) {
    logger.warn(`[ShadowScore] No snapshot found for ${marketId}`);
    return { scored: false, reason: "no_snapshot_found" };
  }

  const { snapshot, source: snapshotType } = selected;
  const forecastProbability = snapshot.probability;

  // ════════════════════════════════════════════════════════════
  // 5. COMPUTE BRIER SCORE
  // ════════════════════════════════════════════════════════════
  const brierScore = computeBrierScore(forecastProbability, outcome);
  const now = new Date().toISOString();

  const brierRecord: BrierScoreV1 = {
    schemaVersion: 1,
    marketId,
    region: resolution.region,
    brierScore,
    forecastProbability,
    outcome,
    snapshotId: snapshot.snapshotId,
    snapshotType,
    resolutionId,
    runContextId,
    scoredAt: now,
    systemVersion: SYSTEM_VERSION
  };

  await db.ref(`shadow_scores/${marketId}/brier`).set(brierRecord);

  // ════════════════════════════════════════════════════════════
  // 6. COMPUTE DIRECTIONAL SCORE
  // ════════════════════════════════════════════════════════════
  const directionalCorrect = computeDirectionalCorrectness(forecastProbability, outcome);
  const confidence = computeConfidence(forecastProbability);

  const directionalRecord: DirectionalScoreV1 = {
    schemaVersion: 1,
    marketId,
    region: resolution.region,
    correct: directionalCorrect,
    forecastProbability,
    outcome,
    confidence,
    snapshotId: snapshot.snapshotId,
    resolutionId,
    scoredAt: now,
    systemVersion: SYSTEM_VERSION
  };

  await db.ref(`shadow_scores/${marketId}/directional`).set(directionalRecord);

  logger.info(`[ShadowScore] Scored ${marketId}: Brier=${brierScore.toFixed(4)}, Correct=${directionalCorrect}`);

  return {
    scored: true,
    brierScore,
    directionalCorrect
  };
}

// ============================================================
// SCORE ALL UNSCORED MARKETS
// ============================================================

export interface ScoreAllResult {
  scored: number;
  skipped: number;
  void: number;
  unscorable: number;
  alreadyScored: number;
  errors: number;
}

/**
 * Score all unscored resolved markets
 */
export async function scoreAllUnscored(
  runContextId: string
): Promise<ScoreAllResult> {
  const db = getDb();

  const result: ScoreAllResult = {
    scored: 0,
    skipped: 0,
    void: 0,
    unscorable: 0,
    alreadyScored: 0,
    errors: 0
  };

  // Get all resolutions
  const resolutionsSnap = await db.ref("resolutions").once("value");
  const resolutions = resolutionsSnap.val() || {};

  for (const [resolutionId, resolution] of Object.entries<any>(resolutions)) {
    // Skip superseded resolutions
    if (resolution.supersededAt) {
      result.skipped++;
      continue;
    }

    try {
      const scoreResult = await scoreSingleMarket(resolutionId, runContextId);

      if (scoreResult.scored) {
        result.scored++;
      } else {
        switch (scoreResult.reason) {
          case "void_market":
            result.void++;
            break;
          case "no_snapshot_found":
            result.unscorable++;
            break;
          case "already_scored":
            result.alreadyScored++;
            break;
          default:
            result.skipped++;
        }
      }
    } catch (error) {
      logger.error(`[ShadowScore] Error scoring ${resolutionId}:`, error);
      result.errors++;
    }
  }

  return result;
}