/**
 * MARKET SIGNAL ATTRIBUTION - BUILDER ATTRIBUTION
 * 
 * Backend-only attribution for Polymarket Builders Program.
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ ATTRIBUTION RECORDS ORIGIN OF INFLUENCE, NOT EXECUTION
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Altai does NOT:
 * - Sign orders
 * - Submit orders
 * - Determine size
 * 
 * Altai DOES:
 * - Record that a user viewed an assessment
 * - Record that a user clicked to view on Polymarket
 * - Pass builder attribution identifier
 * 
 * @version 1.0.0
 */

import { getDb } from '../../utils';
import { logger } from 'firebase-functions';
import * as crypto from 'crypto';
import {
  AltaiAssessment,
  BuilderAttributionRecord,
  MarketAttributionPayload,
  BUILDER_TAG
} from './types';

// ═══════════════════════════════════════════════════════════════════════════════
// ID GENERATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Generate unique attribution ID.
 * Format: "attr_<timestamp>_<random>"
 */
export function generateAttributionId(): string {
  const timestamp = Date.now();
  const random = crypto.randomBytes(4).toString('hex');
  return `attr_${timestamp}_${random}`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// ATTRIBUTION CREATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Create a builder attribution record.
 * 
 * Called when user clicks "View on Polymarket (via Altai)".
 * 
 * @param marketId - Polymarket market ID
 * @param assessment - Altai assessment shown to user
 * @param sessionId - Optional anonymized session ID
 * @returns BuilderAttributionRecord
 */
export function createAttributionRecord(
  marketId: string,
  assessment: AltaiAssessment,
  sessionId?: string
): BuilderAttributionRecord {
  return {
    attributionId: generateAttributionId(),
    marketId,
    direction: assessment.direction,
    builderTag: BUILDER_TAG,
    assessmentMetadata: {
      probability: assessment.probability,
      confidence: assessment.confidence,
      assessedAt: assessment.assessedAt
    },
    handoffAt: new Date().toISOString(),
    sessionId
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// ATTRIBUTION STORAGE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Storage path for attribution records.
 */
const ATTRIBUTION_PATH = 'market_attribution_log';

/**
 * Write attribution record to database.
 * 
 * @param record - BuilderAttributionRecord to store
 * @returns Success status
 */
export async function writeAttributionRecord(
  record: BuilderAttributionRecord
): Promise<{ success: boolean; error?: string }> {
  try {
    const db = getDb();
    const path = `${ATTRIBUTION_PATH}/${record.attributionId}`;
    
    await db.ref(path).set(record);
    
    logger.info(`[MarketAttribution] Recorded: ${record.attributionId} → ${record.marketId}`);
    
    return { success: true };
    
  } catch (error: any) {
    logger.error(`[MarketAttribution] Failed to write: ${error.message}`);
    return { success: false, error: error.message };
  }
}

/**
 * Record a handoff action.
 * 
 * Main entry point for recording when a user clicks to view on Polymarket.
 * 
 * @param payload - MarketAttributionPayload from frontend
 * @param sessionId - Optional anonymized session ID
 * @returns Attribution ID if successful
 */
export async function recordHandoff(
  payload: MarketAttributionPayload,
  sessionId?: string
): Promise<{ success: boolean; attributionId?: string; error?: string }> {
  // Create record
  const record = createAttributionRecord(
    payload.marketId,
    payload.altaiAssessment,
    sessionId
  );
  
  // Store record
  const result = await writeAttributionRecord(record);
  
  if (result.success) {
    return { success: true, attributionId: record.attributionId };
  } else {
    return { success: false, error: result.error };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// ATTRIBUTION RETRIEVAL
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Get attribution record by ID.
 */
export async function getAttributionRecord(
  attributionId: string
): Promise<BuilderAttributionRecord | null> {
  try {
    const db = getDb();
    const path = `${ATTRIBUTION_PATH}/${attributionId}`;
    
    const snapshot = await db.ref(path).once('value');
    
    if (!snapshot.exists()) {
      return null;
    }
    
    return snapshot.val() as BuilderAttributionRecord;
    
  } catch (error: any) {
    logger.error(`[MarketAttribution] Failed to get: ${error.message}`);
    return null;
  }
}

/**
 * Get attribution records for a market.
 */
export async function getAttributionsForMarket(
  marketId: string,
  limit: number = 100
): Promise<BuilderAttributionRecord[]> {
  try {
    const db = getDb();
    
    const snapshot = await db.ref(ATTRIBUTION_PATH)
      .orderByChild('marketId')
      .equalTo(marketId)
      .limitToLast(limit)
      .once('value');
    
    if (!snapshot.exists()) {
      return [];
    }
    
    const records: BuilderAttributionRecord[] = [];
    snapshot.forEach((child) => {
      records.push(child.val() as BuilderAttributionRecord);
    });
    
    return records.sort((a, b) => 
      new Date(b.handoffAt).getTime() - new Date(a.handoffAt).getTime()
    );
    
  } catch (error: any) {
    logger.error(`[MarketAttribution] Failed to list: ${error.message}`);
    return [];
  }
}

/**
 * Get recent attribution records.
 */
export async function getRecentAttributions(
  limit: number = 50
): Promise<BuilderAttributionRecord[]> {
  try {
    const db = getDb();
    
    const snapshot = await db.ref(ATTRIBUTION_PATH)
      .orderByChild('handoffAt')
      .limitToLast(limit)
      .once('value');
    
    if (!snapshot.exists()) {
      return [];
    }
    
    const records: BuilderAttributionRecord[] = [];
    snapshot.forEach((child) => {
      records.push(child.val() as BuilderAttributionRecord);
    });
    
    return records.sort((a, b) => 
      new Date(b.handoffAt).getTime() - new Date(a.handoffAt).getTime()
    );
    
  } catch (error: any) {
    logger.error(`[MarketAttribution] Failed to list recent: ${error.message}`);
    return [];
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// ATTRIBUTION STATS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Attribution statistics.
 */
export interface AttributionStats {
  totalHandoffs: number;
  byDirection: {
    YES: number;
    NO: number;
  };
  uniqueMarkets: number;
  period: {
    start: string;
    end: string;
  };
}

/**
 * Get attribution statistics for a time period.
 */
export async function getAttributionStats(
  startDate: Date,
  endDate: Date = new Date()
): Promise<AttributionStats> {
  try {
    const db = getDb();
    
    const snapshot = await db.ref(ATTRIBUTION_PATH)
      .orderByChild('handoffAt')
      .startAt(startDate.toISOString())
      .endAt(endDate.toISOString())
      .once('value');
    
    const records: BuilderAttributionRecord[] = [];
    if (snapshot.exists()) {
      snapshot.forEach((child) => {
        records.push(child.val() as BuilderAttributionRecord);
      });
    }
    
    const marketIds = new Set(records.map(r => r.marketId));
    
    return {
      totalHandoffs: records.length,
      byDirection: {
        YES: records.filter(r => r.direction === 'YES').length,
        NO: records.filter(r => r.direction === 'NO').length
      },
      uniqueMarkets: marketIds.size,
      period: {
        start: startDate.toISOString(),
        end: endDate.toISOString()
      }
    };
    
  } catch (error: any) {
    logger.error(`[MarketAttribution] Failed to get stats: ${error.message}`);
    return {
      totalHandoffs: 0,
      byDirection: { YES: 0, NO: 0 },
      uniqueMarkets: 0,
      period: {
        start: startDate.toISOString(),
        end: endDate.toISOString()
      }
    };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// POLYMARKET HANDOFF URL
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Generate Polymarket handoff URL with builder attribution.
 * 
 * This URL is for viewing the market on Polymarket.
 * It does NOT execute any trades.
 * 
 * @param marketId - Polymarket market ID (slug or condition ID)
 * @param attributionId - Attribution record ID for tracking
 * @returns Polymarket URL
 */
export function generatePolymarketUrl(
  marketId: string,
  attributionId?: string
): string {
  // Base Polymarket URL
  const baseUrl = `https://polymarket.com/event/${marketId}`;
  
  // Add builder attribution if available
  if (attributionId) {
    return `${baseUrl}?ref=${BUILDER_TAG}&attr=${attributionId}`;
  }
  
  return `${baseUrl}?ref=${BUILDER_TAG}`;
}
