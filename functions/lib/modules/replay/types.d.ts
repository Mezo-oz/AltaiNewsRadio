/**
 * REPLAY MODULE - TYPES
 *
 * Types for the Tier-1 observe-only replay/backtesting engine.
 *
 * SAFETY: This module is READ-ONLY with respect to:
 * - Model parameters
 * - Base rates
 * - Decision logic
 * - Canonical assessment paths
 */
/**
 * Replay configuration for a single assessment
 */
export interface ReplayConfig {
    /** Market ID to replay */
    marketId: string;
    /** Region the market belongs to */
    region: string;
    /** Snapshot time - replay uses data available at this moment */
    snapshotTime: string;
    /** Frozen code version identifier */
    codeVersion: string;
    /** Frozen base rate (if overriding market's current base rate) */
    frozenBaseRate?: number;
    /** Frozen advisory flags */
    frozenAdvisoryFlags?: {
        noveltyEnabled: boolean;
        diversityEnabled: boolean;
        ragEnabled: boolean;
    };
}
/**
 * Result of a replay run
 * Stored at /replay_runs/{marketId}/{snapshotTime}
 */
export interface ReplayResult {
    /** Unique replay run ID */
    replayId: string;
    /** Configuration used for this replay */
    config: ReplayConfig;
    /** Assessment output */
    assessment: {
        baseRate: number;
        delta: number;
        finalProbability: number;
        confidence: string;
        deltaRationale: string;
    };
    /** Evidence packet used */
    evidenceSnapshot: {
        tier1Count: number;
        tier2Count: number;
        tier3Count: number;
        totalCount: number;
        oldestTimestamp: string;
        newestTimestamp: string;
    };
    /** Advisory signals (if enabled) */
    advisorySignals?: {
        noveltyScore?: number;
        diversityScore?: number;
        ragContextCount?: number;
    };
    /** Execution metadata */
    metadata: {
        replayedAt: string;
        runtimeMs: number;
        modelVersion: string;
    };
}
/**
 * Market outcome resolution
 * Stored at /market_outcomes/{marketId}
 */
export interface MarketOutcome {
    /** Whether the market has been resolved */
    resolved: boolean;
    /** Outcome: 0 = did not happen, 1 = happened */
    outcome: 0 | 1;
    /** When the outcome was determined */
    resolutionTime: string;
    /** Human-readable notes about the resolution */
    notes: string;
    /** Who resolved it (for audit) */
    resolvedBy?: string;
}
/**
 * Per-assessment run record for drift monitoring
 * Stored at /runs/{runId}
 */
export interface AssessmentRunRecord {
    /** Run ID (auto-generated) */
    runId: string;
    /** Market identifier */
    marketId: string;
    /** Region */
    region: string;
    /** When this assessment was run */
    timestamp: string;
    /** Base rate used */
    baseRate: number;
    /** Delta applied */
    delta: number;
    /** Final probability output */
    finalProb: number;
    /** Confidence level */
    confidence: string;
    /** Number of evidence items used */
    evidenceCount: number;
    /** Evidence by tier */
    tierCounts: {
        tier1: number;
        tier2: number;
        tier3: number;
    };
    /** Advisory signal bands */
    advisoryBands: {
        novelty?: 'none' | 'low' | 'moderate' | 'high';
        diversity?: 'none' | 'low' | 'moderate' | 'high';
    };
    /** RAG statistics */
    ragStats: {
        enabled: boolean;
        contextCount: number;
        retrievalTimeMs: number;
    };
    /** Model/code version */
    modelVersion: string;
}
/**
 * Daily aggregated metrics for drift monitoring
 * Stored at /metrics/daily/{date}
 */
export interface DailyMetrics {
    /** Date in YYYY-MM-DD format */
    date: string;
    /** Number of assessment runs */
    runCount: number;
    /** Mean delta across all runs */
    meanDelta: number;
    /** Standard deviation of delta */
    stdDelta: number;
    /** Percentage of runs with high confidence */
    pctHighConfidence: number;
    /** Percentage of runs with large delta (|delta| > 10) */
    pctLargeDelta: number;
    /** Advisory mention rates */
    advisoryMentionRates: {
        noveltyMentioned: number;
        diversityMentioned: number;
    };
    /** Percentage that triggered full assessment */
    runFullRate: number;
    /** Computed at */
    computedAt: string;
}
/**
 * Evaluation metrics for a batch of markets
 * Stored at /metrics/evaluation/{date}
 */
export interface EvaluationMetrics {
    /** Date of evaluation */
    date: string;
    /** Overall Brier score */
    overallBrierScore: number;
    /** Number of resolved markets included */
    resolvedMarketCount: number;
    /** Brier score by market type */
    brierByType: Record<string, {
        score: number;
        count: number;
    }>;
    /** Calibration buckets (0-10%, 10-20%, ..., 90-100%) */
    calibrationBuckets: Array<{
        bucket: string;
        predicted: number;
        actual: number;
        count: number;
    }>;
    /** Computed at */
    computedAt: string;
}
//# sourceMappingURL=types.d.ts.map