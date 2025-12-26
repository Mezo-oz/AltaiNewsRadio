import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger, getDb, sleep } from "../context";

import {
  ingestFromRSS,
  ingestFromList,
  ingestFromTelegram
} from "../runners";

import { TELEGRAM_CHANNELS } from "../sources/telegramRegistry";


/**
 * Analysis Sources (ISW, Critical Threats, CSIS, RUSI, UK MoD) - 7 AM UTC
 * Uses INDEX PAGE ENUMERATION (not RSS) for coverage proof
 * Note: Axios moved to news category (uses RSS)
 */
export const scheduledAnalysisIngestion = onSchedule(
  { schedule: '0 7 * * *', timeZone: 'UTC', memory: '2GiB', timeoutSeconds: 540 },
  async () => {
    logger.info('[Scheduled:Analysis] Starting analysis sources ingestion...');
    
    // Think tanks + government intel (all list-based)
    const analysisSources = [
      'understandingwar.org',  // ISW
      'criticalthreats.org',   // AEI Critical Threats
      'csis.org',              // CSIS
      'rusi.org',              // RUSI
      'gov.uk'                 // UK MoD Defence Intelligence
    ];
    const results: { source: string; ingested: number; words: number; planned: number; foundTotal: number; coverage: string }[] = [];
    
    for (const source of analysisSources) {
      try {
        // Use LIST ingestion (enumerates index pages) not RSS
        const run = await ingestFromList(source, 5);
        results.push({ 
          source, 
          ingested: run.stats.articlesIngested, 
          words: run.stats.totalWordsIngested,
          planned: run.stats.articlesPlanned,
          foundTotal: run.stats.articlesFoundTotal,
          coverage: `${Math.round(run.stats.coverageRatio * 100)}%`
        });
        await sleep(3000);
      } catch (error: any) {
        logger.error(`[Scheduled:Analysis] ${source} failed:`, error.message);
      }
    }
    
    const total = results.reduce((sum, r) => sum + r.ingested, 0);
    logger.info(`[Scheduled:Analysis] Complete: ${total} reports from ${analysisSources.length} sources`);
    logger.info(`[Scheduled:Analysis] Coverage: ${JSON.stringify(results.map(r => ({ source: r.source, coverage: r.coverage })))}`);
    
    const db = getDb();
    await db.ref(`ingestion_runs/scheduled/analysis/${new Date().toISOString().split('T')[0]}`).set({
      completedAt: Date.now(),
      category: 'analysis',
      results
    });
    
    // HEARTBEAT: For Pi auditing - includes coverage for analysis sources
    const avgCoverage = results.length > 0 
      ? results.reduce((sum, r) => sum + parseFloat(r.coverage), 0) / results.length 
      : 0;
    await db.ref('system/ingestion/lastRunByCategory/analysis').set({
      timestamp: Date.now(),
      articlesIngested: total,
      averageCoverage: `${Math.round(avgCoverage)}%`,
      status: total > 0 && avgCoverage >= 80 ? 'success' : avgCoverage < 80 ? 'low_coverage' : 'empty',
      expectedIntervalHours: 24,
      staleAfterMs: 28 * 60 * 60 * 1000,  // 28 hours
      lastError: null
    });
  }
);