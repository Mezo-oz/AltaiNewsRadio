"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.storeArticle = storeArticle;
const context_1 = require("../context");
const dedup_1 = require("./dedup");
const contentCleanliness_1 = require("../extraction/contentCleanliness");
const sourceHealth_1 = require("../circuitBreaker/sourceHealth");
async function incrementTelegramIngestionStats(article) {
    var _a, _b;
    // Only count Telegram
    if (article.sourceType !== 'telegram')
        return;
    const db = (0, context_1.getDb)();
    const regionCount = (_b = (_a = article.regions) === null || _a === void 0 ? void 0 : _a.length) !== null && _b !== void 0 ? _b : 0;
    await db.ref('system/ingestion/stats/telegram').transaction(stats => ({
        articlesIngested: ((stats === null || stats === void 0 ? void 0 : stats.articlesIngested) || 0) + 1,
        // Count “channels seen” approximately by sourceDomain
        channelsSeen: Math.max((stats === null || stats === void 0 ? void 0 : stats.channelsSeen) || 0, 1),
        lastUpdated: Date.now()
    }));
}
/**
 * Store article with full deduplication, cleanliness validation, and quarantine
 * NOW USES: Unicode-aware content validation + Telegram source bypass
 */
async function storeArticle(article) {
    var _a;
    const db = (0, context_1.getDb)();
    // ============================================================
    // GUARDRAIL 1: Unicode-aware content validation with Telegram bypass
    // ============================================================
    // Run cleanliness check
    const cleanliness = (0, contentCleanliness_1.checkContentCleanliness)(article.fullText, article.source);
    // Determine if we should quarantine
    // Telegram sources with bypassQuarantine flag skip quarantine
    const bypassQuarantine = ((_a = article._sourceMetadata) === null || _a === void 0 ? void 0 : _a.bypassQuarantine) === true;
    // Quarantine if content is not clean AND bypass is not enabled
    const shouldQuarantine = !cleanliness.clean && !bypassQuarantine;
    const quarantineReason = shouldQuarantine
        ? `Content validation failed: ${cleanliness.issues.join(', ')}`
        : undefined;
    // QUARANTINE DECISION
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
        // Not bad enough to quarantine, but flag as partial
        context_1.logger.warn(`[Store] Content cleanliness issues for ${article.url}: ${cleanliness.issues.join(', ')}`);
        article.extractionStatus = 'partial';
    }
    // GUARDRAIL 2: Multi-level duplicate check
    const dupCheck = await (0, dedup_1.checkDuplicate)(article);
    if (dupCheck.isDuplicate) {
        context_1.logger.debug(`[Store] Duplicate skipped (${dupCheck.reason}): ${article.url}`);
        return { stored: false, reason: `duplicate_${dupCheck.reason}` };
    }
    // Store article (including quarantined ones for audit trail)
    await db.ref(`articles/${article.id}`).set(Object.assign(Object.assign({}, article), { 
        // Compress rawHtml for storage
        rawHtml: article.rawHtml.length > 100000 ? article.rawHtml.substring(0, 100000) + '...[truncated for storage]' : article.rawHtml, 
        // Add cleanliness metadata (enhanced with script detection)
        _cleanliness: {
            ratio: cleanliness.ratio,
            script: cleanliness.script,
            issues: cleanliness.issues,
            quarantineReasons: shouldQuarantine ? [quarantineReason] : undefined
        } }));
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
    context_1.logger.info(`[Store] ${statusEmoji} Saved: ${article.source} - "${article.title.substring(0, 50)}..." (${article.wordCount} words, ${article.extractionStatus})`);
    await incrementTelegramIngestionStats(article);
    return { stored: true, quarantined: article.extractionStatus === 'quarantined' };
}
//# sourceMappingURL=storeArticle.js.map