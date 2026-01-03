/**
 * AIE V1 Hardening Module Index
 *
 * PURE BARREL FILE - Re-exports only, NO logic.
 *
 * This module provides all hardening features for the V1 launch.
 * All features are designed to:
 * - Fail closed
 * - Log explicitly
 * - Be reversible
 * - NOT add learning or ML
 *
 * STABILITY NOTE:
 * - This file ONLY contains re-exports
 * - NO functions are defined here
 * - NO imports from sibling modules for logic
 * - Pipeline functions are in run-pre-checks.ts and run-post-checks.ts
 *
 * @version 1.2
 */
export type { MarketClass, HardeningCheckResult, PostAssessmentCheckResult, EvidenceQuality, EvidenceStats as EvidenceStatsType, MarketInput, SignalPacketMinimal } from './types';
export { runPreAssessmentHardeningChecks } from './run-pre-checks';
export { runPostAssessmentHardeningChecks } from './run-post-checks';
export { checkTemporalValidity, isMarketTemporallyValid, requireTemporalValidity, createPastDatedMarketResponse } from '../temporal-validity-guard';
export type { TemporalGuardStatus, TemporalGuardResult } from '../temporal-validity-guard';
export { requireBeliefLayerModel, requireSynthesisCapableModel, isBeliefLayerModel, isSynthesisLayerModel, logBeliefLayerUsage, ModelEnforcementError, APPROVED_BELIEF_MODELS, APPROVED_SYNTHESIS_MODELS, BLOCKED_MODELS, MODEL_INVARIANTS } from '../belief-layer-model-enforcement';
export type { ModelTier, ModelConfig } from '../belief-layer-model-enforcement';
export { classifySignal, shouldProcessSignal, filterSignals, MILITARY_PATTERNS, POLITICAL_PATTERNS, ECONOMIC_PATTERNS, HUMANITARIAN_PATTERNS, NOISE_PATTERNS } from './signal-classifier';
export type { SignalRelevance, SignalDomain, SignalClassification, DiscardReasonCode, SignalPacket } from './signal-classifier';
export { resolveSource, requireCanonicalSource, getCanonicalSource, isKnownSource, listCanonicalSources, registerSource } from './source-identity';
export type { CanonicalSource, SourceResolutionResult, SourceType, SourceErrorCode } from './source-identity';
export { recordObservation, getIndicatorSaturation, getMultipleIndicatorSaturation, getSaturatedIndicators, getAnomalousIndicators, formatSaturationForAudit, exportSaturationAudit, clearAllObservations, setBaselineExpectation } from './indicator-saturation';
export type { IndicatorObservation, IndicatorSaturationMetadata, SaturationLevel } from './indicator-saturation';
export { createAssessedOutcome, createAbstainedOutcome, getNegativeIndicatorsForMarket, formatNegativeIndicators, shouldAbstain, checkHardAbstention, logHardAbstention, validateAssessmentOutcome, NEGATIVE_INDICATOR_TEMPLATES, HARD_ABSTENTION_THRESHOLDS } from './assessment-outcome';
export type { AssessmentStatus, AssessmentOutcome, NegativeIndicator, AbstentionReason, EvidenceStats, HardAbstentionResult } from './assessment-outcome';
export { checkNarrativeProbabilityConsistency, requireNarrativeProbabilityConsistency, formatConsistencyCheckSummary } from './narrative-consistency';
export type { ConsistencyStatus, ConsistencyCheckResult, LanguageSignal } from './narrative-consistency';
export { computeSnapshotDiff, generateChangeReason, storeDiffAuditRecord, getMarketDiffHistory, getDiffsByTag, getExtremeChanges, formatDiffForDisplay, formatDiffTimeline, createProbabilitySnapshot, analyzeMarketVolatility, getDiffStatsSummary } from './snapshot-diffing';
export type { ProbabilitySnapshot, SnapshotDiff, DiffAuditRecord } from './snapshot-diffing';
export { isLearningEnabled, computeLearningReadiness, updateIndicatorWeight, updateSourceReliability, applyCalibrationAdjustment, getFutureLearningConfig, exportLearningScaffoldStatus, assertLearningDisabled } from './learning-scaffold';
export type { LearningMetadata, LearningReadinessFactor, FutureLearningConfig } from './learning-scaffold';
export { classifyMarket, getMarketClassDisplayName, isConflictClass, isStabilityClass, getRelatedClasses, CLASSIFICATION_RULES } from './market-ontology';
export type { MarketClassification } from './market-ontology';
export { checkCrossMarketConsistency, summarizeFlags, formatFlagsForDiscord, formatFlagsForAudit, CONSISTENCY_RULES, REGION_CLUSTERS } from './cross-market-consistency';
export type { ConsistencySeverity, ConsistencyFlag, MarketForConsistencyCheck, ConsistencyCheckResult as CrossMarketConsistencyResult } from './cross-market-consistency';
export { computeCoverageScore, computeRelativeCoverage, computeFullCoverage, computeAbsoluteCoverageFallback, generateCoverageSnapshot, getCoverageTooltip, getCoverageBandDescription, seedBaselines, getBaselineStats, clearBaselines, COVERAGE_CAPS, COVERAGE_WEIGHTS, BAND_THRESHOLDS } from './relative-coverage';
export type { CoverageBand, CoverageInput, RelativeCoverageResult, CoverageSnapshot } from './relative-coverage';
//# sourceMappingURL=index.d.ts.map