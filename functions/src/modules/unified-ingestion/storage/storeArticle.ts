import { logger, getDb } from "../context";

import type { Article } from "../core/types";
import { checkDuplicate } from "./dedup";
import { checkContentCleanliness } from "../extraction/contentCleanliness";
import { recordQuarantine } from "../circuitBreaker/sourceHealth";

async function incrementTelegramIngestionStats(
  article: Article
): Promise<void> {
  // Only count Telegram
  if (article.sourceType !== 'telegram') return;

  const db = getDb();
  const regionCount = article.regions?.length ?? 0;

  await db.ref('system/ingestion/stats/telegram').transaction(stats => ({
    articlesIngested: (stats?.articlesIngested || 0) + 1,
    // Count “channels seen” approximately by sourceDomain
    channelsSeen: Math.max(stats?.channelsSeen || 0, 1),
    lastUpdated: Date.now()
  }));
}

/**
 * Store article with full deduplication, cleanliness validation, and quarantine
 * NOW USES: Unicode-aware content validation + Telegram source bypass
 */
export async function storeArticle(article: Article): Promise<{ stored: boolean; reason?: string; quarantined?: boolean }> {
  const db = getDb();
  
  // ============================================================
  // GUARDRAIL 1: Unicode-aware content validation with Telegram bypass
  // ============================================================
  
  // Run cleanliness check
  const cleanliness = checkContentCleanliness(article.fullText, article.source);
  
  // Determine if we should quarantine
  // Telegram sources with bypassQuarantine flag skip quarantine
  const bypassQuarantine = article._sourceMetadata?.bypassQuarantine === true;
  
  // Quarantine if content is not clean AND bypass is not enabled
  const shouldQuarantine = !cleanliness.clean && !bypassQuarantine;
  const quarantineReason = shouldQuarantine 
    ? `Content validation failed: ${cleanliness.issues.join(', ')}`
    : undefined;
  
  // QUARANTINE DECISION
  if (shouldQuarantine && quarantineReason) {
    article.extractionStatus = 'quarantined';
    article.quarantineReason = quarantineReason;
    await recordQuarantine(article.sourceDomain, quarantineReason);
    logger.warn(`[Store] QUARANTINED ${article.url}: ${quarantineReason}`, {
      script: cleanliness.script,
      letterRatio: cleanliness.ratio,
      issues: cleanliness.issues,
      bypassQuarantine,
      sourceConfig: article._sourceMetadata ? {
        tier: article._sourceMetadata.tier,
        bias: article._sourceMetadata.bias
      } : null
    });
  } else if (!cleanliness.clean && article.extractionStatus === 'ok') {
    // Not bad enough to quarantine, but flag as partial
    logger.warn(`[Store] Content cleanliness issues for ${article.url}: ${cleanliness.issues.join(', ')}`);
    article.extractionStatus = 'partial';
  }
  
  // GUARDRAIL 2: Multi-level duplicate check
  const dupCheck = await checkDuplicate(article);
  if (dupCheck.isDuplicate) {
    logger.debug(`[Store] Duplicate skipped (${dupCheck.reason}): ${article.url}`);
    return { stored: false, reason: `duplicate_${dupCheck.reason}` };
  }
  
  // Store article (including quarantined ones for audit trail)
  await db.ref(`articles/${article.id}`).set({
    ...article,
    // Compress rawHtml for storage
    rawHtml: article.rawHtml.length > 100000 ? article.rawHtml.substring(0, 100000) + '...[truncated for storage]' : article.rawHtml,
    // Add cleanliness metadata (enhanced with script detection)
    _cleanliness: {
      ratio: cleanliness.ratio,
      script: cleanliness.script,
      issues: cleanliness.issues,
      quarantineReasons: shouldQuarantine ? [quarantineReason] : undefined
    }
  });
  
  // Store all dedup keys
  const dedupData = {
    articleId: article.id,
    url: article.url,
    storedAt: Date.now()
  };
  
  // URL key
  const urlKey = article.canonicalUrl.replace(/[.#$\/\[\]]/g, '_');
  await db.ref(`dedup/urls/${urlKey}`).set(dedupData);
  
  // Content hash
  await db.ref(`content_hashes/${article.audit.contentHash}`).set(dedupData);
  
  // Fingerprint
  if (article.audit.fingerprint) {
    await db.ref(`dedup/fingerprints/${article.audit.fingerprint}`).set(dedupData);
  }
  
  // Index by region for fast queries (include quarantined for tracking, but they'll be filtered in assessment)
  for (const region of article.regions) {
    await db.ref(`articles_by_region/${region}/${article.id}`).set({
      title: article.title,
      source: article.source,
      sourceType: article.sourceType,
      reliability: article.reliability,
      reliabilityTier: article.reliabilityTier,
      wordCount: article.wordCount,
      extractionStatus: article.extractionStatus,
      publishedAt: article.publishedAt,
      fetchedAt: article.fetchedAt
    });
  }
  
  const statusEmoji = article.extractionStatus === 'quarantined' ? '⚠️' : '✓';
  logger.info(`[Store] ${statusEmoji} Saved: ${article.source} - "${article.title.substring(0, 50)}..." (${article.wordCount} words, ${article.extractionStatus})`);
  await incrementTelegramIngestionStats(article);

  return { stored: true, quarantined: article.extractionStatus === 'quarantined' };
}