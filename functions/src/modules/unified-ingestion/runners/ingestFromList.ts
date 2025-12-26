import { logger, sleep } from "../context";

import type { IngestionRun } from "../core/types";
import { SOURCE_REGISTRY } from "../sources/sourceRegistry";

import { extractArticle } from "../extraction/extractArticle";
import { logIngestionRun, alertIngestionFailure } from "../shared/logging";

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

import { fetchWithRetry } from "../extraction/extractArticle";

/**
 * Ingest from list-based source (ISW, Critical Threats)
 * Includes circuit breaker protection
 */
export async function ingestFromList(sourceDomain: string, limit: number = 10): Promise<IngestionRun> {
  const config = SOURCE_REGISTRY[sourceDomain];
  if (!config || !config.listUrl) {
    throw new Error(`No list config for ${sourceDomain}`);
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
      category: 'analysis',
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
  
  // Enforce max articles per source
  const effectiveLimit = Math.min(limit, CIRCUIT_BREAKER_CONFIG.maxArticlesPerSourcePerRun);
  
  const sanitizedDomain = sourceDomain.replace(/\./g, '-');
  const runId = `${sanitizedDomain}-${Date.now()}`;
  const run: IngestionRun = {
    id: runId,
    startedAt: Date.now(),
    source: config.name,
    category: 'analysis',  // List-based sources are typically analysis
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
  
  logger.info(`[Ingest] Starting list ingestion: ${config.name}`);
  
  let overallSuccess = false;
  
  try {
    const fetchResult = await fetchWithRetry(config.listUrl);
    if (!fetchResult) {
      throw new Error(`Failed to fetch list page: ${config.listUrl}`);
    }
    
    logger.info(`[Ingest] ${config.name}: Fetched list page (${fetchResult.html.length} chars, ${fetchResult.durationMs}ms)`);
    
    const cheerio = getCheerio();
    const $ = cheerio.load(fetchResult.html);
    
    const links: string[] = [];
    $(config.listSelector).each((_, el) => {
      let href = $(el).attr('href');
      if (href) {
        if (!href.startsWith('http')) {
          href = `${config.baseUrl || `https://${config.domain}`}${href}`;
        }
        if (!links.includes(href)) {
          links.push(href);
        }
      }
    });
    
    logger.info(`[Ingest] ${config.name}: Found ${links.length} links using selector "${config.listSelector}"`);
    if (links.length > 0) {
      logger.info(`[Ingest] ${config.name}: First 3 links: ${links.slice(0, 3).join(', ')}`);
    }
    
    run.stats.articlesFoundTotal = links.length;
    run.stats.articlesPlanned = Math.min(links.length, effectiveLimit);
    
    // List page fetched and links found = success
    overallSuccess = links.length > 0;
    
    let processed = 0;
    for (const link of links.slice(0, effectiveLimit)) {
      try {
        const article = await extractArticle(link, config);
        
        if (!article) {
          run.stats.articlesFailedExtraction++;
          run.articles.push({ url: link, status: 'failed', error: 'Extraction failed' });
          continue;
        }
        
        const storeResult = await storeArticle(article);
        
        if (storeResult.stored) {
          run.stats.articlesIngested++;
          run.stats.totalWordsIngested += article.wordCount;
          run.articles.push({ url: link, status: 'ingested', wordCount: article.wordCount });
          
          // Track by region
          for (const region of article.regions) {
            run.byRegion![region] = (run.byRegion![region] || 0) + 1;
          }
        } else {
          run.stats.articlesDuplicate++;
          run.articles.push({ url: link, status: 'duplicate', skipReason: storeResult.reason });
        }
        
        processed++;
        await sleep(config.delayMs);
        
      } catch (error: any) {
        run.errors.push(`${link}: ${error.message}`);
        run.articles.push({ url: link, status: 'failed', error: error.message });
      }
    }
    
  } catch (error: any) {
    run.errors.push(`List fetch failed: ${error.message}`);
    overallSuccess = false;
  }
  
  // CIRCUIT BREAKER: Record success or failure
  if (overallSuccess && run.stats.articlesIngested > 0) {
    await recordSourceSuccess(sourceDomain);
  } else if (run.stats.articlesFoundTotal === 0 || run.errors.length > 0) {
    // No links found or errors = potential source issue
    await recordSourceFailure(sourceDomain, run.errors.join('; ') || 'No articles found');
  }
  
  // Calculate coverage ratio based on PLANNED, not total
  // This avoids false-alarming when index page has 50 items but we only intended to process 5
  run.stats.coverageRatio = run.stats.articlesPlanned > 0 
    ? run.stats.articlesIngested / run.stats.articlesPlanned 
    : 0;
  
  // GUARDRAIL: Fail-closed if coverage is bad for analysis sources
  // Note: This now correctly checks against what we PLANNED to ingest
  if (run.stats.articlesPlanned > 0 && run.stats.coverageRatio < COVERAGE_THRESHOLD) {
    await alertIngestionFailure(run.category, 'low_coverage', {
      source: config.name,
      foundTotal: run.stats.articlesFoundTotal,
      planned: run.stats.articlesPlanned,
      ingested: run.stats.articlesIngested,
      coverageRatio: run.stats.coverageRatio,
      threshold: COVERAGE_THRESHOLD
    });
    logger.warn(`[Ingest] LOW COVERAGE: ${config.name} only ${Math.round(run.stats.coverageRatio * 100)}% of planned (threshold: ${COVERAGE_THRESHOLD * 100}%)`);
  }
  
  run.completedAt = Date.now();
  await logIngestionRun(run);
  
  logger.info(`[Ingest] Completed ${config.name}: ${run.stats.articlesIngested}/${run.stats.articlesPlanned} planned (${run.stats.articlesFoundTotal} total on index), ${Math.round(run.stats.coverageRatio * 100)}% coverage, ${run.stats.totalWordsIngested} words`);
  return run;
}