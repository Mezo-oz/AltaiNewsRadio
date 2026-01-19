/**
 * Store Article - PATCHED for Canonical OSINT Path
 * 
 * CHANGES:
 * - Writes to osint_packets/{country}/{id} via writeCanonicalPacket()
 * - REMOVED: articles/{id} write
 * - REMOVED: articles_by_region/{region}/{id} write
 * - KEPT: All dedup logic, quarantine logic, cleanliness checks
 * 
 * @version 2.1.0 - Added source normalization at write time
 */

import { logger, getDb } from "../context";

import type { Article } from "../core/types";
import { checkDuplicate } from "./dedup";
import { checkContentCleanliness } from "../extraction/contentCleanliness";
import { recordQuarantine } from "../circuitBreaker/sourceHealth";
import { writeCanonicalPacket } from "../../canonical-write";
import { resolvePacketSource } from "../../precursor/types";

async function incrementTelegramIngestionStats(
  article: Article
): Promise<void> {
  // Only count Telegram
  if (article.sourceType !== 'telegram') return;

  const db = getDb();

  await db.ref('system/ingestion/stats/telegram').transaction(stats => ({
    articlesIngested: (stats?.articlesIngested || 0) + 1,
    channelsSeen: Math.max(stats?.channelsSeen || 0, 1),
    lastUpdated: Date.now()
  }));
}

/**
 * Convert Article to OSINT packet format for canonical storage
 */
function articleToPacket(article: Article, region: string): Record<string, any> {
  // DATA HYGIENE: Normalize source at write time
  const normalizedSource = resolvePacketSource({
    source: article.source,
    publisher: (article as any).publisher,
    channelId: (article as any).channelId,
    channel: (article as any).channel,
    sourceId: (article as any).sourceId,
  });
  
  return {
    // Identity
    id: article.id,
    
    // Content
    title: article.title,
    summary: article.fullText?.substring(0, 500) || '',
    fullText: article.fullText,
    
    // Source info (normalized at write time)
    source: normalizedSource,
    sourceRaw: article.source,  // Keep original for audit
    sourceType: article.sourceType,
    sourceDomain: article.sourceDomain,
    url: article.url,
    canonicalUrl: article.canonicalUrl,
    
    // Classification
    region,
    reliabilityTier: article.reliabilityTier,
    reliability: article.reliability,
    assessmentRole: article.assessmentRole,
    
    // Timestamps (ts is canonical for time queries)
    ts: article.publishedAt || article.fetchedAt,
    publishedAt: article.publishedAt,
    fetchedAt: article.fetchedAt,
    
    // Metadata
    wordCount: article.wordCount,
    language: article.language,
    extractionStatus: article.extractionStatus,
    // Only include quarantineReason if defined (Firebase RTDB rejects undefined)
    ...(article.quarantineReason && { quarantineReason: article.quarantineReason }),

    // Media (if present)
    ...(article.media && { media: article.media }),

    // Audit trail
    ...(article.audit && { audit: article.audit }),
    ...(article._sourceMetadata && { _sourceMetadata: article._sourceMetadata }),
    ...(article._curatedMetadata && { _curatedMetadata: article._curatedMetadata }),
    // _cleanliness will be set below if needed (omit undefined)
  };
}

/**
 * Store article with full deduplication, cleanliness validation, and quarantine
 * NOW WRITES TO: osint_packets/{country}/{id} (canonical path)
 */
export async function storeArticle(article: Article): Promise<{ stored: boolean; reason?: string; quarantined?: boolean }> {
  const db = getDb();
  
  // ============================================================
  // GUARDRAIL 1: Unicode-aware content validation with Telegram bypass
  // ============================================================
  
  const cleanliness = checkContentCleanliness(article.fullText, article.source);
  
  const bypassQuarantine = article._sourceMetadata?.bypassQuarantine === true;
  const shouldQuarantine = !cleanliness.clean && !bypassQuarantine;
  const quarantineReason = shouldQuarantine 
    ? `Content validation failed: ${cleanliness.issues.join(', ')}`
    : undefined;
  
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
    logger.warn(`[Store] Content cleanliness issues for ${article.url}: ${cleanliness.issues.join(', ')}`);
    article.extractionStatus = 'partial';
  }
  
  // ============================================================
  // GUARDRAIL 2: Multi-level duplicate check
  // ============================================================
  
  const dupCheck = await checkDuplicate(article);
  if (dupCheck.isDuplicate) {
    logger.debug(`[Store] Duplicate skipped (${dupCheck.reason}): ${article.url}`);
    return { stored: false, reason: `duplicate_${dupCheck.reason}` };
  }
  
  // ============================================================
  // CANONICAL WRITE: osint_packets/{country}/{id}
  // One packet per region (replaces articles/ and articles_by_region/)
  // ============================================================
  
  let writeSuccess = false;
  const regions = article.regions?.length > 0 ? article.regions : ['global'];
  
  for (const region of regions) {
    const packetId = regions.length > 1 
      ? `${article.id}-${region}`  // Multi-region: add suffix
      : article.id;                 // Single region: use article id
    
    const packet = articleToPacket(article, region);
    
    // Add cleanliness metadata (omit quarantineReasons if not quarantined - RTDB rejects undefined)
    packet._cleanliness = {
      ratio: cleanliness.ratio,
      script: cleanliness.script,
      issues: cleanliness.issues,
      ...(shouldQuarantine && quarantineReason && { quarantineReasons: [quarantineReason] })
    };
    
    const result = await writeCanonicalPacket(region, packetId, packet);
    
    if (result.success) {
      writeSuccess = true;
      logger.debug(`[Store] ✓ Canonical write: ${result.path}`);
    } else {
      logger.error(`[Store] ✗ Canonical write failed for ${region}: ${result.error}`);
    }
  }
  
  if (!writeSuccess) {
    logger.error(`[Store] All canonical writes failed for ${article.id}`);
    return { stored: false, reason: 'write_failed' };
  }
  
  // ============================================================
  // DEDUP MARKERS (keep for future duplicate detection)
  // ============================================================
  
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
  
  // ============================================================
  // LOGGING & STATS
  // ============================================================
  
  const statusEmoji = article.extractionStatus === 'quarantined' ? '⚠️' : '✓';
  logger.info(`[Store] ${statusEmoji} Saved to osint_packets: ${article.source} - "${article.title.substring(0, 50)}..." (${article.wordCount} words, regions: ${regions.join(',')})`);
  
  await incrementTelegramIngestionStats(article);

  return { stored: true, quarantined: article.extractionStatus === 'quarantined' };
}