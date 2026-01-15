/**
 * DRIFT MONITOR
 *
 * Records and queries assessment run data for drift monitoring.
 *
 * SAFETY: This module is READ-ONLY with respect to:
 * - Decision logic
 * - Model parameters
 * - Base rates
 *
 * All writes go to /runs/{runId} - an isolated audit path.
 */
import { AssessmentRunRecord, DailyMetrics } from './types';
/**
 * Record an assessment run for drift monitoring.
 *
 * Call this at the end of every assessment to build the drift monitoring dataset.
 * This is APPEND-ONLY and does not modify any existing data.
 */
export declare function recordAssessmentRun(params: {
    marketId: string;
    region: string;
    baseRate: number;
    delta: number;
    finalProb: number;
    confidence: string;
    evidenceCount: number;
    tierCounts: {
        tier1: number;
        tier2: number;
        tier3: number;
    };
    advisoryBands?: {
        novelty?: string;
        diversity?: string;
    };
    ragStats?: {
        enabled: boolean;
        contextCount: number;
        retrievalTimeMs: number;
    };
}): Promise<string>;
/**
 * Get all runs for a specific market.
 */
export declare function getRunsByMarket(marketId: string): Promise<AssessmentRunRecord[]>;
/**
 * Get all runs within a date range.
 */
export declare function getRunsByDateRange(startDate: string, endDate: string): Promise<AssessmentRunRecord[]>;
/**
 * Compute daily aggregate metrics for drift monitoring.
 *
 * This is called by a scheduled job to aggregate /runs/ data into /metrics/daily/.
 * It is READ-ONLY with respect to the original run data.
 */
export declare function computeDailyMetrics(date: string): Promise<DailyMetrics>;
/**
 * Get daily metrics for a date range.
 */
export declare function getDailyMetrics(startDate: string, endDate: string): Promise<DailyMetrics[]>;
//# sourceMappingURL=drift-monitor.d.ts.map