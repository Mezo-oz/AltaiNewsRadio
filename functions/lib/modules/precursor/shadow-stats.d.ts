/**
 * Shadow Statistics Module for Precursor Evidence Tier
 *
 * ╔═══════════════════════════════════════════════════════════════════════════╗
 * ║  Shadow statistics are observational only. Any code that reads from       ║
 * ║  shadow namespaces during assessment execution is a critical bug.         ║
 * ╚═══════════════════════════════════════════════════════════════════════════╝
 *
 * This module provides WRITE-ONLY logging for future offline analysis of
 * precursor tier effectiveness. It is a "flight data recorder" not a control system.
 *
 * INVARIANTS:
 * - MUST be write-only
 * - MUST NEVER be read during assessment execution
 * - MUST NOT affect any assessment logic
 * - MUST be side-effect free
 * - MUST be easy to disable
 *
 * If shadow stats were silently deleted tomorrow, the system would behave
 * exactly the same. That is the bar.
 *
 * @version 1.0
 */
import type { EvidenceTier, PrecursorSignal, PrecursorBounds } from './types';
/**
 * Global flag to enable/disable shadow statistics.
 * Can be disabled without any effect on system behavior.
 */
export declare const SHADOW_STATS_ENABLED = true;
/**
 * Storage paths for shadow statistics.
 * These paths must NEVER be queried during assessment.
 */
export declare const SHADOW_PATHS: {
    /** Per-assessment precursor snapshots */
    readonly PRECURSOR: "/system/shadow/precursor";
    /** Tier transition events */
    readonly TIERS: "/system/shadow/tiers";
    /** Outcome reconciliation records */
    readonly OUTCOMES: "/system/shadow/outcomes";
};
/**
 * Precursor snapshot record - logged once per assessment run.
 * Contains only aggregate statistics, no raw text or LLM outputs.
 */
export interface PrecursorSnapshotRecord {
    marketId: string;
    region: string;
    timestamp: string;
    runId: string;
    evidenceTier: EvidenceTier;
    marketClass: string;
    signalStats: {
        signalCount: number;
        signalTypes: Record<string, number>;
        avgCredibility: number;
        netScore: number;
        upScore: number;
        downScore: number;
        distinctSources: number;
        maxSingleSourceContribution: number;
    };
    bounds?: {
        min: number;
        max: number;
        boundPressure?: 'AT_MAX' | 'AT_MIN' | 'MID';
    };
    assessment?: {
        probability: number;
        confidence: 'high' | 'medium' | 'low';
        pricingSignal: string;
    };
    /** Flags/warnings from constraint enforcement */
    flags?: string[];
}
/**
 * Tier transition record - logged when tier changes for a market.
 */
export interface TierTransitionRecord {
    marketId: string;
    region: string;
    timestamp: string;
    fromTier: EvidenceTier | 'UNKNOWN';
    toTier: EvidenceTier;
    /** Hours since last assessment */
    deltaHours: number | null;
    /** What triggered the transition */
    trigger: 'confirmatory_pattern_match' | 'precursor_signals_found' | 'signals_expired' | 'source_quality_change' | 'manual_override' | 'unknown';
    /** Key signal types that contributed to transition */
    contributingSignalTypes?: string[];
}
/**
 * Outcome reconciliation record - logged when market resolves.
 */
export interface OutcomeReconciliationRecord {
    marketId: string;
    region: string;
    timestamp: string;
    finalOutcome: 'YES' | 'NO' | 'TIME_EXPIRED' | 'VOIDED';
    /** Evidence tier at time of resolution */
    lastTierBeforeResolution: EvidenceTier;
    /** Last assessed probability (0-1) */
    lastProbability: number;
    /** Days between last assessment and resolution */
    daysBeforeResolution: number;
    /** Total assessments for this market */
    totalAssessments: number;
    /** Was this market ever PRECURSOR_ONLY? */
    everPrecursorOnly: boolean;
    /** Hours spent in PRECURSOR_ONLY tier */
    hoursInPrecursorOnly?: number;
}
/**
 * Write a precursor snapshot record.
 *
 * MUST be called ONLY after:
 * 1. Final output is frozen
 * 2. Assessment is written to Firebase
 * 3. Audit is written
 *
 * @param record - Precursor snapshot data
 */
export declare function writePrecursorSnapshot(record: PrecursorSnapshotRecord): Promise<void>;
/**
 * Write a tier transition record.
 *
 * MUST be called ONLY after assessment is complete.
 *
 * @param record - Tier transition data
 */
export declare function writeTierTransition(record: TierTransitionRecord): Promise<void>;
/**
 * Write an outcome reconciliation record.
 *
 * MUST be called ONLY when market resolves or expires.
 *
 * @param record - Outcome reconciliation data
 */
export declare function writeOutcomeReconciliation(record: OutcomeReconciliationRecord): Promise<void>;
/**
 * Build a precursor snapshot record from assessment data.
 *
 * @param marketId - Market identifier
 * @param region - Region code
 * @param tier - Evidence tier
 * @param marketClass - Market classification
 * @param signals - Precursor signals (if any)
 * @param bounds - Probability bounds (if PRECURSOR_ONLY)
 * @param assessment - Assessment output (if any)
 * @param scoring - Scoring statistics
 * @param flags - Warning flags
 */
export declare function buildPrecursorSnapshot(marketId: string, region: string, tier: EvidenceTier, marketClass: string, signals: PrecursorSignal[], bounds: PrecursorBounds | undefined, assessment: {
    probability: number;
    confidence: string;
    pricingSignal: string;
} | undefined, scoring: {
    upScore: number;
    downScore: number;
    netScore: number;
    avgCredibility: number;
    distinctSources: number;
    maxSingleSourceContribution: number;
} | undefined, flags: string[] | undefined): PrecursorSnapshotRecord;
/**
 * Determine transition trigger from tier change.
 */
export declare function inferTransitionTrigger(fromTier: EvidenceTier | 'UNKNOWN', toTier: EvidenceTier, confirmatoryMatches: number, signalCount: number): TierTransitionRecord['trigger'];
//# sourceMappingURL=shadow-stats.d.ts.map