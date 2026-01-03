"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.storeArticle = storeArticle;
const context_1 = require("../context");
const dedup_1 = require("./dedup");
const contentCleanliness_1 = require("../extraction/contentCleanliness");
const sourceHealth_1 = require("../circuitBreaker/sourceHealth");
const canonical_write_1 = require("../../canonical-write");
const types_1 = require("../../precursor/types");
async function incrementTelegramIngestionStats(article) {
    // Only count Telegram
    if (article.sourceType !== 'telegram')
        return;
    const db = (0, context_1.getDb)();
    await db.ref('system/ingestion/stats/telegram').transaction(stats => ({
        articlesIngested: ((stats === null || stats === void 0 ? void 0 : stats.articlesIngested) || 0) + 1,
        channelsSeen: Math.max((stats === null || stats === void 0 ? void 0 : stats.channelsSeen) || 0, 1),
        lastUpdated: Date.now()
    }));
}
/**
 * Convert Article to OSINT packet format for canonical storage
 */
function articleToPacket(article, region) {
    var _a;
    // DATA HYGIENE: Normalize source at write time
    const normalizedSource = (0, types_1.resolvePacketSource)({
        source: article.source,
        publisher: article.publisher,
        channelId: article.channelId,
        channel: article.channel,
        sourceId: article.sourceId,
    });
    return {
        // Identity
        id: article.id,
        // Content
        title: article.title,
        summary: ((_a = article.fullText) === null || _a === void 0 ? void 0 : _a.substring(0, 500)) || '',
        fullText: article.fullText,
        // Source info (normalized at write time)
        source: normalizedSource,
        sourceRaw: article.source, // Keep original for audit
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
        quarantineReason: article.quarantineReason,
        // Media (if present)
        media: article.media,
        // Audit trail
        audit: article.audit,
        _sourceMetadata: article._sourceMetadata,
        _curatedMetadata: article._curatedMetadata,
        _cleanliness: undefined // Will be set below if needed
    };
}
/**
 * Store article with full deduplication, cleanliness validation, and quarantine
 * NOW WRITES TO: osint_packets/{country}/{id} (canonical path)
 */
async function storeArticle(article) {
    var _a, _b;
    const db = (0, context_1.getDb)();
    // ============================================================
    // GUARDRAIL 1: Unicode-aware content validation with Telegram bypass
    // ============================================================
    const cleanliness = (0, contentCleanliness_1.checkContentCleanliness)(article.fullText, article.source);
    const bypassQuarantine = ((_a = article._sourceMetadata) === null || _a === void 0 ? void 0 : _a.bypassQuarantine) === true;
    const shouldQuarantine = !cleanliness.clean && !bypassQuarantine;
    const quarantineReason = shouldQuarantine
        ? `Content validation failed: ${cleanliness.issues.join(', ')}`
        : undefined;
    if (shouldQuarantine && quarantineReason) {
        article.extractionStatus = 'quarantined';
        article.quarantineReason = quarantineReason;
        await (0, sourceHealth_1.recordQuarantine)(article.sourceDomain, quarantineReason);
        context_1.logger.warn(`[Store] QUARANTINED ${article.url}: ${quarantineReason}`, {
            script: cleanliness.script,
            letterRatio: cleanliness.ratio,
            issues: cleanliness.issues,
            bypassQuarantine,
            sourceConfig: article._sourceMetadata ? {
                tier: article._sourceMetadata.tier,
                bias: article._sourceMetadata.bias
            } : null
        });
    }
    else if (!cleanliness.clean && article.extractionStatus === 'ok') {
        context_1.logger.warn(`[Store] Content cleanliness issues for ${article.url}: ${cleanliness.issues.join(', ')}`);
        article.extractionStatus = 'partial';
    }
    // ============================================================
    // GUARDRAIL 2: Multi-level duplicate check
    // ============================================================
    const dupCheck = await (0, dedup_1.checkDuplicate)(article);
    if (dupCheck.isDuplicate) {
        context_1.logger.debug(`[Store] Duplicate skipped (${dupCheck.reason}): ${article.url}`);
        return { stored: false, reason: `duplicate_${dupCheck.reason}` };
    }
    // ============================================================
    // CANONICAL WRITE: osint_packets/{country}/{id}
    // One packet per region (replaces articles/ and articles_by_region/)
    // ============================================================
    let writeSuccess = false;
    const regions = ((_b = article.regions) === null || _b === void 0 ? void 0 : _b.length) > 0 ? article.regions : ['global'];
    for (const region of regions) {
        const packetId = regions.length > 1
            ? `${article.id}-${region}` // Multi-region: add suffix
            : article.id; // Single region: use article id
        const packet = articleToPacket(article, region);
        // Add cleanliness metadata
        packet._cleanliness = {
            ratio: cleanliness.ratio,
            script: cleanliness.script,
            issues: cleanliness.issues,
            quarantineReasons: shouldQuarantine ? [quarantineReason] : undefined
        };
        const result = await (0, canonical_write_1.writeCanonicalPacket)(region, packetId, packet);
        if (result.success) {
            writeSuccess = true;
            context_1.logger.debug(`[Store] ✓ Canonical write: ${result.path}`);
        }
        else {
            context_1.logger.error(`[Store] ✗ Canonical write failed for ${region}: ${result.error}`);
        }
    }
    if (!writeSuccess) {
        context_1.logger.error(`[Store] All canonical writes failed for ${article.id}`);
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
    context_1.logger.info(`[Store] ${statusEmoji} Saved to osint_packets: ${article.source} - "${article.title.substring(0, 50)}..." (${article.wordCount} words, regions: ${regions.join(',')})`);
    await incrementTelegramIngestionStats(article);
    return { stored: true, quarantined: article.extractionStatus === 'quarantined' };
}
//# sourceMappingURL=storeArticle.js.map