/**
 * ASSESSMENT SCHEDULER
 * 
 * FIX #6: Cost ceiling with persistent cursor.
 * Market count doubling does not double hourly cost.
 * 
 * @version 1.1.0
 */

import * as functions from 'firebase-functions/v1';
import { logger } from 'firebase-functions';

import {
  checkAssessmentEligibility,
  writeSkipRecord,
  generateDailySnapshot,
  saveSnapshot
} from '../assessment-hardening';

import {
  alertStaleCountries,
  alertHighFallbackRate,
  alertPendingProposalsBacklog
} from '../core/alerting';

import {
  Market,
  SchedulerCursor,
  getCursor,
  saveCursor,
  resetCursor,
  getActiveMarkets,
  getNextBatch,
  getMaxMarketsPerRun,
  getSchedulerProgress
} from './scheduler-cursor';

// ═══════════════════════════════════════════════════════════════════════════════
// ASSESSMENT RUNNER (STUB)
// ═══════════════════════════════════════════════════════════════════════════════

async function runDeepAssessment(market: Market): Promise<void> {
  // TODO: Implement actual LLM assessment
  logger.info(`[Scheduler] Running deep assessment: ${market.marketId}`);
}

async function runTriageAssessment(market: Market): Promise<void> {
  // TODO: Implement triage assessment
  logger.info(`[Scheduler] Running triage assessment: ${market.marketId}`);
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN SCHEDULER
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Run assessments for next batch of markets.
 * Uses cursor for deterministic pagination.
 * Runs every hour.
 */
export const runScheduledAssessments = functions
  .runWith({ timeoutSeconds: 540, memory: '1GB' })
  .pubsub.schedule('every 1 hours')
  .onRun(async () => {
    const runStartTime = Date.now();
    const maxPerRun = await getMaxMarketsPerRun();
    
    logger.info(`[Scheduler] Starting assessment run (max ${maxPerRun} markets)`);
    
    const allMarkets = await getActiveMarkets();
    const cursor = await getCursor();
    
    const { markets, isNewCycle } = await getNextBatch(allMarkets, cursor, maxPerRun);
    
    if (isNewCycle) {
      logger.info(`[Scheduler] Starting new cycle over ${allMarkets.length} markets`);
    } else {
      logger.info(`[Scheduler] Resuming from cursor: ${cursor?.lastMarketId}`);
    }
    
    if (markets.length === 0) {
      logger.info('[Scheduler] No markets to process');
      return null;
    }
    
    let assessed = 0;
    let skipped = 0;
    let triaged = 0;
    let lastProcessedId = '';
    
    for (const market of markets) {
      try {
        const eligibility = await checkAssessmentEligibility(
          market.marketId,
          market.country
        );
        
        if (!eligibility.eligibleForAssessment) {
          await writeSkipRecord(market.marketId, market.country, eligibility);
          skipped++;
        } else if (eligibility.allowedAssessmentLevel === 'triage') {
          await runTriageAssessment(market);
          triaged++;
        } else {
          await runDeepAssessment(market);
          assessed++;
        }
        
        lastProcessedId = market.marketId;
        
      } catch (error: any) {
        logger.error(`[Scheduler] Error on ${market.marketId}: ${error.message}`);
        lastProcessedId = market.marketId;
      }
    }
    
    // Save cursor
    const newCursor: SchedulerCursor = {
      lastMarketId: lastProcessedId,
      lastRunAt: new Date().toISOString(),
      marketsProcessed: markets.length,
      cycleId: isNewCycle ? `cycle_${Date.now()}` : (cursor?.cycleId || `cycle_${Date.now()}`)
    };
    
    await saveCursor(newCursor);
    
    const elapsed = Date.now() - runStartTime;
    logger.info(
      `[Scheduler] Complete in ${elapsed}ms: ` +
      `${assessed} deep, ${triaged} triage, ${skipped} skipped ` +
      `(${markets.length}/${allMarkets.length} markets this run)`
    );
    
    return null;
  });

// ═══════════════════════════════════════════════════════════════════════════════
// DAILY SNAPSHOT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Generate daily integrity snapshot and send alerts.
 * Runs daily at midnight UTC.
 */
export const runDailySnapshot = functions
  .runWith({ timeoutSeconds: 120 })
  .pubsub.schedule('0 0 * * *')
  .timeZone('UTC')
  .onRun(async () => {
    logger.info('[Scheduler] Generating daily snapshot');
    
    try {
      const snapshot = await generateDailySnapshot();
      await saveSnapshot(snapshot);
      
      if (snapshot.flags.staleCountries.length > 0) {
        await alertStaleCountries(snapshot.flags.staleCountries);
      }
      
      if (snapshot.assessments.fallbackRate > 50) {
        await alertHighFallbackRate(snapshot.assessments.fallbackRate);
      }
      
      if (snapshot.proposals.pendingProposals > 10) {
        await alertPendingProposalsBacklog(
          snapshot.proposals.pendingProposals,
          snapshot.proposals.oldestPendingProposalHours
        );
      }
      
      logger.info(`[Scheduler] Snapshot saved for ${snapshot.date}`);
      
    } catch (error: any) {
      logger.error(`[Scheduler] Snapshot failed: ${error.message}`);
    }
    
    return null;
  });

// ═══════════════════════════════════════════════════════════════════════════════
// RETRY SKIPPED
// ═══════════════════════════════════════════════════════════════════════════════

import { getDb } from '../../utils';

/**
 * Retry assessments that were skipped but are now retryable.
 * Runs every 6 hours.
 */
export const retrySkippedAssessments = functions
  .runWith({ timeoutSeconds: 300 })
  .pubsub.schedule('0 */6 * * *')
  .onRun(async () => {
    logger.info('[Scheduler] Checking retryable skips');
    
    try {
      const db = getDb();
      const now = new Date().toISOString();
      const skipsRef = db.ref('assessment_skips');
      const snapshot = await skipsRef.once('value');
      
      if (!snapshot.exists()) return null;
      
      let retried = 0;
      
      snapshot.forEach((marketSnap: any) => {
        marketSnap.forEach((skipSnap: any) => {
          const skip = skipSnap.val();
          if (skip.retryable && skip.retryAfter && skip.retryAfter < now) {
            retried++;
          }
        });
      });
      
      logger.info(`[Scheduler] Identified ${retried} retryable assessments`);
      
    } catch (error: any) {
      logger.error(`[Scheduler] Retry check failed: ${error.message}`);
    }
    
    return null;
  });

// ═══════════════════════════════════════════════════════════════════════════════
// ADMIN FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

export const resetSchedulerCursor = functions.https.onCall(async (data, context) => {
  if (!context.auth?.token.admin) {
    throw new functions.https.HttpsError('permission-denied', 'Admin required');
  }
  
  await resetCursor();
  logger.info(`[Scheduler] Cursor reset by ${context.auth.uid}`);
  
  return { success: true };
});

export const getSchedulerStatus = functions.https.onCall(async (data, context) => {
  if (!context.auth?.token.admin && !context.auth?.token.ops) {
    throw new functions.https.HttpsError('permission-denied', 'Ops or Admin required');
  }
  
  return await getSchedulerProgress();
});
