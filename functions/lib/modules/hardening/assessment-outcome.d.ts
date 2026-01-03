/**
 * Assessment Outcome Standardization
 *
 * INVARIANT: All assessments MUST return a standardized outcome
 * INVARIANT: No forced probabilities - abstention is valid
 * INVARIANT: Negative indicators must be explicitly surfaced
 *
 * @version 1.1
 */
import { MarketClass } from './market-ontology';
export type AssessmentStatus = 'ASSESSED' | 'ABSTAINED';
export type AbstentionReason = 'INSUFFICIENT_EVIDENCE' | 'INSUFFICIENT_ARTICLES' | 'INSUFFICIENT_WORDS' | 'INSUFFICIENT_SOURCES' | 'NO_KNOWN_SOURCES' | 'NO_RECENT_PACKETS' | 'CONFLICTING_SIGNALS' | 'TEMPORAL_AMBIGUITY' | 'SOURCE_QUALITY_TOO_LOW' | 'ALL_SOURCES_UNKNOWN' | 'KINETIC_EVIDENCE_INSUFFICIENT' | 'MARKET_MALFORMED' | 'DOMAIN_OUTSIDE_SCOPE' | 'CIRCULAR_REASONING_DETECTED' | 'MODEL_UNCERTAINTY_TOO_HIGH';
/**
 * Expanded evidence statistics for hard abstention checks.
 *
 * These thresholds are evaluated BEFORE any archetype or probability logic.
 */
export interface EvidenceStats {
    /** Total number of articles/documents available */
    totalArticles: number;
    /** Total word count across all evidence */
    totalWords: number;
    /** Number of distinct sources observed */
    sourcesObserved: number;
    /** Number of known/credible sources (non-unknown) */
    knownSources: number;
    /** Sources with reliability >= 0.6 */
    credibleSources: number;
    /** Number of packets received in last 24 hours */
    packets24hObserved: number;
    /** Average source reliability [0-1] */
    avgSourceReliability: number;
    /** Whether all sources are marked as "unknown" */
    allSourcesUnknown: boolean;
    /** Number of kinetic indicators (troop movement, mobilization, etc.) */
    kineticIndicatorCount: number;
    /** Hours until market resolution (null if unknown) */
    hoursUntilResolution: number | null;
}
export interface NegativeIndicator {
    indicator: string;
    description: string;
    expectedIf?: string;
    significance: 'low' | 'medium' | 'high';
    checkedAt: number;
}
export interface AssessmentOutcome {
    status: AssessmentStatus;
    reason?: string;
    abstentionCode?: AbstentionReason;
    probability?: number;
    confidence?: 'low' | 'medium' | 'high';
    negativeSignals: NegativeIndicator[];
    positiveSignals?: string[];
    timestamp: number;
    auditLog: string[];
}
export declare const NEGATIVE_INDICATOR_TEMPLATES: Record<string, NegativeIndicator[]>;
/**
 * Create a successful assessment outcome.
 */
export declare function createAssessedOutcome(probability: number, confidence: 'low' | 'medium' | 'high', negativeSignals: NegativeIndicator[], positiveSignals?: string[], auditLog?: string[]): AssessmentOutcome;
/**
 * Create an abstention outcome.
 *
 * INVARIANT: No forced probability - abstention is valid
 */
export declare function createAbstainedOutcome(reason: string, abstentionCode: AbstentionReason, negativeSignals?: NegativeIndicator[], auditLog?: string[]): AssessmentOutcome;
/**
 * Get applicable negative indicators for a market.
 *
 * Prefers marketClass-based templates if provided.
 * Falls back to question-based detection if marketClass is 'other' or not provided.
 */
export declare function getNegativeIndicatorsForMarket(marketClassOrQuestion: MarketClass | string, marketQuestion?: string): NegativeIndicator[];
/**
 * Format negative indicators for display in assessment.
 */
export declare function formatNegativeIndicators(indicators: NegativeIndicator[]): string;
/**
 * Hard abstention thresholds.
 * These are non-negotiable minimums that trigger BEFORE any archetype logic.
 */
export declare const HARD_ABSTENTION_THRESHOLDS: {
    readonly MIN_ARTICLES: 3;
    readonly MIN_WORDS: 200;
    readonly MIN_SOURCES_OBSERVED: 2;
    readonly MIN_KNOWN_SOURCES: 1;
    readonly MIN_AVG_RELIABILITY: 0.4;
    readonly NEAR_RESOLUTION_HOURS: 48;
    readonly KINETIC_MIN_CREDIBLE_SOURCES: 2;
    readonly KINETIC_MIN_INDICATORS: 1;
    readonly KINETIC_MIN_WORDS: 300;
};
/**
 * Hard abstention result with detailed diagnostics.
 */
export interface HardAbstentionResult {
    shouldAbstain: boolean;
    abstentionCode?: AbstentionReason;
    reason?: string;
    negativeIndicators: string[];
    evidenceStats: EvidenceStats;
    thresholdsChecked: {
        threshold: string;
        required: number | boolean;
        actual: number | boolean;
        passed: boolean;
    }[];
}
/**
 * Check hard abstention criteria.
 *
 * CRITICAL: This function MUST run BEFORE any archetype logic,
 * base-rate blending, or probability computation.
 *
 * INVARIANT: If this returns shouldAbstain=true, no probability
 * may be computed or emitted.
 *
 * @param question - Market question text
 * @param evidenceStats - Evidence statistics
 * @returns HardAbstentionResult with pass/fail and diagnostics
 */
export declare function checkHardAbstention(question: string, evidenceStats: EvidenceStats): HardAbstentionResult;
/**
 * Log hard abstention for audit trail.
 */
export declare function logHardAbstention(marketId: string, region: string, result: HardAbstentionResult, eventClass?: string): void;
/**
 * Determine if assessment should abstain based on evidence quality.
 */
export declare function shouldAbstain(evidenceCount: number, avgSourceReliability: number, conflictingSignalRatio: number, modelConfidence: number): {
    shouldAbstain: boolean;
    reason?: AbstentionReason;
    explanation?: string;
};
/**
 * Validate that an assessment outcome is properly formed.
 */
export declare function validateAssessmentOutcome(outcome: AssessmentOutcome): {
    valid: boolean;
    errors: string[];
};
//# sourceMappingURL=assessment-outcome.d.ts.map