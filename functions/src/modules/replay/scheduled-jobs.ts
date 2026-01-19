/**
 * REPLAY MODULE - SCHEDULED JOBS
 *
 * Firebase scheduled functions for:
 * - Daily drift metrics aggregation
 * - Periodic evaluation runs
 *
 * SAFETY: These jobs are READ-ONLY with respect to:
 * - Decision logic
 * - Model parameters
 * - Base rates
 * - Canonical assessment paths
 *
 * All outputs go to /metrics/ paths.
 */

import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { computeDailyMetrics, getDailyMetrics } from './drift-monitor';
import { runEvaluation } from './evaluation';

/**
 * Aggregate daily drift metrics.
 *
 * Runs daily at 1:00 AM UTC.
 * Aggregates all assessment runs from the previous day into /metrics/daily/{date}.
 */
export const aggregateDailyMetrics = onSchedule({
  schedule: '0 1 * * *', // 1:00 AM UTC daily
  timeZone: 'UTC',
  memory: '512MiB',
  timeoutSeconds: 120,
}, async () => {
  // Compute for yesterday
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const date = yesterday.toISOString().split('T')[0];

  logger.info('[ScheduledJob] Starting daily metrics aggregation', { date });

  try {
    const metrics = await computeDailyMetrics(date);
    logger.info('[ScheduledJob] Daily metrics aggregation complete', {
      date,
      runCount: metrics.runCount,
      meanDelta: metrics.meanDelta,
    });
  } catch (error) {
    logger.error('[ScheduledJob] Daily metrics aggregation failed', {
      date,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
});

/**
 * Run weekly evaluation.
 *
 * Runs every Sunday at 2:00 AM UTC.
 * Computes Brier scores and calibration for all resolved markets.
 */
export const weeklyEvaluation = onSchedule({
  schedule: '0 2 * * 0', // 2:00 AM UTC on Sundays
  timeZone: 'UTC',
  memory: '1GiB',
  timeoutSeconds: 300,
}, async () => {
  const date = new Date().toISOString().split('T')[0];

  logger.info('[ScheduledJob] Starting weekly evaluation', { date });

  try {
    const metrics = await runEvaluation(date);
    logger.info('[ScheduledJob] Weekly evaluation complete', {
      date,
      brierScore: metrics.overallBrierScore,
      marketCount: metrics.resolvedMarketCount,
    });
  } catch (error) {
    logger.error('[ScheduledJob] Weekly evaluation failed', {
      date,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
});

/**
 * Manual HTTP trigger to test daily metrics aggregation.
 *
 * GET /triggerDailyMetrics?date=2026-01-15
 *
 * If no date is provided, defaults to yesterday.
 */
/**
 * Test endpoint to verify recordAssessmentRun is working.
 *
 * GET /testRecordRun
 *
 * Creates a synthetic run record to verify the drift monitoring pipeline.
 */
export const testRecordRun = onRequest({
  memory: '256MiB',
  timeoutSeconds: 30,
}, async (req, res) => {
  const { recordAssessmentRun } = await import('./drift-monitor');

  try {
    const runId = await recordAssessmentRun({
      marketId: 'test-market-' + Date.now(),
      region: 'test',
      baseRate: 50,
      delta: 5,
      finalProb: 55,
      confidence: 'medium',
      evidenceCount: 10,
      tierCounts: { tier1: 5, tier2: 3, tier3: 2 },
      ragStats: { enabled: false, contextCount: 0, retrievalTimeMs: 0 },
    });

    res.status(200).json({
      success: true,
      runId,
      message: 'Test run recorded successfully',
      writtenTo: `runs/${runId}`,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

export const triggerDailyMetrics = onRequest({
  memory: '512MiB',
  timeoutSeconds: 120,
}, async (req, res) => {
  // Get date from query param or default to yesterday
  let date = req.query.date as string | undefined;

  if (!date) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    date = yesterday.toISOString().split('T')[0];
  }

  // Validate date format
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD.' });
    return;
  }

  logger.info('[ManualTrigger] Starting daily metrics aggregation', { date });

  try {
    const metrics = await computeDailyMetrics(date);

    logger.info('[ManualTrigger] Daily metrics aggregation complete', {
      date,
      runCount: metrics.runCount,
      meanDelta: metrics.meanDelta,
    });

    res.status(200).json({
      success: true,
      date,
      metrics,
      writtenTo: `metrics/daily/${date}`,
    });
  } catch (error) {
    logger.error('[ManualTrigger] Daily metrics aggregation failed', {
      date,
      error: error instanceof Error ? error.message : String(error),
    });

    res.status(500).json({
      success: false,
      date,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});
