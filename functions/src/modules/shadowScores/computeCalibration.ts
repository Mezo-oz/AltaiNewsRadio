/**
 * Calibration Computation (V1.1)
 * 
 * Computes calibration buckets from scored markets.
 * 
 * INVARIANT: This is shadow scoring - READ-ONLY, no feedback.
 */

import { logger } from "firebase-functions";
import { getDb } from "../../utils";
import {
  CalibrationBucketV1,
  CalibrationSummaryV1,
  CalibrationBucketName,
  BrierScoreV1,
  ALL_CALIBRATION_BUCKETS,
  getBucketForProbability,
  getBucketMidpoint
} from "./types";

// System version for audit trail
const SYSTEM_VERSION =
  process.env.AIE_VERSION ??
  process.env.GIT_SHA ??
  "dev";

// ============================================================
// CALIBRATION COMPUTATION
// ============================================================

interface BucketAccumulator {
  marketIds: string[];
  yesCount: number;
}

/**
 * Compute calibration buckets from all scored markets
 * 
 * Writes:
 * - /shadow_scores/_calibration/{bucket}
 * - /shadow_scores/_calibration/summary
 */
export async function computeCalibration(
  runContextId: string
): Promise<CalibrationSummaryV1> {
  const db = getDb();
  const now = new Date().toISOString();

  // ════════════════════════════════════════════════════════════
  // 1. GATHER ALL BRIER SCORES
  // ════════════════════════════════════════════════════════════
  // 1. GATHER ONLY BRIER SCORES (CANONICAL SOURCE)
    const brierSnap = await db
      .ref("shadow_scores")
      .orderByChild("brier/schemaVersion")
      .equalTo(1)
      .once("value");

    const allScores = brierSnap.val() || {};


  // Initialize bucket accumulators
  const buckets: Record<CalibrationBucketName, BucketAccumulator> = {} as any;
  for (const bucket of ALL_CALIBRATION_BUCKETS) {
    buckets[bucket] = { marketIds: [], yesCount: 0 };
  }

  let totalBrier = 0;
  let totalMarkets = 0;
  let voidedMarkets = 0;
  let unscorableMarkets = 0;

  // ════════════════════════════════════════════════════════════
  // 2. ASSIGN EACH MARKET TO A BUCKET
  // ════════════════════════════════════════════════════════════
  for (const [marketId, marketScores] of Object.entries<any>(allScores)) {
  const brierScore = marketScores.brier as BrierScoreV1 | undefined;
  if (!brierScore) continue;
    
    if (!brierScore) {
      unscorableMarkets++;
      continue;
    }

    const bucket = getBucketForProbability(brierScore.forecastProbability);
    buckets[bucket].marketIds.push(marketId);
    
    if (brierScore.outcome === 1) {
      buckets[bucket].yesCount++;
    }

    totalBrier += brierScore.brierScore;
    totalMarkets++;
  }

  // ════════════════════════════════════════════════════════════
  // 3. COMPUTE BUCKET STATISTICS
  // ════════════════════════════════════════════════════════════
  let overconfidenceSum = 0;
  let overconfidenceCount = 0;
  let underconfidenceSum = 0;
  let underconfidenceCount = 0;

  for (const bucketName of ALL_CALIBRATION_BUCKETS) {
    const bucket = buckets[bucketName];
    const marketCount = bucket.marketIds.length;
    const expectedFrequency = getBucketMidpoint(bucketName);
    
    const observedFrequency = marketCount > 0 
      ? bucket.yesCount / marketCount 
      : 0;
    
    const calibrationError = observedFrequency - expectedFrequency;

    // Track over/underconfidence
    if (marketCount > 0) {
      if (calibrationError > 0) {
        // Observed > Expected = Underconfident (we said lower than reality)
        underconfidenceSum += Math.abs(calibrationError);
        underconfidenceCount++;
      } else if (calibrationError < 0) {
        // Observed < Expected = Overconfident (we said higher than reality)
        overconfidenceSum += Math.abs(calibrationError);
        overconfidenceCount++;
      }
    }

    const bucketRecord: CalibrationBucketV1 = {
      schemaVersion: 1,
      bucket: bucketName,
      marketCount,
      yesCount: bucket.yesCount,
      expectedFrequency,
      observedFrequency,
      calibrationError,
      marketIds: bucket.marketIds,
      computedAt: now,
      systemVersion: SYSTEM_VERSION,
      runContextId
    };

    await db.ref(`shadow_scores/_calibration/${bucketKey(bucketName)}`).set(bucketRecord);

  }

  // ════════════════════════════════════════════════════════════
  // 4. COMPUTE SUMMARY
  // ════════════════════════════════════════════════════════════
  const overconfidenceScore = overconfidenceCount > 0 
    ? overconfidenceSum / overconfidenceCount 
    : 0;
  
  const underconfidenceScore = underconfidenceCount > 0 
    ? underconfidenceSum / underconfidenceCount 
    : 0;

  const meanBrierScore = totalMarkets > 0 
    ? totalBrier / totalMarkets 
    : 1;  // Worst case if no data

  const summary: CalibrationSummaryV1 = {
    schemaVersion: 1,
    overconfidenceScore,
    underconfidenceScore,
    netBias: overconfidenceScore - underconfidenceScore,
    meanBrierScore,
    totalMarkets,
    voidedMarkets,
    unscorableMarkets,
    computedAt: now,
    systemVersion: SYSTEM_VERSION,
    runContextId
  };

  await db.ref("shadow_scores/_calibration/summary").set(summary);

  logger.info(`[Calibration] Computed: ${totalMarkets} markets, mean Brier=${meanBrierScore.toFixed(4)}, bias=${summary.netBias.toFixed(4)}`);

  return summary;
}

function bucketKey(bucketName: CalibrationBucketName): string {
  // "0.0-0.1" → "0_1"
  const [low, high] = bucketName.split("-");
  return `${Math.round(parseFloat(low) * 10)}_${Math.round(parseFloat(high) * 10)}`;
}
