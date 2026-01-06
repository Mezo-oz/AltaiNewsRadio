/**
 * ASSESSMENT HARDENING - ELIGIBILITY TYPES
 *
 * Types for assessment eligibility and cost gating.
 *
 * @version 1.0.0
 */
export interface EligibilityMetrics {
    evidenceMassScore: number;
    recentPacketCount: number;
    sourceDiversityScore: number;
    fallbackWouldBeUsed: boolean;
    daysSinceLastPacket?: number;
    uniqueSourceCount?: number;
}
export interface EligibilityCheckResult {
    eligibleForAssessment: boolean;
    eligibilityReason: string;
    eligibilityMetrics: EligibilityMetrics;
    allowedAssessmentLevel: 'deep' | 'triage' | 'none';
    checkedAt: string;
}
export type EligibilitySkipReason = 'LOW_EVIDENCE_MASS' | 'NO_RECENT_PACKETS' | 'SINGLE_SOURCE_ONLY' | 'FALLBACK_LIMIT_REACHED' | 'POLICY_DISABLED' | 'MARKET_PAUSED' | 'RESOLUTION_IMMINENT';
export interface MarketAssessmentPolicy {
    minEvidenceMassToAssess: number;
    maxFallbackAssessmentsPerWeek: number;
    allowFallback: boolean;
    paused?: boolean;
    minHoursBetweenAssessments?: number;
    minSourceDiversity?: number;
}
export declare const DEFAULT_ASSESSMENT_POLICY: MarketAssessmentPolicy;
export declare const ELIGIBILITY_THRESHOLDS: {
    readonly MIN_EVIDENCE_MASS: 0.25;
    readonly MIN_EVIDENCE_MASS_TRIAGE: 0.1;
    readonly MIN_SOURCE_DIVERSITY: 0.2;
    readonly MAX_DAYS_STALE: 7;
    readonly MIN_RECENT_PACKETS: 2;
    readonly RECENT_WINDOW_HOURS: 72;
};
export interface AssessmentSkipRecord {
    status: 'skipped';
    skipReason: EligibilitySkipReason;
    skipReasonDetail: string;
    eligibility: EligibilityMetrics;
    createdAt: string;
    marketId: string;
    country: string;
    retryable: boolean;
    retryAfter?: string;
}
export declare function getFallbackCountKey(marketId: string, date?: Date): string;
export declare function getFallbackCountPath(weekKey: string): string;
//# sourceMappingURL=types-eligibility.d.ts.map