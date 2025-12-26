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

import { extractArticle } from "../extraction/extractArticle";

/**
 * Test extraction without storing
 */
export const testExtract = onRequest(
  { cors: true, memory: '512MiB', timeoutSeconds: 60 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    const url = req.query.url as string;
    if (!url) {
      res.status(400).json({ error: 'Missing url parameter' });
      return;
    }
    
    try {
      // Find matching source config
      const domain = new URL(url).hostname.replace(/^www\./, '');
      const config = SOURCE_REGISTRY[domain] || SOURCE_REGISTRY[domain.split('.').slice(-2).join('.')];
      
      if (!config) {
        res.status(400).json({ 
          error: `Unknown source domain: ${domain}`,
          availableSources: Object.keys(SOURCE_REGISTRY)
        });
        return;
      }
      
      const article = await extractArticle(url, config);
      
      if (!article) {
        res.status(422).json({ error: 'Extraction failed - could not extract content' });
        return;
      }
      
      res.json({
        success: true,
        article: {
          source: article.source,
          title: article.title,
          wordCount: article.wordCount,
          regions: article.regions,
          reliability: article.reliability,
          reliabilityTier: article.reliabilityTier,
          publishedAt: article.publishedAt,
          audit: article.audit,
          // Show full text preview (first 2000 chars) + indicator of total length
          fullTextPreview: article.fullText.substring(0, 2000),
          fullTextTotalChars: article.fullText.length,
          fullTextTotalWords: article.wordCount
        }
      });
      
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
);