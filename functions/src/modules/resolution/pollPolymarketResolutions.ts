/**
 * Polymarket Resolution Poller (V1.1)
 * 
 * Scheduled job that polls Polymarket API for newly resolved markets.
 * Runs every 30 minutes.
 * 
 * This replaces the resolution logic in the old resolutions.ts module.
 */

import { onSchedule } from "firebase-functions/v2/scheduler";
import { onRequest } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { getDb, getAxios, handleCors, requireAdminUser } from "../../utils";
import { REGIONS } from "../../types";
import { ingestResolution } from "./ingestResolution";
import type { ResolutionOutcome } from "./types";

// ============================================================
// POLYMARKET API
// ============================================================

interface PolymarketApiMarket {
  id: string;
  conditionId: string;
  slug: string; 
  closed: boolean;
  resolved: boolean;
  resolution?: string;
  outcome?: string;
}

async function fetchMarketFromPolymarket(marketId: string): Promise<PolymarketApiMarket | null> {
  const axios = getAxios();
  try {
    const response = await axios.get(
      `https://clob.polymarket.com/markets/${marketId}`,
      {
        timeout: 10000,
        validateStatus: () => true
      }
    );

    if (response.status === 200 && response.data) {
      return response.data as PolymarketApiMarket;
    }
    return null;
  } catch (error) {
    logger.warn(`[ResolutionPoll] Failed to fetch market ${marketId}:`, error);
    return null;
  }
}

function parseOutcome(apiMarket: PolymarketApiMarket): ResolutionOutcome | null {
  // Check various fields Polymarket might use
  const resolution = apiMarket.resolution || apiMarket.outcome;
  
  if (!resolution) return null;
  
  const upper = String(resolution).toUpperCase();
  if (upper === "YES" || upper === "1" || upper === "TRUE") return "YES";
  if (upper === "NO" || upper === "0" || upper === "FALSE") return "NO";
  if (upper === "VOID" || upper === "CANCELLED" || upper === "CANCELED") return "VOID";
  
  return null;
}

// ============================================================
// POLL LOGIC
// ============================================================

async function pollRegionForResolutions(region: string): Promise<{
  checked: number;
  resolved: number;
  errors: number;
}> {
  const db = getDb();
  let checked = 0;
  let resolved = 0;
  let errors = 0;

  try {
    const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once("value");
    const markets = marketsSnap.val() || {};

    for (const [marketId, market] of Object.entries<any>(markets)) {
      // Skip already resolved (check both new and legacy fields)
      if (
        market.status?.state === "RESOLVED" ||
        market.status?.state === "VOID" ||
        market.resolved === true
      ) {
        continue;
      }

      // Skip inactive markets
      if (market.active === false) {
        continue;
      }

      checked++;

      try {
        // Fetch current status from Polymarket
        const apiMarket = await fetchMarketFromPolymarket(market.id || marketId);
        
        if (!apiMarket) continue;

        // Check if resolved
        if (apiMarket.closed || apiMarket.resolved) {
          const outcome = parseOutcome(apiMarket);
          
          if (outcome) {
            const result = await ingestResolution({
              marketId,
              region,
              outcome,
              resolvedAt: new Date().toISOString(),
              source: "polymarket",
              sourceUrl: `https://polymarket.com/event/${apiMarket.slug || marketId}`,
              sourceRaw: apiMarket
            });

            if (result.success && !result.alreadyResolved) {
              resolved++;
              logger.info(`[ResolutionPoll] Resolved ${marketId} → ${outcome}`);
            }
          }
        }
      } catch (error) {
        logger.error(`[ResolutionPoll] Error checking market ${marketId}:`, error);
        errors++;
      }

      // Rate limiting: small delay between API calls
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  } catch (error) {
    logger.error(`[ResolutionPoll] Error polling region ${region}:`, error);
    errors++;
  }

  return { checked, resolved, errors };
}

async function pollAllRegionsForResolutions(): Promise<{
  totalChecked: number;
  totalResolved: number;
  totalErrors: number;
  byRegion: Record<string, { checked: number; resolved: number; errors: number }>;
}> {
  let totalChecked = 0;
  let totalResolved = 0;
  let totalErrors = 0;
  const byRegion: Record<string, { checked: number; resolved: number; errors: number }> = {};

  for (const region of REGIONS) {
    if (region === "global") continue;

    const result = await pollRegionForResolutions(region);
    byRegion[region] = result;
    totalChecked += result.checked;
    totalResolved += result.resolved;
    totalErrors += result.errors;
  }

  return { totalChecked, totalResolved, totalErrors, byRegion };
}

// ============================================================
// SCHEDULED FUNCTION
// ============================================================

/**
 * Scheduled resolution poll - runs every 30 minutes
 */
export const scheduledResolutionPoll = onSchedule(
  {
    schedule: "*/30 * * * *",  // Every 30 minutes
    memory: "512MiB",
    timeoutSeconds: 300,
    retryCount: 1
  },
  async () => {
    logger.info("[ResolutionPoll] Starting scheduled resolution poll");

    const result = await pollAllRegionsForResolutions();

    logger.info(`[ResolutionPoll] Complete: ${result.totalChecked} checked, ${result.totalResolved} resolved, ${result.totalErrors} errors`);

    // Record poll status
    const db = getDb();
    await db.ref("system/lastResolutionPoll").set({
      timestamp: Date.now(),
      ...result
    });
  }
);

// ============================================================
// MANUAL TRIGGER
// ============================================================

/**
 * Manual trigger for resolution poll (admin only)
 */
export const pollResolutionsManual = onRequest(
  {
    cors: true,
    memory: "512MiB",
    timeoutSeconds: 300
  },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    const user = await requireAdminUser(req);
    if (!user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    try {
      logger.info("[ResolutionPoll] Manual poll triggered by admin");
      const result = await pollAllRegionsForResolutions();

      res.json({
        ok: true,
        ...result
      });
    } catch (error) {
      logger.error("[ResolutionPoll] Manual poll error:", error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

// ============================================================
// SINGLE MARKET RESOLUTION (ADMIN)
// ============================================================

const ADMIN_KEY = process.env.RESOLUTION_ADMIN_KEY || "local-dev";

export const resolveMarketManual = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    // ===============================
    // 🔒 SIMPLE OPERATOR AUTH (V1)
    // ===============================
    const providedKey =
      req.headers["x-admin-key"] ||
      req.headers["authorization"]?.replace("Bearer ", "");

    if (providedKey !== ADMIN_KEY) {
      res.status(401).json({ error: "Unauthorized (admin key required)" });
      return;
    }

    const { marketId, region, outcome, resolvedAt } = req.body || {};

    if (!marketId || !region || !outcome) {
      res.status(400).json({
        error: "marketId, region, outcome required",
      });
      return;
    }

    if (!["YES", "NO", "VOID"].includes(outcome)) {
      res.status(400).json({
        error: "outcome must be YES | NO | VOID",
      });
      return;
    }

    try {
      const result = await ingestResolution({
        marketId,
        region,
        outcome,
        resolvedAt: resolvedAt || new Date().toISOString(),
        source: "manual",
      });

      res.json({ ok: true, ...result });
    } catch (err) {
      logger.error("[resolveMarketManual]", err);
      res.status(500).json({
        error: (err as Error).message,
      });
    }
  }
);