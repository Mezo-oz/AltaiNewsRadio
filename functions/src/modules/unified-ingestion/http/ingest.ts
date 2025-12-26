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


/**
 * Manual trigger for any source
 */
export const ingest = onRequest(
  { cors: true, memory: '1GiB', timeoutSeconds: 540 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    const source = req.query.source as string || req.body?.source;
    const limit = parseInt(req.query.limit as string) || 10;
    
    if (!source) {
      res.status(400).json({ 
        error: 'Missing source parameter',
        availableSources: {
          rss: Object.entries(SOURCE_REGISTRY).filter(([_, c]) => c.rssUrl).map(([d]) => d),
          list: Object.entries(SOURCE_REGISTRY).filter(([_, c]) => c.listUrl).map(([d]) => d),
          telegram: Object.keys(TELEGRAM_CHANNELS)
        }
      });
      return;
    }
    
    try {
      let run: IngestionRun;
      
      if (source === 'telegram' || TELEGRAM_CHANNELS[source]) {
        run = await ingestFromTelegram(source === 'telegram' ? undefined : [source]);
      } else if (SOURCE_REGISTRY[source]?.rssUrl) {
        run = await ingestFromRSS(source, limit);
      } else if (SOURCE_REGISTRY[source]?.listUrl) {
        run = await ingestFromList(source, limit);
      } else {
        res.status(400).json({ error: `Unknown source: ${source}` });
        return;
      }
      
      res.json({
        success: true,
        run: {
          id: run.id,
          source: run.source,
          duration: `${((run.completedAt || Date.now()) - run.startedAt) / 1000}s`,
          stats: run.stats,
          errors: run.errors.length > 0 ? run.errors : undefined
        }
      });
      
    } catch (error: any) {
      logger.error('[Ingest] Error:', error);
      res.status(500).json({ error: error.message });
    }
  }
);