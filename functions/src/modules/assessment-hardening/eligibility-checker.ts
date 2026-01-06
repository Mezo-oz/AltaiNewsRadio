/**
 * ASSESSMENT ELIGIBILITY CHECKER
 * 
 * Main entry point for checking assessment eligibility.
 * MUST be called BEFORE any LLM invocation.
 * 
 * @version 1.0.0
 */

import { logger } from 'firebase-functions';
import {
  EligibilityCheckResult,
  EligibilityMetrics,
  MarketAssessmentPolicy,
  DEFAULT_ASSESSMENT_POLICY,
  ELIGIBILITY_THRESHOLDS
} from './types-eligibility';
import {
  countRecentPackets,
  computeSourceDiversity,
  computeEvidenceMass,
  wouldUseFallback,
  getFallbackCountThisWeek,
  getHoursSinceLastAssessment
} from './eligibility-metrics';

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN CHECKER
// ═══════════════════════════════════════════════════════════════════════════════

export async function checkAssessmentEligibility(
  marketId: string,
  country: string,
  policy: MarketAssessmentPolicy = DEFAULT_ASSESSMENT_POLICY
): Promise<EligibilityCheckResult> {
  const now = new Date().toISOString();
  
  // Check if paused
  if (policy.paused) {
    return {
      eligibleForAssessment: false,
      eligibilityReason: 'Market assessment is paused',
      eligibilityMetrics: {
        evidenceMassScore: 0,
        recentPacketCount: 0,
        sourceDiversityScore: 0,
        fallbackWouldBeUsed: true
      },
      allowedAssessmentLevel: 'none',
      checkedAt: now
    };
  }
  
  // Compute metrics
  const packetStats = await countRecentPackets(country);
  const diversityStats = await computeSourceDiversity(country);
  
  const evidenceMassScore = computeEvidenceMass(
    packetStats.count,
    packetStats.newestAgeHours,
    diversityStats.score
  );
  
  const fallbackWouldBeUsed = wouldUseFallback(evidenceMassScore, packetStats.count);
  
  const metrics: EligibilityMetrics = {
    evidenceMassScore,
    recentPacketCount: packetStats.count,
    sourceDiversityScore: diversityStats.score,
    fallbackWouldBeUsed,
    daysSinceLastPacket: packetStats.newestAgeHours / 24,
    uniqueSourceCount: diversityStats.uniqueSources
  };
  
  // Rule 1: No packets
  if (packetStats.count === 0) {
    return {
      eligibleForAssessment: false,
      eligibilityReason: 'No recent OSINT packets available',
      eligibilityMetrics: metrics,
      allowedAssessmentLevel: 'none',
      checkedAt: now
    };
  }
  
  // Rule 2: Evidence mass too low
  if (evidenceMassScore < policy.minEvidenceMassToAssess && fallbackWouldBeUsed) {
    if (evidenceMassScore >= ELIGIBILITY_THRESHOLDS.MIN_EVIDENCE_MASS_TRIAGE) {
      return {
        eligibleForAssessment: true,
        eligibilityReason: `Evidence mass (${evidenceMassScore.toFixed(2)}) below threshold, triage only`,
        eligibilityMetrics: metrics,
        allowedAssessmentLevel: 'triage',
        checkedAt: now
      };
    }
    
    return {
      eligibleForAssessment: false,
      eligibilityReason: `Evidence mass (${evidenceMassScore.toFixed(2)}) below minimum (${policy.minEvidenceMassToAssess})`,
      eligibilityMetrics: metrics,
      allowedAssessmentLevel: 'none',
      checkedAt: now
    };
  }
  
  // Rule 3: Source diversity
  if (policy.minSourceDiversity && diversityStats.score < policy.minSourceDiversity) {
    if (diversityStats.uniqueSources === 1) {
      return {
        eligibleForAssessment: false,
        eligibilityReason: 'Single source only - requires corroboration',
        eligibilityMetrics: metrics,
        allowedAssessmentLevel: 'none',
        checkedAt: now
      };
    }
  }
  
  // Rule 4: Fallback limit
  if (fallbackWouldBeUsed) {
    if (!policy.allowFallback) {
      return {
        eligibleForAssessment: false,
        eligibilityReason: 'Fallback assessments disabled for this market',
        eligibilityMetrics: metrics,
        allowedAssessmentLevel: 'none',
        checkedAt: now
      };
    }
    
    const fallbackCount = await getFallbackCountThisWeek(marketId);
    if (fallbackCount >= policy.maxFallbackAssessmentsPerWeek) {
      return {
        eligibleForAssessment: false,
        eligibilityReason: `Fallback limit reached (${fallbackCount}/${policy.maxFallbackAssessmentsPerWeek})`,
        eligibilityMetrics: metrics,
        allowedAssessmentLevel: 'none',
        checkedAt: now
      };
    }
  }
  
  // Rule 5: Rate limiting
  if (policy.minHoursBetweenAssessments) {
    const hoursSinceLast = await getHoursSinceLastAssessment(marketId);
    if (hoursSinceLast < policy.minHoursBetweenAssessments) {
      return {
        eligibleForAssessment: false,
        eligibilityReason: `Too soon since last assessment (${hoursSinceLast.toFixed(1)}h)`,
        eligibilityMetrics: metrics,
        allowedAssessmentLevel: 'none',
        checkedAt: now
      };
    }
  }
  
  // Eligible
  const assessmentLevel = fallbackWouldBeUsed ? 'triage' : 'deep';
  
  return {
    eligibleForAssessment: true,
    eligibilityReason: `Eligible for ${assessmentLevel} assessment`,
    eligibilityMetrics: metrics,
    allowedAssessmentLevel: assessmentLevel,
    checkedAt: now
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

export async function hasRecentOsint(country: string, maxAgeHours: number = 168): Promise<boolean> {
  const stats = await countRecentPackets(country, maxAgeHours);
  return stats.count > 0;
}

export async function batchCheckEligibility(
  markets: Array<{ marketId: string; country: string }>
): Promise<Map<string, EligibilityCheckResult>> {
  const results = new Map<string, EligibilityCheckResult>();
  
  for (const market of markets) {
    const result = await checkAssessmentEligibility(market.marketId, market.country);
    results.set(market.marketId, result);
  }
  
  return results;
}

// Re-export metrics for convenience
export { countRecentPackets, computeSourceDiversity } from './eligibility-metrics';
