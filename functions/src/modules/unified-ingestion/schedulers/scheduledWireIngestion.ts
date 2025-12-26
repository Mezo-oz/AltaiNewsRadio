import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger, getDb, sleep } from "../context";

import {
  ingestFromRSS,
  ingestFromList,
  ingestFromTelegram
} from "../runners";

import { TELEGRAM_CHANNELS } from "../sources/telegramRegistry";


/**
 * Wire Services (AP) - 6 AM UTC
 * Highest reliability, most time-sensitive
 * Uses LIST ingestion (not RSS) because RSS feeds are blocked/unreliable
 * Note: Reuters blocked, AFP disabled public access - AP is primary wire
 */
export const scheduledWireIngestion = onSchedule(
  { schedule: '0 6 * * *', timeZone: 'UTC', memory: '1GiB', timeoutSeconds: 300 },
  async () => {
    logger.info('[Scheduled:Wire] Starting wire services ingestion...');
    
    // AP is primary wire (Reuters blocked, AFP disabled public access)
    const wireSources = ['apnews.com'];
    const results: { source: string; ingested: number; words: number }[] = [];
    
    for (const source of wireSources) {
      try {
        // Use LIST ingestion (not RSS) - feeds are blocked/unreliable
        const run = await ingestFromList(source, 15);  // Higher limit since single source
        results.push({ source, ingested: run.stats.articlesIngested, words: run.stats.totalWordsIngested });
        await sleep(3000);
      } catch (error: any) {
        logger.error(`[Scheduled:Wire] ${source} failed:`, error.message);
      }
    }
    
    const total = results.reduce((sum, r) => sum + r.ingested, 0);
    logger.info(`[Scheduled:Wire] Complete: ${total} articles from ${wireSources.length} sources`);
    
    // Store run summary
    const db = getDb();
    await db.ref(`ingestion_runs/scheduled/wire/${new Date().toISOString().split('T')[0]}`).set({
      completedAt: Date.now(),
      category: 'wire',
      results
    });
    
    // HEARTBEAT: For Pi auditing
    await db.ref('system/ingestion/lastRunByCategory/wire').set({
      timestamp: Date.now(),
      articlesIngested: total,
      status: total > 0 ? 'success' : 'empty',
      expectedIntervalHours: 24,
      staleAfterMs: 28 * 60 * 60 * 1000,  // 28 hours (24h + 4h buffer)
      lastError: null
    });
  }
);