import { logger, getDb } from "../context";
import * as crypto from "crypto";

import type { Article } from "../core/types";
import { TELEGRAM_CHANNELS } from "../sources/telegramRegistry";
import { getTelegramSourceConfig } from "../sources/telegramRegistry";

import { detectRegions } from "../core/constants";
import { storeArticle } from "../storage/storeArticle";
import { checkContentCleanliness } from "../extraction/contentCleanliness";
import { expireStaleRequests, recordMtprotoUsage } from "./requestMtprotoIngestion";

// ============================================================
// V1 PROBABILITY ENGINE INTEGRATION
// ============================================================
import { updateMarketProbability } from "../../probabilityEngine/updateMarketProbability";
import { ENABLE_PROBABILITY_SNAPSHOT_V1 } from "../../../snapshottingV1/flag";
import { buildRunContextV1 } from "../../../snapshottingV1/runContext";
import { snapshotWriterV1 } from "../../../snapshottingV1";

// ============================================================
// V1 SAFETY BOUNDS
// ============================================================
const MAX_MARKETS_PER_REGION = 25;
const MAX_EVIDENCE_PER_RUN = 200;

// System version for audit trail (defensive fallback)
const SYSTEM_VERSION =
  process.env.AIE_VERSION ??
  process.env.GIT_SHA ??
  "dev";

/**
 * Get active market IDs for a region (bounded)
 */
