/**
 * OUTCOME RESOLUTION STORE
 *
 * Stores and manages market outcome resolutions for evaluation.
 *
 * Schema: /market_outcomes/{marketId}
 *   {
 *     "resolved": true,
 *     "outcome": 0 | 1,
 *     "resolutionTime": "...",
 *     "notes": "...",
 *     "resolvedBy": "..."
 *   }
 *
 * SAFETY: This module ONLY writes to /market_outcomes/ - an isolated audit path.
 * It does NOT modify canonical assessment paths or model parameters.
 */

import * as admin from 'firebase-admin';
import { logger } from 'firebase-functions';
import { MarketOutcome } from './types';

/**
 * Resolve a market outcome.
 *
 * This marks a market as resolved with its actual outcome (0 or 1).
 * Used for computing Brier scores and calibration metrics.
 */
export async function resolveMarketOutcome(params: {
  marketId: string;
  outcome: 0 | 1;
  notes: string;
  resolvedBy?: string;
}): Promise<MarketOutcome> {
  const db = admin.database();

  // ═══════════════════════════════════════════════════════════════════════════
  // SAFETY CHECK: Only write to /market_outcomes/
  // ═══════════════════════════════════════════════════════════════════════════
  const outputPath = `market_outcomes/${params.marketId}`;
  if (outputPath.includes('markets/') || outputPath.includes('assessments/')) {
    throw new Error('SAFETY VIOLATION: Outcome store attempted to write to canonical path');
  }

  const resolution: MarketOutcome = {
    resolved: true,
    outcome: params.outcome,
    resolutionTime: new Date().toISOString(),
    notes: params.notes,
    resolvedBy: params.resolvedBy,
  };

  await db.ref(outputPath).set(resolution);

  logger.info('[OutcomeStore] Market resolved', {
    marketId: params.marketId,
    outcome: params.outcome,
  });

  return resolution;
}

/**
 * Get the outcome for a specific market.
 */
export async function getMarketOutcome(marketId: string): Promise<MarketOutcome | null> {
  const db = admin.database();
  const snap = await db.ref(`market_outcomes/${marketId}`).once('value');
  return snap.val();
}

/**
 * List all resolved markets.
 */
export async function listResolvedMarkets(): Promise<Array<{ marketId: string; outcome: MarketOutcome }>> {
  const db = admin.database();
  const snap = await db.ref('market_outcomes').once('value');
  const data = snap.val();

  if (!data) return [];

  return Object.entries(data)
    .filter(([_, outcome]) => (outcome as MarketOutcome).resolved)
    .map(([marketId, outcome]) => ({
      marketId,
      outcome: outcome as MarketOutcome,
    }));
}

/**
 * Get outcomes for a list of market IDs.
 * Useful for batch evaluation.
 */
export async function getMarketOutcomes(
  marketIds: string[]
): Promise<Map<string, MarketOutcome | null>> {
  const db = admin.database();
  const results = new Map<string, MarketOutcome | null>();

  // Fetch in parallel for efficiency
  const promises = marketIds.map(async (marketId) => {
    const snap = await db.ref(`market_outcomes/${marketId}`).once('value');
    results.set(marketId, snap.val());
  });

  await Promise.all(promises);
  return results;
}

/**
 * Unresolved a market (for corrections).
 * This does NOT delete the record, just marks it as unresolved.
 */
export async function unresolveMarket(
  marketId: string,
  reason: string,
  unresolvedBy?: string
): Promise<void> {
  const db = admin.database();

  await db.ref(`market_outcomes/${marketId}`).update({
    resolved: false,
    notes: `Unresolved: ${reason}`,
    unresolvedBy,
    unresolvedAt: new Date().toISOString(),
  });

  logger.info('[OutcomeStore] Market unresolved', {
    marketId,
    reason,
  });
}
