/**
 * ASSESSMENT HARDENING - ELIGIBILITY TYPES
 * 
 * Types for assessment eligibility and cost gating.
 * 
 * @version 1.0.0
 */

// ═══════════════════════════════════════════════════════════════════════════════
// ELIGIBILITY METRICS
// ═══════════════════════════════════════════════════════════════════════════════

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

export type EligibilitySkipReason =
  | 'LOW_EVIDENCE_MASS'
  | 'NO_RECENT_PACKETS'
  | 'SINGLE_SOURCE_ONLY'
  | 'FALLBACK_LIMIT_REACHED'
  | 'POLICY_DISABLED'
  | 'MARKET_PAUSED'
  | 'RESOLUTION_IMMINENT';

// ═══════════════════════════════════════════════════════════════════════════════
// MARKET POLICY
// ═══════════════════════════════════════════════════════════════════════════════

export interface MarketAssessmentPolicy {
  minEvidenceMassToAssess: number;
  maxFallbackAssessmentsPerWeek: number;
  allowFallback: boolean;
  paused?: boolean;
  minHoursBetweenAssessments?: number;
  minSourceDiversity?: number;
}

export const DEFAULT_ASSESSMENT_POLICY: MarketAssessmentPolicy = {
  minEvidenceMassToAssess: 0.25,
  maxFallbackAssessmentsPerWeek: 1,
  allowFallback: true,
  minHoursBetweenAssessments: 6,
  minSourceDiversity: 0.2
};

// ═══════════════════════════════════════════════════════════════════════════════
// THRESHOLDS
// ═══════════════════════════════════════════════════════════════════════════════

export const ELIGIBILITY_THRESHOLDS = {
  MIN_EVIDENCE_MASS: 0.25,
  MIN_EVIDENCE_MASS_TRIAGE: 0.10,
  MIN_SOURCE_DIVERSITY: 0.2,
  MAX_DAYS_STALE: 7,
  MIN_RECENT_PACKETS: 2,
  RECENT_WINDOW_HOURS: 72
} as const;

// ═══════════════════════════════════════════════════════════════════════════════
// SKIP RECORD
// ═══════════════════════════════════════════════════════════════════════════════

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

// ═══════════════════════════════════════════════════════════════════════════════
// FALLBACK ENFORCEMENT
// ═══════════════════════════════════════════════════════════════════════════════

export function getFallbackCountKey(marketId: string, date: Date = new Date()): string {
  const year = date.getFullYear();
  const oneJan = new Date(year, 0, 1);
  const numberOfDays = Math.floor((date.getTime() - oneJan.getTime()) / (24 * 60 * 60 * 1000));
  const weekNumber = Math.ceil((numberOfDays + oneJan.getDay() + 1) / 7);
  const weekStr = weekNumber.toString().padStart(2, '0');
  return `${marketId}:${year}-W${weekStr}`;
}

export function getFallbackCountPath(weekKey: string): string {
  return `fallback_counts/${weekKey.replace(':', '/')}`;
}
