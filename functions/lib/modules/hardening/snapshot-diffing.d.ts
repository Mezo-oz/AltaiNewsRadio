/**
 * Probability Snapshot Diffing
 *
 * AUDIT ONLY - Does not affect scoring or learning
 *
 * Purpose:
 * - Track probability changes between snapshots
 * - Record change reasons for audit trail
 * - Enable historical analysis
 *
 * INVARIANT: This module does NOT affect scoring
 * INVARIANT: This module does NOT enable learning
 * INVARIANT: All data is for audit purposes only
 *
 * @version 1.0
 */
export interface ProbabilitySnapshot {
    marketId: string;
    region: string;
    probability: number;
    polymarketProb: number;
    confidence: 'low' | 'medium' | 'high';
    timestamp: number;
    model: string;
    snapshotId: string;
}
export interface SnapshotDiff {
    marketId: string;
    region: string;
    previousProbability: number;
    currentProbability: number;
    delta: number;
    absoluteDelta: number;
    direction: 'up' | 'down' | 'unchanged';
    changeReason: string;
    changeMagnitude: 'trivial' | 'minor' | 'moderate' | 'major' | 'extreme';
    previousTimestamp: number;
    currentTimestamp: number;
    timeDeltaMs: number;
    previousSnapshotId: string;
    currentSnapshotId: string;
    auditMetadata: {
        diffComputedAt: number;
        previousModel: string;
        currentModel: string;
        confidenceChanged: boolean;
    };
}
export interface DiffAuditRecord {
    diffId: string;
    diff: SnapshotDiff;
    createdAt: number;
    tags: string[];
}
/**
 * Compute the diff between two probability snapshots.
 *
 * INVARIANT: Audit only - does not affect any scoring
 */
export declare function computeSnapshotDiff(previous: ProbabilitySnapshot, current: ProbabilitySnapshot, changeReason?: string): SnapshotDiff;
/**
 * Generate a human-readable change reason from diff context.
 */
export declare function generateChangeReason(diff: SnapshotDiff, context?: {
    newIntelCount?: number;
    modelChanged?: boolean;
    indicatorsTriggered?: string[];
    marketPriceChanged?: boolean;
}): string;
/**
 * Store a diff audit record.
 *
 * INVARIANT: Audit only - no scoring impact
 */
export declare function storeDiffAuditRecord(diff: SnapshotDiff, tags?: string[]): DiffAuditRecord;
/**
 * Get audit records for a market.
 */
export declare function getMarketDiffHistory(marketId: string, limit?: number): DiffAuditRecord[];
/**
 * Get all records with a specific tag.
 */
export declare function getDiffsByTag(tag: string): DiffAuditRecord[];
/**
 * Get all "extreme" changes for review.
 */
export declare function getExtremeChanges(): DiffAuditRecord[];
/**
 * Format a diff for display in assessment output.
 */
export declare function formatDiffForDisplay(diff: SnapshotDiff): string;
/**
 * Format diff history as a timeline.
 */
export declare function formatDiffTimeline(records: DiffAuditRecord[]): string;
/**
 * Create a probability snapshot with all required fields.
 */
export declare function createProbabilitySnapshot(marketId: string, region: string, probability: number, polymarketProb: number, confidence: 'low' | 'medium' | 'high', model: string): ProbabilitySnapshot;
/**
 * Analyze volatility of a market's probability over time.
 *
 * INVARIANT: Analysis only - does not affect anything
 */
export declare function analyzeMarketVolatility(marketId: string): {
    averageDelta: number;
    maxDelta: number;
    changeCount: number;
    volatilityLevel: 'stable' | 'moderate' | 'volatile';
};
/**
 * Get summary statistics for all tracked markets.
 *
 * INVARIANT: Statistics only - does not affect anything
 */
export declare function getDiffStatsSummary(): {
    totalMarkets: number;
    totalDiffs: number;
    extremeChanges: number;
    averageAbsoluteDelta: number;
};
//# sourceMappingURL=snapshot-diffing.d.ts.map