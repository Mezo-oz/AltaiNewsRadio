import { logger, sleep } from "../context";

import type { IngestionRun } from "../core/types";
import { SOURCE_REGISTRY } from "../sources/sourceRegistry";

import { extractArticle } from "../extraction/extractArticle";
import { logIngestionRun } from "../shared/logging";
import { fetchRSSFeed } from "../extraction/rss";

import { storeArticle } from "../storage/storeArticle";
import {
  isSourcePaused,
  recordSourceSuccess,
  recordSourceFailure
} from "../circuitBreaker/sourceHealth";

import {
  CIRCUIT_BREAKER_CONFIG,
  COVERAGE_THRESHOLD
} from "../core/constants";

import { getCheerio } from "../context";
/**
 * Ingest from RSS-based source (Reuters, AP, BBC, etc)
 * Includes circuit breaker protection
 */
export async function ingestFromRSS(sourceDomain: string, limit: number = 15): Promise<IngestionRun> {
  const config = SOURCE_REGISTRY[sourceDomain];
  if (!config || !config.rssUrl) {
    throw new Error(`No RSS config for ${sourceDomain}`);
  }
  
  // CIRCUIT BREAKER: Check if source is paused
  const pauseCheck = await isSourcePaused(sourceDomain);
  if (pauseCheck.paused) {
    logger.warn(`[Ingest] SKIPPED ${config.name}: ${pauseCheck.reason}`);
    return {
      id: `${sourceDomain.replace(/\./g, '-')}-${Date.now()}-paused`,
      startedAt: Date.now(),
      completedAt: Date.now(),
      source: config.name,
      category: config.sourceType === 'wire' ? 'wire' : config.sourceType === 'analysis' ? 'analysis' : 'news',
      trigger: 'manual',
      stats: {
        articlesFoundTotal: 0,
        articlesPlanned: 0,
        articlesIngested: 0,
        articlesDuplicate: 0,
        articlesFailedExtraction: 0,
        totalWordsIngested: 0,
        coverageRatio: 0
      },
      articles: [],
      errors: [`Source paused until ${new Date(pauseCheck.resumesAt!).toISOString()}: ${pauseCheck.reason}`]
    };
  }
  
  // Determine category from sourceType
  const category = config.sourceType === 'wire' ? 'wire' : 
                   config.sourceType === 'analysis' ? 'analysis' : 'news';
  
  // Enforce max articles per source
  const effectiveLimit = Math.min(limit, CIRCUIT_BREAKER_CONFIG.maxArticlesPerSourcePerRun);
  
  const sanitizedDomain = sourceDomain.replace(/\./g, '-');
  const runId = `${sanitizedDomain}-${Date.now()}`;
  const run: IngestionRun = {
    id: runId,
    startedAt: Date.now(),
    source: config.name,
    category,
    trigger: 'manual',
    stats: {
      articlesFoundTotal: 0,
      articlesPlanned: 0,
      articlesIngested: 0,
      articlesDuplicate: 0,
      articlesFailedExtraction: 0,
      totalWordsIngested: 0,
      coverageRatio: 0
    },
    byRegion: {},
    articles: [],
    errors: []
  };
  
  logger.info(`[Ingest] Starting RSS ingestion: ${config.name}`);
  
  let overallSuccess = false;
  
  try {
    const rssItems = await fetchRSSFeed(config.rssUrl);
    run.stats.articlesFoundTotal = rssItems.length;
    run.stats.articlesPlanned = Math.min(rssItems.length, effectiveLimit);
    
    // RSS feed fetched successfully
    overallSuccess = rssItems.length > 0;
    
    let processed = 0;
    for (const item of rssItems) {
      if (processed >= effectiveLimit) break;
      
      try {
        const article = await extractArticle(item.link, config);
        
        if (!article) {
          run.stats.articlesFailedExtraction++;
          run.articles.push({ url: item.link, status: 'failed', error: 'Extraction failed' });
          continue;
        }
        
        const storeResult = await storeArticle(article);
        
        if (storeResult.stored) {
          run.stats.articlesIngested++;
          run.stats.totalWordsIngested += article.wordCount;
          run.articles.push({ url: item.link, status: 'ingested', wordCount: article.wordCount });
          
          // Track by region
          for (const region of article.regions) {
            run.byRegion![region] = (run.byRegion![region] || 0) + 1;
          }
        } else {
          run.stats.articlesDuplicate++;
          run.articles.push({ url: item.link, status: 'duplicate', skipReason: storeResult.reason });
        }
        
        processed++;
        await sleep(config.delayMs);
        
      } catch (error: any) {
        run.errors.push(`${item.link}: ${error.message}`);
        run.articles.push({ url: item.link, status: 'failed', error: error.message });
      }
    }
    
  } catch (error: any) {
    run.errors.push(`RSS fetch failed: ${error.message}`);
    overallSuccess = false;
  }
  
  // CIRCUIT BREAKER: Record success or failure
  if (overallSuccess && run.stats.articlesIngested > 0) {
    await recordSourceSuccess(sourceDomain);
  } else if (run.stats.articlesFoundTotal === 0) {
    // No items found = potential source issue
    await recordSourceFailure(sourceDomain, run.errors.join('; ') || 'No articles found');
  }
  
  // Calculate coverage ratio based on PLANNED, not total
  // (We don't want to fail because RSS has 100 items but we only intended to process 10)
  run.stats.coverageRatio = run.stats.articlesPlanned > 0 
    ? run.stats.articlesIngested / run.stats.articlesPlanned 
    : 0;
  
  run.completedAt = Date.now();
  await logIngestionRun(run);
  
  logger.info(`[Ingest] Completed ${config.name}: ${run.stats.articlesIngested}/${run.stats.articlesPlanned} planned (${run.stats.articlesFoundTotal} total on feed), ${Math.round(run.stats.coverageRatio * 100)}% coverage, ${run.stats.totalWordsIngested} words`);
  return run;
}