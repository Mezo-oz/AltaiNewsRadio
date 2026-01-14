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
import { logger } from 'firebase-functions';
import { computeDailyMetrics } from './drift-monitor';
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
