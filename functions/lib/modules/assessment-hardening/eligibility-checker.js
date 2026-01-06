"use strict";
/**
 * ASSESSMENT ELIGIBILITY CHECKER
 *
 * Main entry point for checking assessment eligibility.
 * MUST be called BEFORE any LLM invocation.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeSourceDiversity = exports.countRecentPackets = void 0;
exports.checkAssessmentEligibility = checkAssessmentEligibility;
exports.hasRecentOsint = hasRecentOsint;
exports.batchCheckEligibility = batchCheckEligibility;
const types_eligibility_1 = require("./types-eligibility");
const eligibility_metrics_1 = require("./eligibility-metrics");
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN CHECKER
// ═══════════════════════════════════════════════════════════════════════════════
async function checkAssessmentEligibility(marketId, country, policy = types_eligibility_1.DEFAULT_ASSESSMENT_POLICY) {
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
    const packetStats = await (0, eligibility_metrics_1.countRecentPackets)(country);
    const diversityStats = await (0, eligibility_metrics_1.computeSourceDiversity)(country);
    const evidenceMassScore = (0, eligibility_metrics_1.computeEvidenceMass)(packetStats.count, packetStats.newestAgeHours, diversityStats.score);
    const fallbackWouldBeUsed = (0, eligibility_metrics_1.wouldUseFallback)(evidenceMassScore, packetStats.count);
    const metrics = {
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
        if (evidenceMassScore >= types_eligibility_1.ELIGIBILITY_THRESHOLDS.MIN_EVIDENCE_MASS_TRIAGE) {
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
        const fallbackCount = await (0, eligibility_metrics_1.getFallbackCountThisWeek)(marketId);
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
        const hoursSinceLast = await (0, eligibility_metrics_1.getHoursSinceLastAssessment)(marketId);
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
async function hasRecentOsint(country, maxAgeHours = 168) {
    const stats = await (0, eligibility_metrics_1.countRecentPackets)(country, maxAgeHours);
    return stats.count > 0;
}
async function batchCheckEligibility(markets) {
    const results = new Map();
    for (const market of markets) {
        const result = await checkAssessmentEligibility(market.marketId, market.country);
        results.set(market.marketId, result);
    }
    return results;
}
// Re-export metrics for convenience
var eligibility_metrics_2 = require("./eligibility-metrics");
Object.defineProperty(exports, "countRecentPackets", { enumerable: true, get: function () { return eligibility_metrics_2.countRecentPackets; } });
Object.defineProperty(exports, "computeSourceDiversity", { enumerable: true, get: function () { return eligibility_metrics_2.computeSourceDiversity; } });
//# sourceMappingURL=eligibility-checker.js.map