async function getMarketsForRegion(region: string): Promise<string[]> {
  const db = getDb();
  const snap = await db.ref(`polymarketMarkets/${region}`).once("value");
  const data = snap.val();
  
  if (!data) return [];
  
  return Object.keys(data)
    .filter(id => id !== "meta")                    // Skip metadata keys
    .filter(id => data[id]?.active !== false)       // Skip inactive markets
    .slice(0, MAX_MARKETS_PER_REGION);              // Bound to prevent fan-out explosion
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
export async function ingestMtprotoSnapshots(): Promise<{ 
  ingested: number; 
  errors: number; 
  expired: number; 
  curated: number;
  marketsUpdated: number;
}> {
  const db = getDb();
  const snap = await db.ref('mtproto_snapshots/telegram').once('value');
  const data = snap.val() || {};
  
  let ingested = 0;
  let errors = 0;
  const curated = 0; // V1: curated parsing disabled
  let marketsUpdated = 0;

  // ============================================================
  // V1: Track ingested articles by region for probability engine
  // ============================================================
  const ingestedByRegion: Map<string, string[]> = new Map();
  
  // First, expire any stale requests
  const expired = await expireStaleRequests();

  // ============================================================
  // V1: Create RunContext for this ingestion run
  // ============================================================
  const runContext = buildRunContextV1({
    runType: "INGESTION",           // FIX #2: Was ASSESSMENT_EVAL, but this is ingestion-triggered
    region: "mtproto_batch",        // FIX #3: Describes scope, not geography
    systemVersion: SYSTEM_VERSION,
    gates: {
      passed: true,  // Gates evaluated separately by bridge
      killSwitch: { passed: true },
      temporalCoverage: { passed: true },
      canonicalCompleteness: { passed: true },
      ingestionHealth: { passed: true },
      duplicateEcho: { passed: true },
      gateEngineVersion: "1.0.0"
    }
  });

  // Persist RunContext if snapshotting enabled
  if (ENABLE_PROBABILITY_SNAPSHOT_V1) {
    await snapshotWriterV1.writeRunContext(runContext);
    logger.info(`[MTProto] Created RunContext: ${runContext.runContextId}`);
  }

  for (const [channel, requests] of Object.entries<any>(data)) {
    for (const [reqId, snapshot] of Object.entries<any>(requests)) {
      // Skip already ingested or failed
      if (snapshot.ingestedAt || snapshot.status !== 'ok') continue;

      const channelConfig = TELEGRAM_CHANNELS[channel];
      const sourceConfig = getTelegramSourceConfig(channel);
      
      for (const msg of snapshot.messages || []) {
        // Skip very short messages (unless they have media)
        if (!msg.text || msg.text.trim().length < 20) {
          if (!msg.hasMedia) continue;
        }

        try {
          const messageText = msg.text || '';
          
          // V1: Curated parsing disabled - use raw text
          const processedText = messageText;
          const curatedHeadline = '';
          
          const contentHash = crypto.createHash('sha256').update(processedText).digest('hex').slice(0, 16);
          
          // Effective values
          const effectiveReliability = channelConfig?.reliability || 0.8;
          
          const effectiveTierNum =
            sourceConfig?.tier === 'tier1' ? 1 :
            sourceConfig?.tier === 'tier2' ? 2 :
            sourceConfig?.tier === 'tier3' ? 3 :
            (snapshot.tier || 2);
          
          let effectiveRegions = detectRegions(processedText);
          
          if (effectiveRegions.length === 0) {
            effectiveRegions = [channelConfig?.region || 'global'];
          }
          
          const effectiveTitle = curatedHeadline || processedText.slice(0, 120);
          
          const articleId = `mtproto-${channel}-${msg.id}`;
          
          const article: Article = {
            id: articleId,
            url: `https://t.me/${channel}/${msg.id}`,
            canonicalUrl: `https://t.me/${channel}/${msg.id}`,

            source: `Telegram: ${channelConfig?.name || channel}`,
            sourceDomain: `t.me/${channel}`,
            sourceType: 'telegram',

            reliability: effectiveReliability,
            reliabilityTier: effectiveTierNum === 1 ? 'tier1' : effectiveTierNum === 2 ? 'tier2' : 'tier3',
            assessmentRole: effectiveTierNum === 1 ? 'primary_reporting' : 'confirmation_only',

            title: effectiveTitle,
            fullText: processedText,
            rawHtml: '',  // MTProto doesn't have HTML
            wordCount: processedText.split(/\s+/).filter((w: string) => w.length > 0).length,

            media: msg.hasMedia ? { type: 'photo' } : undefined,
            
            _sourceMetadata: sourceConfig ? {
              tier:
                sourceConfig.tier === 'tier1' ? 1 :
                sourceConfig.tier === 'tier2' ? 2 :
                sourceConfig.tier === 'tier3' ? 3 :
                2,
              bias: sourceConfig.bias,
              weight: sourceConfig.weight,
            } : channelConfig ? {
              tier: effectiveTierNum as 1 | 2 | 3,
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
              selectorsUsed: [],  // MTProto doesn't use selectors
              contentHash,
              fetchDurationMs: 0,
              fingerprint: crypto.createHash('sha256').update(effectiveTitle + processedText.slice(0, 400)).digest('hex').slice(0, 16)
            }
          };

          // Log cleanliness issues (no quarantine for MTProto, just visibility)
          const cleanliness = checkContentCleanliness(article.fullText, article.source);
          if (!cleanliness.clean) {
            logger.warn(`[MTProto] Cleanliness issues for ${channel}/${msg.id}:`, {
              ratio: cleanliness.ratio,
              script: cleanliness.script,
              issues: cleanliness.issues
            });
          }

          const storeResult = await storeArticle(article);
          
          if (storeResult.stored) {
            ingested++;
            
            // ============================================================
            // V1: Track article by region for probability engine
            // ============================================================
            for (const region of effectiveRegions) {
              if (!ingestedByRegion.has(region)) {
                ingestedByRegion.set(region, []);
              }
              ingestedByRegion.get(region)!.push(articleId);
            }
          }
          
        } catch (error: any) {
          logger.error(`[MTProto] Error ingesting ${channel}/${msg.id}: ${error.message}`);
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
  if (ENABLE_PROBABILITY_SNAPSHOT_V1 && ingested > 0) {
    logger.info(`[MTProto] Applying evidence to markets (V1 mode: probability unchanged)...`);
    
    for (const [region, packetIds] of ingestedByRegion.entries()) {
      // Skip non-geographic regions
      if (region === 'global') continue;
      
      try {
        // FIX #1: Bounded market fetch (active only, max 25)
        const marketIds = await getMarketsForRegion(region);
        
        if (marketIds.length === 0) {
          continue;
        }
        
        // FIX #1: Bound evidence to prevent oversized snapshots
        const boundedPacketIds = packetIds.slice(-MAX_EVIDENCE_PER_RUN);
        
        // Log once per region (not per market) - HARDENING
        logger.info(
          `[MTProto] Applying ${boundedPacketIds.length} evidence packets to ${marketIds.length} markets in ${region} (capped)`
        );
        
        for (const marketId of marketIds) {
          try {
            await updateMarketProbability({
              region,
              marketId,
              evidencePacketIds: boundedPacketIds,
              runContextId: runContext.runContextId,
              systemVersion: SYSTEM_VERSION
            });
            marketsUpdated++;
          } catch (error: any) {
            logger.error(`[MTProto] Failed to update market ${region}/${marketId}: ${error.message}`);
          }
        }
        
      } catch (error: any) {
        logger.error(`[MTProto] Failed to get markets for region ${region}: ${error.message}`);
      }
    }
  }

  logger.info(`[MTProto] Ingestion complete: ${ingested} articles, ${errors} errors, ${expired} expired requests, ${marketsUpdated} markets updated`);
  
  // Record usage for proof-of-non-use auditing
  await recordMtprotoUsage(ingested, curated);
  
  return { ingested, errors, expired, curated, marketsUpdated };
}