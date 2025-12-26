import { onRequest } from "firebase-functions/v2/https";
import { logger, getDb, handleCors } from "../context";

import type { IngestionRun } from "../core/types";
import { SOURCE_REGISTRY } from "../sources/sourceRegistry";
import { TELEGRAM_CHANNELS } from "../sources/telegramRegistry";

import {
  ingestFromRSS,
  ingestFromList,
  ingestFromTelegram
} from "../runners";

import { REGION_KEYWORDS } from "../core/constants";

/**
 * Get ingestion status and history
 */
export const ingestionStatus = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    const db = getDb();
    
    try {
      // Get latest runs by source
      const latestSnap = await db.ref('ingestion_runs/latest').once('value');
      const latest = latestSnap.val() || {};
      
      // Get article counts by region
      const regionCounts: Record<string, number> = {};
      for (const region of Object.keys(REGION_KEYWORDS)) {
        const countSnap = await db.ref(`articles_by_region/${region}`).once('value');
        regionCounts[region] = countSnap.numChildren();
      }
      
      // Get total article count
      const totalSnap = await db.ref('articles').once('value');
      const totalCount = totalSnap.numChildren();
      
      res.json({
        totalArticles: totalCount,
        articlesByRegion: regionCounts,
        latestIngestionRuns: Object.entries(latest).map(([source, run]: [string, any]) => ({
          source,
          completedAt: run.completedAt,
          articlesIngested: run.stats?.articlesIngested,
          totalWords: run.stats?.totalWordsIngested
        })),
        sources: {
          rss: Object.entries(SOURCE_REGISTRY).filter(([_, c]) => c.rssUrl).map(([d, c]) => ({ domain: d, name: c.name })),
          list: Object.entries(SOURCE_REGISTRY).filter(([_, c]) => c.listUrl).map(([d, c]) => ({ domain: d, name: c.name })),
          telegram: Object.entries(TELEGRAM_CHANNELS).map(([u, c]) => ({ username: u, name: c.name }))
        }
      });
      
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
);