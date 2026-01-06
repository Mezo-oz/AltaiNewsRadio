/**
 * ASSESSMENT HARDENING MODULE
 * 
 * @version 1.0.0
 */

// Types - Eligibility
export {
  EligibilityMetrics,
  EligibilityCheckResult,
  EligibilitySkipReason,
  MarketAssessmentPolicy,
  AssessmentSkipRecord,
  DEFAULT_ASSESSMENT_POLICY,
  ELIGIBILITY_THRESHOLDS,
  getFallbackCountKey,
  getFallbackCountPath
} from './types-eligibility';

// Types - Scoring
export {
  SOURCE_TIER_WEIGHTS,
  RECENCY_WEIGHTS,
  getRecencyWeight,
  EVIDENCE_MASS_NORMALIZATION,
  computeSourceDiversityScore,
  COST_ESTIMATES
} from './types-scoring';

// Types - Sources
export {
  RelevantSource,
  AssessmentSourceAttribution,
  RELEVANT_SOURCES_BOUNDS,
  UncertaintyDisclosure,
  ReproducibilityBundle
} from './types-sources';

// Types - Snapshot
export {
  DailyIntegritySnapshot,
  HardenedAssessmentResult
} from './types-snapshot';

// Eligibility Metrics
export {
  countRecentPackets,
  computeSourceDiversity,
  computeEvidenceMass,
  wouldUseFallback,
  getFallbackCountThisWeek,
  getHoursSinceLastAssessment
} from './eligibility-metrics';

// Eligibility Checker
export {
  checkAssessmentEligibility,
  hasRecentOsint,
  batchCheckEligibility
} from './eligibility-checker';

// Skip Records
export {
  writeSkipRecord,
  getSkipRecords,
  countSkipsToday
} from './skip-records';

// Relevant Sources
export {
  buildSourceAttribution,
  formatSourcesForUI,
  validateAttribution
} from './relevant-sources';

// Reproducibility
export {
  buildReproducibilityBundle,
  computeWorldModelHash,
  computeContextHash,
  validateBundle,
  formatBundleForLog
} from './reproducibility';

// Integrity Metrics
export {
  getAssessmentMetrics,
  getProposalMetrics,
  getIngestionMetrics
} from './integrity-metrics';

// Integrity Snapshot
export {
  generateDailySnapshot,
  saveSnapshot,
  getRecentSnapshots,
  formatSnapshotForLog
} from './integrity-snapshot';

// FIX #7: Publication Gate
export {
  PublicationStatus,
  PublicationDecision,
  PublishableAssessment,
  PublicationRules,
  AssessmentContext,
  decidePublicationStatus,
  setPublicationStatus,
  getPublishedAssessments,
  getInternalAssessments,
  getPublicationStats
} from './publication-gate';
