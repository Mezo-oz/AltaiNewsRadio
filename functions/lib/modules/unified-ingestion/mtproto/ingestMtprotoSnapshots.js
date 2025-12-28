"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var _a, _b;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ingestMtprotoSnapshots = ingestMtprotoSnapshots;
const context_1 = require("../context");
const crypto = __importStar(require("crypto"));
const telegramRegistry_1 = require("../sources/telegramRegistry");
const telegramRegistry_2 = require("../sources/telegramRegistry");
const constants_1 = require("../core/constants");
const storeArticle_1 = require("../storage/storeArticle");
const contentCleanliness_1 = require("../extraction/contentCleanliness");
const requestMtprotoIngestion_1 = require("./requestMtprotoIngestion");
// ============================================================
// V1 PROBABILITY ENGINE INTEGRATION
// ============================================================
const updateMarketProbability_1 = require("../../probabilityEngine/updateMarketProbability");
const flag_1 = require("../../../snapshottingV1/flag");
const runContext_1 = require("../../../snapshottingV1/runContext");
const snapshottingV1_1 = require("../../../snapshottingV1");
// ============================================================
// V1 SAFETY BOUNDS
// ============================================================
const MAX_MARKETS_PER_REGION = 25;
const MAX_EVIDENCE_PER_RUN = 200;
// System version for audit trail (defensive fallback)
const SYSTEM_VERSION = (_b = (_a = process.env.AIE_VERSION) !== null && _a !== void 0 ? _a : process.env.GIT_SHA) !== null && _b !== void 0 ? _b : "dev";
/**
 * Get active market IDs for a region (bounded)
 */
async function getMarketsForRegion(region) {
    const db = (0, context_1.getDb)();
    const snap = await db.ref(`polymarketMarkets/${region}`).once("value");
    const data = snap.val();
    if (!data)
        return [];
    return Object.keys(data)
        .filter(id => id !== "meta") // Skip metadata keys
        .filter(id => { var _a; return ((_a = data[id]) === null || _a === void 0 ? void 0 : _a.active) !== false; }) // Skip inactive markets
        .slice(0, MAX_MARKETS_PER_REGION); // Bound to prevent fan-out explosion
}
/**
 * Ingest MTProto snapshots into /articles
 *
 * Converts snapshots written by Pi into Article objects
 * using the same storeArticle() pipeline.
 *
 * MTProto is the CANONICAL ingestion path. Content is labeled with:
 * - source: "Telegram: {channel}"
 * - audit.extractionMethod: "mtproto"
 *
 * V1 PROBABILITY ENGINE:
 * After ingestion, calls updateMarketProbability for each affected market.
 * This creates PRE/POST snapshots for audit trail.
 * V1 invariant: probability does not change (learning OFF).
 */
