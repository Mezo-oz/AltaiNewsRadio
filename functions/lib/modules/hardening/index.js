"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkNarrativeProbabilityConsistency = exports.HARD_ABSTENTION_THRESHOLDS = exports.NEGATIVE_INDICATOR_TEMPLATES = exports.validateAssessmentOutcome = exports.logHardAbstention = exports.checkHardAbstention = exports.shouldAbstain = exports.formatNegativeIndicators = exports.getNegativeIndicatorsForMarket = exports.createAbstainedOutcome = exports.createAssessedOutcome = exports.setBaselineExpectation = exports.clearAllObservations = exports.exportSaturationAudit = exports.formatSaturationForAudit = exports.getAnomalousIndicators = exports.getSaturatedIndicators = exports.getMultipleIndicatorSaturation = exports.getIndicatorSaturation = exports.recordObservation = exports.registerSource = exports.listCanonicalSources = exports.isKnownSource = exports.getCanonicalSource = exports.requireCanonicalSource = exports.resolveSource = exports.NOISE_PATTERNS = exports.HUMANITARIAN_PATTERNS = exports.ECONOMIC_PATTERNS = exports.POLITICAL_PATTERNS = exports.MILITARY_PATTERNS = exports.filterSignals = exports.shouldProcessSignal = exports.classifySignal = exports.MODEL_INVARIANTS = exports.BLOCKED_MODELS = exports.APPROVED_SYNTHESIS_MODELS = exports.APPROVED_BELIEF_MODELS = exports.ModelEnforcementError = exports.logBeliefLayerUsage = exports.isSynthesisLayerModel = exports.isBeliefLayerModel = exports.requireSynthesisCapableModel = exports.requireBeliefLayerModel = exports.createPastDatedMarketResponse = exports.requireTemporalValidity = exports.isMarketTemporallyValid = exports.checkTemporalValidity = exports.runPostAssessmentHardeningChecks = exports.runPreAssessmentHardeningChecks = void 0;
exports.BAND_THRESHOLDS = exports.COVERAGE_WEIGHTS = exports.COVERAGE_CAPS = exports.clearBaselines = exports.getBaselineStats = exports.seedBaselines = exports.getCoverageBandDescription = exports.getCoverageTooltip = exports.generateCoverageSnapshot = exports.computeAbsoluteCoverageFallback = exports.computeFullCoverage = exports.computeRelativeCoverage = exports.computeCoverageScore = exports.REGION_CLUSTERS = exports.CONSISTENCY_RULES = exports.formatFlagsForAudit = exports.formatFlagsForDiscord = exports.summarizeFlags = exports.checkCrossMarketConsistency = exports.CLASSIFICATION_RULES = exports.getRelatedClasses = exports.isStabilityClass = exports.isConflictClass = exports.getMarketClassDisplayName = exports.classifyMarket = exports.assertLearningDisabled = exports.exportLearningScaffoldStatus = exports.getFutureLearningConfig = exports.applyCalibrationAdjustment = exports.updateSourceReliability = exports.updateIndicatorWeight = exports.computeLearningReadiness = exports.isLearningEnabled = exports.getDiffStatsSummary = exports.analyzeMarketVolatility = exports.createProbabilitySnapshot = exports.formatDiffTimeline = exports.formatDiffForDisplay = exports.getExtremeChanges = exports.getDiffsByTag = exports.getMarketDiffHistory = exports.storeDiffAuditRecord = exports.generateChangeReason = exports.computeSnapshotDiff = exports.formatConsistencyCheckSummary = exports.requireNarrativeProbabilityConsistency = void 0;
// ============================================================
// PIPELINE FUNCTIONS (from dedicated files)
// ============================================================
var run_pre_checks_1 = require("./run-pre-checks");
Object.defineProperty(exports, "runPreAssessmentHardeningChecks", { enumerable: true, get: function () { return run_pre_checks_1.runPreAssessmentHardeningChecks; } });
var run_post_checks_1 = require("./run-post-checks");
Object.defineProperty(exports, "runPostAssessmentHardeningChecks", { enumerable: true, get: function () { return run_post_checks_1.runPostAssessmentHardeningChecks; } });
// ============================================================
// 1. TEMPORAL REALITY GATE
// ============================================================
var temporal_validity_guard_1 = require("../temporal-validity-guard");
Object.defineProperty(exports, "checkTemporalValidity", { enumerable: true, get: function () { return temporal_validity_guard_1.checkTemporalValidity; } });
Object.defineProperty(exports, "isMarketTemporallyValid", { enumerable: true, get: function () { return temporal_validity_guard_1.isMarketTemporallyValid; } });
Object.defineProperty(exports, "requireTemporalValidity", { enumerable: true, get: function () { return temporal_validity_guard_1.requireTemporalValidity; } });
Object.defineProperty(exports, "createPastDatedMarketResponse", { enumerable: true, get: function () { return temporal_validity_guard_1.createPastDatedMarketResponse; } });
// ============================================================
// 2. MODEL ROLE ENFORCEMENT
// ============================================================
var belief_layer_model_enforcement_1 = require("../belief-layer-model-enforcement");
Object.defineProperty(exports, "requireBeliefLayerModel", { enumerable: true, get: function () { return belief_layer_model_enforcement_1.requireBeliefLayerModel; } });
Object.defineProperty(exports, "requireSynthesisCapableModel", { enumerable: true, get: function () { return belief_layer_model_enforcement_1.requireSynthesisCapableModel; } });
Object.defineProperty(exports, "isBeliefLayerModel", { enumerable: true, get: function () { return belief_layer_model_enforcement_1.isBeliefLayerModel; } });
Object.defineProperty(exports, "isSynthesisLayerModel", { enumerable: true, get: function () { return belief_layer_model_enforcement_1.isSynthesisLayerModel; } });
Object.defineProperty(exports, "logBeliefLayerUsage", { enumerable: true, get: function () { return belief_layer_model_enforcement_1.logBeliefLayerUsage; } });
Object.defineProperty(exports, "ModelEnforcementError", { enumerable: true, get: function () { return belief_layer_model_enforcement_1.ModelEnforcementError; } });
Object.defineProperty(exports, "APPROVED_BELIEF_MODELS", { enumerable: true, get: function () { return belief_layer_model_enforcement_1.APPROVED_BELIEF_MODELS; } });
Object.defineProperty(exports, "APPROVED_SYNTHESIS_MODELS", { enumerable: true, get: function () { return belief_layer_model_enforcement_1.APPROVED_SYNTHESIS_MODELS; } });
Object.defineProperty(exports, "BLOCKED_MODELS", { enumerable: true, get: function () { return belief_layer_model_enforcement_1.BLOCKED_MODELS; } });
Object.defineProperty(exports, "MODEL_INVARIANTS", { enumerable: true, get: function () { return belief_layer_model_enforcement_1.MODEL_INVARIANTS; } });
// ============================================================
// 3. DETERMINISTIC SIGNAL CLASSIFICATION
// ============================================================
var signal_classifier_1 = require("./signal-classifier");
Object.defineProperty(exports, "classifySignal", { enumerable: true, get: function () { return signal_classifier_1.classifySignal; } });
Object.defineProperty(exports, "shouldProcessSignal", { enumerable: true, get: function () { return signal_classifier_1.shouldProcessSignal; } });
Object.defineProperty(exports, "filterSignals", { enumerable: true, get: function () { return signal_classifier_1.filterSignals; } });
Object.defineProperty(exports, "MILITARY_PATTERNS", { enumerable: true, get: function () { return signal_classifier_1.MILITARY_PATTERNS; } });
Object.defineProperty(exports, "POLITICAL_PATTERNS", { enumerable: true, get: function () { return signal_classifier_1.POLITICAL_PATTERNS; } });
Object.defineProperty(exports, "ECONOMIC_PATTERNS", { enumerable: true, get: function () { return signal_classifier_1.ECONOMIC_PATTERNS; } });
Object.defineProperty(exports, "HUMANITARIAN_PATTERNS", { enumerable: true, get: function () { return signal_classifier_1.HUMANITARIAN_PATTERNS; } });
Object.defineProperty(exports, "NOISE_PATTERNS", { enumerable: true, get: function () { return signal_classifier_1.NOISE_PATTERNS; } });
// ============================================================
// 4. CANONICAL SOURCE IDENTITY
// ============================================================
var source_identity_1 = require("./source-identity");
Object.defineProperty(exports, "resolveSource", { enumerable: true, get: function () { return source_identity_1.resolveSource; } });
Object.defineProperty(exports, "requireCanonicalSource", { enumerable: true, get: function () { return source_identity_1.requireCanonicalSource; } });
Object.defineProperty(exports, "getCanonicalSource", { enumerable: true, get: function () { return source_identity_1.getCanonicalSource; } });
Object.defineProperty(exports, "isKnownSource", { enumerable: true, get: function () { return source_identity_1.isKnownSource; } });
Object.defineProperty(exports, "listCanonicalSources", { enumerable: true, get: function () { return source_identity_1.listCanonicalSources; } });
Object.defineProperty(exports, "registerSource", { enumerable: true, get: function () { return source_identity_1.registerSource; } });
// ============================================================
// 5. INDICATOR SATURATION TRACKING
// ============================================================
var indicator_saturation_1 = require("./indicator-saturation");
Object.defineProperty(exports, "recordObservation", { enumerable: true, get: function () { return indicator_saturation_1.recordObservation; } });
Object.defineProperty(exports, "getIndicatorSaturation", { enumerable: true, get: function () { return indicator_saturation_1.getIndicatorSaturation; } });
Object.defineProperty(exports, "getMultipleIndicatorSaturation", { enumerable: true, get: function () { return indicator_saturation_1.getMultipleIndicatorSaturation; } });
Object.defineProperty(exports, "getSaturatedIndicators", { enumerable: true, get: function () { return indicator_saturation_1.getSaturatedIndicators; } });
Object.defineProperty(exports, "getAnomalousIndicators", { enumerable: true, get: function () { return indicator_saturation_1.getAnomalousIndicators; } });
Object.defineProperty(exports, "formatSaturationForAudit", { enumerable: true, get: function () { return indicator_saturation_1.formatSaturationForAudit; } });
Object.defineProperty(exports, "exportSaturationAudit", { enumerable: true, get: function () { return indicator_saturation_1.exportSaturationAudit; } });
Object.defineProperty(exports, "clearAllObservations", { enumerable: true, get: function () { return indicator_saturation_1.clearAllObservations; } });
Object.defineProperty(exports, "setBaselineExpectation", { enumerable: true, get: function () { return indicator_saturation_1.setBaselineExpectation; } });
// ============================================================
// 6. ASSESSMENT OUTCOME (with Negative Indicators & Abstention)
// ============================================================
var assessment_outcome_1 = require("./assessment-outcome");
Object.defineProperty(exports, "createAssessedOutcome", { enumerable: true, get: function () { return assessment_outcome_1.createAssessedOutcome; } });
Object.defineProperty(exports, "createAbstainedOutcome", { enumerable: true, get: function () { return assessment_outcome_1.createAbstainedOutcome; } });
Object.defineProperty(exports, "getNegativeIndicatorsForMarket", { enumerable: true, get: function () { return assessment_outcome_1.getNegativeIndicatorsForMarket; } });
Object.defineProperty(exports, "formatNegativeIndicators", { enumerable: true, get: function () { return assessment_outcome_1.formatNegativeIndicators; } });
Object.defineProperty(exports, "shouldAbstain", { enumerable: true, get: function () { return assessment_outcome_1.shouldAbstain; } });
Object.defineProperty(exports, "checkHardAbstention", { enumerable: true, get: function () { return assessment_outcome_1.checkHardAbstention; } });
Object.defineProperty(exports, "logHardAbstention", { enumerable: true, get: function () { return assessment_outcome_1.logHardAbstention; } });
Object.defineProperty(exports, "validateAssessmentOutcome", { enumerable: true, get: function () { return assessment_outcome_1.validateAssessmentOutcome; } });
Object.defineProperty(exports, "NEGATIVE_INDICATOR_TEMPLATES", { enumerable: true, get: function () { return assessment_outcome_1.NEGATIVE_INDICATOR_TEMPLATES; } });
Object.defineProperty(exports, "HARD_ABSTENTION_THRESHOLDS", { enumerable: true, get: function () { return assessment_outcome_1.HARD_ABSTENTION_THRESHOLDS; } });
// ============================================================
// 7. NARRATIVE ↔ PROBABILITY CONSISTENCY
// ============================================================
var narrative_consistency_1 = require("./narrative-consistency");
Object.defineProperty(exports, "checkNarrativeProbabilityConsistency", { enumerable: true, get: function () { return narrative_consistency_1.checkNarrativeProbabilityConsistency; } });
Object.defineProperty(exports, "requireNarrativeProbabilityConsistency", { enumerable: true, get: function () { return narrative_consistency_1.requireNarrativeProbabilityConsistency; } });
Object.defineProperty(exports, "formatConsistencyCheckSummary", { enumerable: true, get: function () { return narrative_consistency_1.formatConsistencyCheckSummary; } });
// ============================================================
// 8. PROBABILITY SNAPSHOT DIFFING
// ============================================================
var snapshot_diffing_1 = require("./snapshot-diffing");
Object.defineProperty(exports, "computeSnapshotDiff", { enumerable: true, get: function () { return snapshot_diffing_1.computeSnapshotDiff; } });
Object.defineProperty(exports, "generateChangeReason", { enumerable: true, get: function () { return snapshot_diffing_1.generateChangeReason; } });
Object.defineProperty(exports, "storeDiffAuditRecord", { enumerable: true, get: function () { return snapshot_diffing_1.storeDiffAuditRecord; } });
Object.defineProperty(exports, "getMarketDiffHistory", { enumerable: true, get: function () { return snapshot_diffing_1.getMarketDiffHistory; } });
Object.defineProperty(exports, "getDiffsByTag", { enumerable: true, get: function () { return snapshot_diffing_1.getDiffsByTag; } });
Object.defineProperty(exports, "getExtremeChanges", { enumerable: true, get: function () { return snapshot_diffing_1.getExtremeChanges; } });
Object.defineProperty(exports, "formatDiffForDisplay", { enumerable: true, get: function () { return snapshot_diffing_1.formatDiffForDisplay; } });
Object.defineProperty(exports, "formatDiffTimeline", { enumerable: true, get: function () { return snapshot_diffing_1.formatDiffTimeline; } });
Object.defineProperty(exports, "createProbabilitySnapshot", { enumerable: true, get: function () { return snapshot_diffing_1.createProbabilitySnapshot; } });
Object.defineProperty(exports, "analyzeMarketVolatility", { enumerable: true, get: function () { return snapshot_diffing_1.analyzeMarketVolatility; } });
Object.defineProperty(exports, "getDiffStatsSummary", { enumerable: true, get: function () { return snapshot_diffing_1.getDiffStatsSummary; } });
// ============================================================
// 9. LEARNING SCAFFOLD (Metadata Only - ALWAYS DISABLED)
// ============================================================
var learning_scaffold_1 = require("./learning-scaffold");
Object.defineProperty(exports, "isLearningEnabled", { enumerable: true, get: function () { return learning_scaffold_1.isLearningEnabled; } });
Object.defineProperty(exports, "computeLearningReadiness", { enumerable: true, get: function () { return learning_scaffold_1.computeLearningReadiness; } });
Object.defineProperty(exports, "updateIndicatorWeight", { enumerable: true, get: function () { return learning_scaffold_1.updateIndicatorWeight; } });
Object.defineProperty(exports, "updateSourceReliability", { enumerable: true, get: function () { return learning_scaffold_1.updateSourceReliability; } });
Object.defineProperty(exports, "applyCalibrationAdjustment", { enumerable: true, get: function () { return learning_scaffold_1.applyCalibrationAdjustment; } });
Object.defineProperty(exports, "getFutureLearningConfig", { enumerable: true, get: function () { return learning_scaffold_1.getFutureLearningConfig; } });
Object.defineProperty(exports, "exportLearningScaffoldStatus", { enumerable: true, get: function () { return learning_scaffold_1.exportLearningScaffoldStatus; } });
Object.defineProperty(exports, "assertLearningDisabled", { enumerable: true, get: function () { return learning_scaffold_1.assertLearningDisabled; } });
// ============================================================
// 10. MARKET ONTOLOGY & CLASSIFICATION
// ============================================================
var market_ontology_1 = require("./market-ontology");
Object.defineProperty(exports, "classifyMarket", { enumerable: true, get: function () { return market_ontology_1.classifyMarket; } });
Object.defineProperty(exports, "getMarketClassDisplayName", { enumerable: true, get: function () { return market_ontology_1.getMarketClassDisplayName; } });
Object.defineProperty(exports, "isConflictClass", { enumerable: true, get: function () { return market_ontology_1.isConflictClass; } });
Object.defineProperty(exports, "isStabilityClass", { enumerable: true, get: function () { return market_ontology_1.isStabilityClass; } });
Object.defineProperty(exports, "getRelatedClasses", { enumerable: true, get: function () { return market_ontology_1.getRelatedClasses; } });
Object.defineProperty(exports, "CLASSIFICATION_RULES", { enumerable: true, get: function () { return market_ontology_1.CLASSIFICATION_RULES; } });
// Note: MarketClass is exported from ./types to avoid duplication
// ============================================================
// 11. CROSS-MARKET CONSISTENCY (Audit Only)
// ============================================================
var cross_market_consistency_1 = require("./cross-market-consistency");
Object.defineProperty(exports, "checkCrossMarketConsistency", { enumerable: true, get: function () { return cross_market_consistency_1.checkCrossMarketConsistency; } });
Object.defineProperty(exports, "summarizeFlags", { enumerable: true, get: function () { return cross_market_consistency_1.summarizeFlags; } });
Object.defineProperty(exports, "formatFlagsForDiscord", { enumerable: true, get: function () { return cross_market_consistency_1.formatFlagsForDiscord; } });
Object.defineProperty(exports, "formatFlagsForAudit", { enumerable: true, get: function () { return cross_market_consistency_1.formatFlagsForAudit; } });
Object.defineProperty(exports, "CONSISTENCY_RULES", { enumerable: true, get: function () { return cross_market_consistency_1.CONSISTENCY_RULES; } });
Object.defineProperty(exports, "REGION_CLUSTERS", { enumerable: true, get: function () { return cross_market_consistency_1.REGION_CLUSTERS; } });
// ============================================================
// 12. RELATIVE COVERAGE (Presentation Layer)
// ============================================================
var relative_coverage_1 = require("./relative-coverage");
Object.defineProperty(exports, "computeCoverageScore", { enumerable: true, get: function () { return relative_coverage_1.computeCoverageScore; } });
Object.defineProperty(exports, "computeRelativeCoverage", { enumerable: true, get: function () { return relative_coverage_1.computeRelativeCoverage; } });
Object.defineProperty(exports, "computeFullCoverage", { enumerable: true, get: function () { return relative_coverage_1.computeFullCoverage; } });
Object.defineProperty(exports, "computeAbsoluteCoverageFallback", { enumerable: true, get: function () { return relative_coverage_1.computeAbsoluteCoverageFallback; } });
Object.defineProperty(exports, "generateCoverageSnapshot", { enumerable: true, get: function () { return relative_coverage_1.generateCoverageSnapshot; } });
Object.defineProperty(exports, "getCoverageTooltip", { enumerable: true, get: function () { return relative_coverage_1.getCoverageTooltip; } });
Object.defineProperty(exports, "getCoverageBandDescription", { enumerable: true, get: function () { return relative_coverage_1.getCoverageBandDescription; } });
Object.defineProperty(exports, "seedBaselines", { enumerable: true, get: function () { return relative_coverage_1.seedBaselines; } });
Object.defineProperty(exports, "getBaselineStats", { enumerable: true, get: function () { return relative_coverage_1.getBaselineStats; } });
Object.defineProperty(exports, "clearBaselines", { enumerable: true, get: function () { return relative_coverage_1.clearBaselines; } });
Object.defineProperty(exports, "COVERAGE_CAPS", { enumerable: true, get: function () { return relative_coverage_1.COVERAGE_CAPS; } });
Object.defineProperty(exports, "COVERAGE_WEIGHTS", { enumerable: true, get: function () { return relative_coverage_1.COVERAGE_WEIGHTS; } });
Object.defineProperty(exports, "BAND_THRESHOLDS", { enumerable: true, get: function () { return relative_coverage_1.BAND_THRESHOLDS; } });
//# sourceMappingURL=index.js.map