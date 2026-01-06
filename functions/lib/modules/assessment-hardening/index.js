"use strict";
/**
 * ASSESSMENT HARDENING MODULE
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPublicationStats = exports.getInternalAssessments = exports.getPublishedAssessments = exports.setPublicationStatus = exports.decidePublicationStatus = exports.formatSnapshotForLog = exports.getRecentSnapshots = exports.saveSnapshot = exports.generateDailySnapshot = exports.getIngestionMetrics = exports.getProposalMetrics = exports.getAssessmentMetrics = exports.formatBundleForLog = exports.validateBundle = exports.computeContextHash = exports.computeWorldModelHash = exports.buildReproducibilityBundle = exports.validateAttribution = exports.formatSourcesForUI = exports.buildSourceAttribution = exports.countSkipsToday = exports.getSkipRecords = exports.writeSkipRecord = exports.batchCheckEligibility = exports.hasRecentOsint = exports.checkAssessmentEligibility = exports.getHoursSinceLastAssessment = exports.getFallbackCountThisWeek = exports.wouldUseFallback = exports.computeEvidenceMass = exports.computeSourceDiversity = exports.countRecentPackets = exports.RELEVANT_SOURCES_BOUNDS = exports.COST_ESTIMATES = exports.computeSourceDiversityScore = exports.EVIDENCE_MASS_NORMALIZATION = exports.getRecencyWeight = exports.RECENCY_WEIGHTS = exports.SOURCE_TIER_WEIGHTS = exports.getFallbackCountPath = exports.getFallbackCountKey = exports.ELIGIBILITY_THRESHOLDS = exports.DEFAULT_ASSESSMENT_POLICY = void 0;
// Types - Eligibility
var types_eligibility_1 = require("./types-eligibility");
Object.defineProperty(exports, "DEFAULT_ASSESSMENT_POLICY", { enumerable: true, get: function () { return types_eligibility_1.DEFAULT_ASSESSMENT_POLICY; } });
Object.defineProperty(exports, "ELIGIBILITY_THRESHOLDS", { enumerable: true, get: function () { return types_eligibility_1.ELIGIBILITY_THRESHOLDS; } });
Object.defineProperty(exports, "getFallbackCountKey", { enumerable: true, get: function () { return types_eligibility_1.getFallbackCountKey; } });
Object.defineProperty(exports, "getFallbackCountPath", { enumerable: true, get: function () { return types_eligibility_1.getFallbackCountPath; } });
// Types - Scoring
var types_scoring_1 = require("./types-scoring");
Object.defineProperty(exports, "SOURCE_TIER_WEIGHTS", { enumerable: true, get: function () { return types_scoring_1.SOURCE_TIER_WEIGHTS; } });
Object.defineProperty(exports, "RECENCY_WEIGHTS", { enumerable: true, get: function () { return types_scoring_1.RECENCY_WEIGHTS; } });
Object.defineProperty(exports, "getRecencyWeight", { enumerable: true, get: function () { return types_scoring_1.getRecencyWeight; } });
Object.defineProperty(exports, "EVIDENCE_MASS_NORMALIZATION", { enumerable: true, get: function () { return types_scoring_1.EVIDENCE_MASS_NORMALIZATION; } });
Object.defineProperty(exports, "computeSourceDiversityScore", { enumerable: true, get: function () { return types_scoring_1.computeSourceDiversityScore; } });
Object.defineProperty(exports, "COST_ESTIMATES", { enumerable: true, get: function () { return types_scoring_1.COST_ESTIMATES; } });
// Types - Sources
var types_sources_1 = require("./types-sources");
Object.defineProperty(exports, "RELEVANT_SOURCES_BOUNDS", { enumerable: true, get: function () { return types_sources_1.RELEVANT_SOURCES_BOUNDS; } });
// Eligibility Metrics
var eligibility_metrics_1 = require("./eligibility-metrics");
Object.defineProperty(exports, "countRecentPackets", { enumerable: true, get: function () { return eligibility_metrics_1.countRecentPackets; } });
Object.defineProperty(exports, "computeSourceDiversity", { enumerable: true, get: function () { return eligibility_metrics_1.computeSourceDiversity; } });
Object.defineProperty(exports, "computeEvidenceMass", { enumerable: true, get: function () { return eligibility_metrics_1.computeEvidenceMass; } });
Object.defineProperty(exports, "wouldUseFallback", { enumerable: true, get: function () { return eligibility_metrics_1.wouldUseFallback; } });
Object.defineProperty(exports, "getFallbackCountThisWeek", { enumerable: true, get: function () { return eligibility_metrics_1.getFallbackCountThisWeek; } });
Object.defineProperty(exports, "getHoursSinceLastAssessment", { enumerable: true, get: function () { return eligibility_metrics_1.getHoursSinceLastAssessment; } });
// Eligibility Checker
var eligibility_checker_1 = require("./eligibility-checker");
Object.defineProperty(exports, "checkAssessmentEligibility", { enumerable: true, get: function () { return eligibility_checker_1.checkAssessmentEligibility; } });
Object.defineProperty(exports, "hasRecentOsint", { enumerable: true, get: function () { return eligibility_checker_1.hasRecentOsint; } });
Object.defineProperty(exports, "batchCheckEligibility", { enumerable: true, get: function () { return eligibility_checker_1.batchCheckEligibility; } });
// Skip Records
var skip_records_1 = require("./skip-records");
Object.defineProperty(exports, "writeSkipRecord", { enumerable: true, get: function () { return skip_records_1.writeSkipRecord; } });
Object.defineProperty(exports, "getSkipRecords", { enumerable: true, get: function () { return skip_records_1.getSkipRecords; } });
Object.defineProperty(exports, "countSkipsToday", { enumerable: true, get: function () { return skip_records_1.countSkipsToday; } });
// Relevant Sources
var relevant_sources_1 = require("./relevant-sources");
Object.defineProperty(exports, "buildSourceAttribution", { enumerable: true, get: function () { return relevant_sources_1.buildSourceAttribution; } });
Object.defineProperty(exports, "formatSourcesForUI", { enumerable: true, get: function () { return relevant_sources_1.formatSourcesForUI; } });
Object.defineProperty(exports, "validateAttribution", { enumerable: true, get: function () { return relevant_sources_1.validateAttribution; } });
// Reproducibility
var reproducibility_1 = require("./reproducibility");
Object.defineProperty(exports, "buildReproducibilityBundle", { enumerable: true, get: function () { return reproducibility_1.buildReproducibilityBundle; } });
Object.defineProperty(exports, "computeWorldModelHash", { enumerable: true, get: function () { return reproducibility_1.computeWorldModelHash; } });
Object.defineProperty(exports, "computeContextHash", { enumerable: true, get: function () { return reproducibility_1.computeContextHash; } });
Object.defineProperty(exports, "validateBundle", { enumerable: true, get: function () { return reproducibility_1.validateBundle; } });
Object.defineProperty(exports, "formatBundleForLog", { enumerable: true, get: function () { return reproducibility_1.formatBundleForLog; } });
// Integrity Metrics
var integrity_metrics_1 = require("./integrity-metrics");
Object.defineProperty(exports, "getAssessmentMetrics", { enumerable: true, get: function () { return integrity_metrics_1.getAssessmentMetrics; } });
Object.defineProperty(exports, "getProposalMetrics", { enumerable: true, get: function () { return integrity_metrics_1.getProposalMetrics; } });
Object.defineProperty(exports, "getIngestionMetrics", { enumerable: true, get: function () { return integrity_metrics_1.getIngestionMetrics; } });
// Integrity Snapshot
var integrity_snapshot_1 = require("./integrity-snapshot");
Object.defineProperty(exports, "generateDailySnapshot", { enumerable: true, get: function () { return integrity_snapshot_1.generateDailySnapshot; } });
Object.defineProperty(exports, "saveSnapshot", { enumerable: true, get: function () { return integrity_snapshot_1.saveSnapshot; } });
Object.defineProperty(exports, "getRecentSnapshots", { enumerable: true, get: function () { return integrity_snapshot_1.getRecentSnapshots; } });
Object.defineProperty(exports, "formatSnapshotForLog", { enumerable: true, get: function () { return integrity_snapshot_1.formatSnapshotForLog; } });
// FIX #7: Publication Gate
var publication_gate_1 = require("./publication-gate");
Object.defineProperty(exports, "decidePublicationStatus", { enumerable: true, get: function () { return publication_gate_1.decidePublicationStatus; } });
Object.defineProperty(exports, "setPublicationStatus", { enumerable: true, get: function () { return publication_gate_1.setPublicationStatus; } });
Object.defineProperty(exports, "getPublishedAssessments", { enumerable: true, get: function () { return publication_gate_1.getPublishedAssessments; } });
Object.defineProperty(exports, "getInternalAssessments", { enumerable: true, get: function () { return publication_gate_1.getInternalAssessments; } });
Object.defineProperty(exports, "getPublicationStats", { enumerable: true, get: function () { return publication_gate_1.getPublicationStats; } });
//# sourceMappingURL=index.js.map