async function ingestMtprotoSnapshots() {
    const db = (0, context_1.getDb)();
    const snap = await db.ref('mtproto_snapshots/telegram').once('value');
    const data = snap.val() || {};
    let ingested = 0;
    let errors = 0;
    const curated = 0; // V1: curated parsing disabled
    let marketsUpdated = 0;
    // ============================================================
    // V1: Track ingested articles by region for probability engine
    // ============================================================
    const ingestedByRegion = new Map();
    // First, expire any stale requests
    const expired = await (0, requestMtprotoIngestion_1.expireStaleRequests)();
    // ============================================================
    // V1: Create RunContext for this ingestion run
    // ============================================================
    const runContext = (0, runContext_1.buildRunContextV1)({
        runType: "INGESTION", // FIX #2: Was ASSESSMENT_EVAL, but this is ingestion-triggered
        region: "mtproto_batch", // FIX #3: Describes scope, not geography
        systemVersion: SYSTEM_VERSION,
        gates: {
            passed: true, // Gates evaluated separately by bridge
            killSwitch: { passed: true },
            temporalCoverage: { passed: true },
            canonicalCompleteness: { passed: true },
            ingestionHealth: { passed: true },
            duplicateEcho: { passed: true },
            gateEngineVersion: "1.0.0"
        }
    });
    // Persist RunContext if snapshotting enabled
    if (flag_1.ENABLE_PROBABILITY_SNAPSHOT_V1) {
        await snapshottingV1_1.snapshotWriterV1.writeRunContext(runContext);
        context_1.logger.info(`[MTProto] Created RunContext: ${runContext.runContextId}`);
    }
    for (const [channel, requests] of Object.entries(data)) {
        for (const [reqId, snapshot] of Object.entries(requests)) {
            // Skip already ingested or failed
            if (snapshot.ingestedAt || snapshot.status !== 'ok')
                continue;
            const channelConfig = telegramRegistry_1.TELEGRAM_CHANNELS[channel];
            const sourceConfig = (0, telegramRegistry_2.getTelegramSourceConfig)(channel);
            for (const msg of snapshot.messages || []) {
                // Skip very short messages (unless they have media)
                if (!msg.text || msg.text.trim().length < 20) {
                    if (!msg.hasMedia)
                        continue;
                }
                try {
                    const messageText = msg.text || '';
                    // V1: Curated parsing disabled - use raw text
                    const processedText = messageText;
                    const curatedHeadline = '';
                    const contentHash = crypto.createHash('sha256').update(processedText).digest('hex').slice(0, 16);
                    // Effective values
                    const effectiveReliability = (channelConfig === null || channelConfig === void 0 ? void 0 : channelConfig.reliability) || 0.8;
                    const effectiveTierNum = (sourceConfig === null || sourceConfig === void 0 ? void 0 : sourceConfig.tier) === 'tier1' ? 1 :
                        (sourceConfig === null || sourceConfig === void 0 ? void 0 : sourceConfig.tier) === 'tier2' ? 2 :
                            (sourceConfig === null || sourceConfig === void 0 ? void 0 : sourceConfig.tier) === 'tier3' ? 3 :
                                (snapshot.tier || 2);
                    let effectiveRegions = (0, constants_1.detectRegions)(processedText);
                    if (effectiveRegions.length === 0) {
                        effectiveRegions = [(channelConfig === null || channelConfig === void 0 ? void 0 : channelConfig.region) || 'global'];
                    }
                    const effectiveTitle = curatedHeadline || processedText.slice(0, 120);
                    const articleId = `mtproto-${channel}-${msg.id}`;
                    const article = {
                        id: articleId,
                        url: `https://t.me/${channel}/${msg.id}`,
                        canonicalUrl: `https://t.me/${channel}/${msg.id}`,
                        source: `Telegram: ${(channelConfig === null || channelConfig === void 0 ? void 0 : channelConfig.name) || channel}`,
                        sourceDomain: `t.me/${channel}`,
                        sourceType: 'telegram',
                        reliability: effectiveReliability,
                        reliabilityTier: effectiveTierNum === 1 ? 'tier1' : effectiveTierNum === 2 ? 'tier2' : 'tier3',
                        assessmentRole: effectiveTierNum === 1 ? 'primary_reporting' : 'confirmation_only',
                        title: effectiveTitle,
                        fullText: processedText,
                        rawHtml: '', // MTProto doesn't have HTML
                        wordCount: processedText.split(/\s+/).filter((w) => w.length > 0).length,
                        media: msg.hasMedia ? { type: 'photo' } : undefined,
                        _sourceMetadata: sourceConfig ? {
                            tier: sourceConfig.tier === 'tier1' ? 1 :
                                sourceConfig.tier === 'tier2' ? 2 :
                                    sourceConfig.tier === 'tier3' ? 3 :
                                        2,
                            bias: sourceConfig.bias,
                            weight: sourceConfig.weight,
                        } : channelConfig ? {
                            tier: effectiveTierNum,
                            bias: channelConfig.bias || 'unknown',
                            weight: channelConfig.reliability || 0.8,
                            bypassQuarantine: false
                        } : undefined,
                        regions: effectiveRegions,
                        extractionStatus: 'ok',
                        language: 'ru',
                        publishedAt: msg.date,
                        fetchedAt: Date.now(),
                        audit: {
                            extractionMethod: 'mtproto',
                            selectorsUsed: [], // MTProto doesn't use selectors
                            contentHash,
                            fetchDurationMs: 0,
                            fingerprint: crypto.createHash('sha256').update(effectiveTitle + processedText.slice(0, 400)).digest('hex').slice(0, 16)
                        }
                    };
                    // Log cleanliness issues (no quarantine for MTProto, just visibility)
                    const cleanliness = (0, contentCleanliness_1.checkContentCleanliness)(article.fullText, article.source);
                    if (!cleanliness.clean) {
                        context_1.logger.warn(`[MTProto] Cleanliness issues for ${channel}/${msg.id}:`, {
                            ratio: cleanliness.ratio,
                            script: cleanliness.script,
                            issues: cleanliness.issues
                        });
                    }
                    const storeResult = await (0, storeArticle_1.storeArticle)(article);
                    if (storeResult.stored) {
                        ingested++;
                        // ============================================================
                        // V1: Track article by region for probability engine
                        // ============================================================
                        for (const region of effectiveRegions) {
                            if (!ingestedByRegion.has(region)) {
                                ingestedByRegion.set(region, []);
                            }
                            ingestedByRegion.get(region).push(articleId);
                        }
                    }
                }
                catch (error) {
                    context_1.logger.error(`[MTProto] Error ingesting ${channel}/${msg.id}: ${error.message}`);
                    errors++;
                }
            }
            // Mark snapshot as ingested
            await db.ref(`mtproto_snapshots/telegram/${channel}/${reqId}/ingestedAt`).set(Date.now());
            await db.ref(`mtproto_snapshots/telegram/${channel}/${reqId}/ingestedCount`).set(ingested);
        }
    }
    // ============================================================
    // V1 PROBABILITY ENGINE: Update markets with new evidence
    // ============================================================
    if (flag_1.ENABLE_PROBABILITY_SNAPSHOT_V1 && ingested > 0) {
        context_1.logger.info(`[MTProto] Applying evidence to markets (V1 mode: probability unchanged)...`);
        for (const [region, packetIds] of ingestedByRegion.entries()) {
            // Skip non-geographic regions
            if (region === 'global')
                continue;
            try {
                // FIX #1: Bounded market fetch (active only, max 25)
                const marketIds = await getMarketsForRegion(region);
                if (marketIds.length === 0) {
                    continue;
                }
                // FIX #1: Bound evidence to prevent oversized snapshots
                const boundedPacketIds = packetIds.slice(-MAX_EVIDENCE_PER_RUN);
                // Log once per region (not per market) - HARDENING
                context_1.logger.info(`[MTProto] Applying ${boundedPacketIds.length} evidence packets to ${marketIds.length} markets in ${region} (capped)`);
                for (const marketId of marketIds) {
                    try {
                        await (0, updateMarketProbability_1.updateMarketProbability)({
                            region,
                            marketId,
                            evidencePacketIds: boundedPacketIds,
                            runContextId: runContext.runContextId,
                            systemVersion: SYSTEM_VERSION
                        });
                        marketsUpdated++;
                    }
                    catch (error) {
                        context_1.logger.error(`[MTProto] Failed to update market ${region}/${marketId}: ${error.message}`);
                    }
                }
            }
            catch (error) {
                context_1.logger.error(`[MTProto] Failed to get markets for region ${region}: ${error.message}`);
            }
        }
    }
    context_1.logger.info(`[MTProto] Ingestion complete: ${ingested} articles, ${errors} errors, ${expired} expired requests, ${marketsUpdated} markets updated`);
    // Record usage for proof-of-non-use auditing
    await (0, requestMtprotoIngestion_1.recordMtprotoUsage)(ingested, curated);
    return { ingested, errors, expired, curated, marketsUpdated };
}
//# sourceMappingURL=ingestMtprotoSnapshots.js.map