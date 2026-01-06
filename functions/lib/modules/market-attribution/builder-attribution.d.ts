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
import { AltaiAssessment, BuilderAttributionRecord, MarketAttributionPayload } from './types';
/**
 * Generate unique attribution ID.
 * Format: "attr_<timestamp>_<random>"
 */
export declare function generateAttributionId(): string;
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
export declare function createAttributionRecord(marketId: string, assessment: AltaiAssessment, sessionId?: string): BuilderAttributionRecord;
/**
 * Write attribution record to database.
 *
 * @param record - BuilderAttributionRecord to store
 * @returns Success status
 */
export declare function writeAttributionRecord(record: BuilderAttributionRecord): Promise<{
    success: boolean;
    error?: string;
}>;
/**
 * Record a handoff action.
 *
 * Main entry point for recording when a user clicks to view on Polymarket.
 *
 * @param payload - MarketAttributionPayload from frontend
 * @param sessionId - Optional anonymized session ID
 * @returns Attribution ID if successful
 */
export declare function recordHandoff(payload: MarketAttributionPayload, sessionId?: string): Promise<{
    success: boolean;
    attributionId?: string;
    error?: string;
}>;
/**
 * Get attribution record by ID.
 */
export declare function getAttributionRecord(attributionId: string): Promise<BuilderAttributionRecord | null>;
/**
 * Get attribution records for a market.
 */
export declare function getAttributionsForMarket(marketId: string, limit?: number): Promise<BuilderAttributionRecord[]>;
/**
 * Get recent attribution records.
 */
export declare function getRecentAttributions(limit?: number): Promise<BuilderAttributionRecord[]>;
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
export declare function getAttributionStats(startDate: Date, endDate?: Date): Promise<AttributionStats>;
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
export declare function generatePolymarketUrl(marketId: string, attributionId?: string): string;
//# sourceMappingURL=builder-attribution.d.ts.map