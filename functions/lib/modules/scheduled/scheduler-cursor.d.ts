/**
 * SCHEDULER CURSOR
 *
 * FIX #6: Persistent cursor for cost ceiling.
 * Manages state across scheduler runs.
 *
 * @version 1.0.0
 */
export interface Market {
    marketId: string;
    country: string;
    question: string;
    active: boolean;
}
export interface SchedulerCursor {
    lastMarketId: string;
    lastRunAt: string;
    marketsProcessed: number;
    cycleId: string;
}
export declare function getMaxMarketsPerRun(): Promise<number>;
export declare function getCursor(): Promise<SchedulerCursor | null>;
export declare function saveCursor(cursor: SchedulerCursor): Promise<void>;
export declare function resetCursor(): Promise<void>;
export declare function getActiveMarkets(): Promise<Market[]>;
/**
 * Get next batch of markets starting from cursor.
 */
export declare function getNextBatch(allMarkets: Market[], cursor: SchedulerCursor | null, maxPerRun: number): Promise<{
    markets: Market[];
    isNewCycle: boolean;
}>;
export declare function getSchedulerProgress(): Promise<{
    cursor: SchedulerCursor | null;
    totalMarkets: number;
    maxMarketsPerRun: number;
    cycleProgress: string;
    estimatedCycleRuns: number;
}>;
//# sourceMappingURL=scheduler-cursor.d.ts.map