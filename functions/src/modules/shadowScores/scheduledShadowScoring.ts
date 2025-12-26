/**
 * Scheduled Shadow Scoring (V1.1)
 * 
 * Daily job that:
 * 1. Scores all unscored resolved markets
 * 2. Recomputes calibration buckets
 * 
 * INVARIANT: This is shadow scoring - READ-ONLY, no feedback to beliefs.
 * Runs daily at 6 AM UTC (after resolution poll has had time to run).
 */

import { onSchedule } from "firebase-functions/v2/scheduler";
import { onRequest } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { randomUUID } from "crypto";
import { getDb, handleCors, requireAdminUser } from "../../utils";
import { scoreAllUnscored } from "./computeBrier";
import { computeCalibration } from "./computeCalibration";
import type { ShadowScoringRun } from "./types";

// System version for audit trail
const SYSTEM_VERSION =
  process.env.AIE_VERSION ??
  process.env.GIT_SHA ??
  "dev";

// ============================================================
// SCORING JOB
// ============================================================

async function runShadowScoring(): Promise<ShadowScoringRun> {
  const db = getDb();
  const runId = randomUUID();
  const runContextId = `shadow-scoring-${runId}`;
  const startedAt = new Date().toISOString();
  const errors: string[] = [];

  logger.info(`[ShadowScoring] Starting run ${runId}`);

  // ════════════════════════════════════════════════════════════
  // 1. SCORE ALL UNSCORED MARKETS
  // ════════════════════════════════════════════════════════════
  let scoreResult;
  try {
    scoreResult = await scoreAllUnscored(runContextId);
    logger.info(`[ShadowScoring] Scored ${scoreResult.scored} markets`);
  } catch (error) {
    const msg = `Scoring failed: ${(error as Error).message}`;
    logger.error(`[ShadowScoring] ${msg}`);
    errors.push(msg);
    scoreResult = {
      scored: 0,
      skipped: 0,
      void: 0,
      unscorable: 0,
      alreadyScored: 0,
      errors: 1
    };
  }

  // ════════════════════════════════════════════════════════════
  // 2. RECOMPUTE CALIBRATION
  // ════════════════════════════════════════════════════════════
  try {
    const calibration = await computeCalibration(runContextId);
    logger.info(`[ShadowScoring] Calibration complete: mean Brier=${calibration.meanBrierScore.toFixed(4)}`);
  } catch (error) {
    const msg = `Calibration failed: ${(error as Error).message}`;
    logger.error(`[ShadowScoring] ${msg}`);
    errors.push(msg);
  }

  // ════════════════════════════════════════════════════════════
  // 3. RECORD RUN
  // ════════════════════════════════════════════════════════════
  const completedAt = new Date().toISOString();
  
  const run: ShadowScoringRun = {
    runId,
    runContextId,
    startedAt,
    completedAt,
    marketsScored: scoreResult.scored,
    marketsSkipped: scoreResult.skipped + scoreResult.alreadyScored,
    marketsVoid: scoreResult.void,
    marketsUnscorable: scoreResult.unscorable,
    errors,
    systemVersion: SYSTEM_VERSION
  };

  await db.ref(`shadow_scores/_runs/${runId}`).set(run);
  await db.ref("system/lastShadowScoringRun").set({
    runId,
    completedAt,
    marketsScored: scoreResult.scored
  });

  logger.info(`[ShadowScoring] Run ${runId} complete`);

  return run;
}

// ============================================================
// SCHEDULED FUNCTION
// ============================================================

/**
 * Scheduled shadow scoring - runs daily at 6 AM UTC
 */
export const scheduledShadowScoring = onSchedule(
  {
    schedule: "0 6 * * *",  // Daily at 6 AM UTC
    memory: "1GiB",
    timeoutSeconds: 540,    // 9 minutes
    retryCount: 1
  },
  async () => {
    await runShadowScoring();
  }
);

// ============================================================
// MANUAL TRIGGER
// ============================================================

/**
 * Manual trigger for shadow scoring (admin only)
 */
export const runShadowScoringManual = onRequest(
  {
    cors: true,
    memory: "1GiB",
    timeoutSeconds: 540,
  },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    logger.warn("[ShadowScoring] Manual run triggered (NO AUTH, V1)");

    try {
      const result = await runShadowScoring();

      res.json({
        ok: true,
        ...result,
      });
    } catch (error) {
      logger.error("[ShadowScoring] Manual run error:", error);
      res.status(500).json({
        error: (error as Error).message,
      });
    }
  }
);


// ============================================================
// STATUS ENDPOINT
// ============================================================

/**
 * Get shadow scoring status and calibration summary
 */
export const getShadowScoringStatus = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      const db = getDb();

      const [lastRunSnap, calibrationSnap] = await Promise.all([
        db.ref("system/lastShadowScoringRun").once("value"),
        db.ref("shadow_scores/_calibration/summary").once("value")
      ]);

      res.json({
        lastRun: lastRunSnap.val(),
        calibration: calibrationSnap.val()
      });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);