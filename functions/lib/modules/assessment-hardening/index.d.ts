/**
 * ASSESSMENT HARDENING MODULE
 *
 * @version 1.0.0
 */
export { EligibilityMetrics, EligibilityCheckResult, EligibilitySkipReason, MarketAssessmentPolicy, AssessmentSkipRecord, DEFAULT_ASSESSMENT_POLICY, ELIGIBILITY_THRESHOLDS, getFallbackCountKey, getFallbackCountPath } from './types-eligibility';
export { SOURCE_TIER_WEIGHTS, RECENCY_WEIGHTS, getRecencyWeight, EVIDENCE_MASS_NORMALIZATION, computeSourceDiversityScore, COST_ESTIMATES } from './types-scoring';
export { RelevantSource, AssessmentSourceAttribution, RELEVANT_SOURCES_BOUNDS, UncertaintyDisclosure, ReproducibilityBundle } from './types-sources';
export { DailyIntegritySnapshot, HardenedAssessmentResult } from './types-snapshot';
export { countRecentPackets, computeSourceDiversity, computeEvidenceMass, wouldUseFallback, getFallbackCountThisWeek, getHoursSinceLastAssessment } from './eligibility-metrics';
export { checkAssessmentEligibility, hasRecentOsint, batchCheckEligibility } from './eligibility-checker';
export { writeSkipRecord, getSkipRecords, countSkipsToday } from './skip-records';
export { buildSourceAttribution, formatSourcesForUI, validateAttribution } from './relevant-sources';
export { buildReproducibilityBundle, computeWorldModelHash, computeContextHash, validateBundle, formatBundleForLog } from './reproducibility';
export { getAssessmentMetrics, getProposalMetrics, getIngestionMetrics } from './integrity-metrics';
export { generateDailySnapshot, saveSnapshot, getRecentSnapshots, formatSnapshotForLog } from './integrity-snapshot';
export { PublicationStatus, PublicationDecision, PublishableAssessment, PublicationRules, AssessmentContext, decidePublicationStatus, setPublicationStatus, getPublishedAssessments, getInternalAssessments, getPublicationStats } from './publication-gate';
//# sourceMappingURL=index.d.ts.map