/**
 * Expired Market Finalization
 *
 * Deterministically moves expired markets from polymarketMarkets to resolved_markets.
 *
 * INVARIANTS:
 * - Does NOT call LLMs
 * - Does NOT infer outcomes
 * - Does NOT guess resolutions
 * - ONLY evaluates time windows
 * - Idempotent (running twice does not change state)
 *
 * @version 1.0
 */
import { TemporalGuardResult, TemporalVoidSource } from './temporal-validity-guard';
interface FinalizationResult {
    marketId: string;
    slug?: string;
    question?: string;
    action: 'MOVED_TO_RESOLVED' | 'SKIPPED_ALREADY_RESOLVED' | 'SKIPPED_STILL_OPEN' | 'ERROR';
    temporalVoidSource?: TemporalVoidSource;
    endDate?: string;
    error?: string;
}
interface FinalizationSummary {
    runId: string;
    timestamp: number;
    totalScanned: number;
    moved: number;
    skippedAlreadyResolved: number;
    skippedStillOpen: number;
    errors: number;
    results: FinalizationResult[];
    regions: string[];
}
/**
 * Finalize all expired markets across all regions.
 *
 * This function:
 * - Scans all markets in polymarketMarkets
 * - Checks temporal validity
 * - Moves expired markets to resolved_markets
 * - Does NOT call LLMs or infer outcomes
 * - Is idempotent
 *
 * @param options - Configuration options
 * @returns FinalizationSummary
 */
export declare function finalizeExpiredMarkets(options?: {
    /** Specific regions to scan (default: all) */
    regions?: string[];
    /** Dry run - log but don't move */
    dryRun?: boolean;
    /** Maximum markets to process (for safety) */
    limit?: number;
}): Promise<FinalizationSummary>;
/**
 * HTTP endpoint to manually trigger expired market finalization.
 *
 * POST /finalizeExpiredMarketsHttp
 * Body: { regions?: string[], dryRun?: boolean, limit?: number }
 */
export declare const finalizeExpiredMarketsHttp: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Scheduled job to finalize expired markets daily.
 * Runs at 6:00 AM UTC.
 */
export declare const scheduledFinalizeExpiredMarkets: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Check temporal status of specific markets without finalizing.
 * Useful for debugging.
 */
export declare function checkMarketsTemporalStatus(marketIds: string[], region: string): Promise<Array<{
    marketId: string;
    temporalResult: TemporalGuardResult;
}>>;
export {};
//# sourceMappingURL=finalize-expired-markets.d.ts.map