"use strict";
/**
 * QUALITY MODULE - Barrel Export
 *
 * This module handles:
 * - Calibration tracking (read-only)
 * - Capability snapshots
 * - Gated extension framework
 * - Scheduled quality reports
 *
 * Enhancements:
 * - (A) Weekly/monthly rollups for long-term calibration tracking
 * - (B) Weekly snapshots for defensible stableWeeks computation
 * - (C) Extension gate audit for transparency
 *
 * IMPORTANT: This module is READ-ONLY.
 * It measures and gates, but does NOT modify probability output.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.triggerQualityReport = exports.getForecastCapabilities = exports.getCalibrationReport = exports.scheduledWeeklyQualityReport = exports.getExtensionSkipSummary = exports.loadExtensionSkipRecords = exports.recordAllSkippedExtensions = exports.getExtensionRequirements = exports.getExtensionStatusSummary = exports.isExtensionEnabled = exports.getDisabledExtensions = exports.getEnabledExtensions = exports.getExtensionsByKind = exports.getExtensionById = exports.getAllExtensions = exports.runExtensions = exports.loadExtensionResult = exports.loadExtensionResults = exports.storeExtensionResult = exports.NeuralFlagsExtension = exports.SmoothingExtension = exports.SimulationBoundsExtension = exports.RegimeDetectionExtension = exports.BaseExtension = exports.getFeatureRequirements = exports.getCapabilityStatus = exports.isFeatureEnabled = exports.loadLatestCapabilities = exports.storeCapabilities = exports.computeCapabilities = exports.countStableWeeksFromSnapshots = exports.loadWeeklySnapshots = exports.computeAndStoreWeeklySnapshots = exports.MIN_WEEKLY_SAMPLE = exports.getMonthString = exports.getISOWeekString = exports.loadMonthlyRollup = exports.loadWeeklyRollup = exports.storeCalibrationRollups = exports.assessCalibrationQuality = exports.hasMinimumSamples = exports.getRegionsWithScores = exports.loadLatestCalibration = exports.storeCalibrationReport = exports.computeCalibrationFromBrierScores = exports.FEATURE_THRESHOLDS = exports.DEFAULT_THRESHOLDS = exports.isExtensionResult = exports.isForecastCapabilitiesV1 = exports.isCalibrationReportV1 = void 0;
exports.getQualityReportHistory = void 0;
var types_1 = require("./types");
Object.defineProperty(exports, "isCalibrationReportV1", { enumerable: true, get: function () { return types_1.isCalibrationReportV1; } });
Object.defineProperty(exports, "isForecastCapabilitiesV1", { enumerable: true, get: function () { return types_1.isForecastCapabilitiesV1; } });
Object.defineProperty(exports, "isExtensionResult", { enumerable: true, get: function () { return types_1.isExtensionResult; } });
Object.defineProperty(exports, "DEFAULT_THRESHOLDS", { enumerable: true, get: function () { return types_1.DEFAULT_THRESHOLDS; } });
Object.defineProperty(exports, "FEATURE_THRESHOLDS", { enumerable: true, get: function () { return types_1.FEATURE_THRESHOLDS; } });
// ============================================================
// CALIBRATION
// ============================================================
var calibration_1 = require("./calibration");
Object.defineProperty(exports, "computeCalibrationFromBrierScores", { enumerable: true, get: function () { return calibration_1.computeCalibrationFromBrierScores; } });
Object.defineProperty(exports, "storeCalibrationReport", { enumerable: true, get: function () { return calibration_1.storeCalibrationReport; } });
Object.defineProperty(exports, "loadLatestCalibration", { enumerable: true, get: function () { return calibration_1.loadLatestCalibration; } });
Object.defineProperty(exports, "getRegionsWithScores", { enumerable: true, get: function () { return calibration_1.getRegionsWithScores; } });
Object.defineProperty(exports, "hasMinimumSamples", { enumerable: true, get: function () { return calibration_1.hasMinimumSamples; } });
Object.defineProperty(exports, "assessCalibrationQuality", { enumerable: true, get: function () { return calibration_1.assessCalibrationQuality; } });
// (A) Rollups
Object.defineProperty(exports, "storeCalibrationRollups", { enumerable: true, get: function () { return calibration_1.storeCalibrationRollups; } });
Object.defineProperty(exports, "loadWeeklyRollup", { enumerable: true, get: function () { return calibration_1.loadWeeklyRollup; } });
Object.defineProperty(exports, "loadMonthlyRollup", { enumerable: true, get: function () { return calibration_1.loadMonthlyRollup; } });
Object.defineProperty(exports, "getISOWeekString", { enumerable: true, get: function () { return calibration_1.getISOWeekString; } });
Object.defineProperty(exports, "getMonthString", { enumerable: true, get: function () { return calibration_1.getMonthString; } });
// (B) Weekly snapshots
Object.defineProperty(exports, "MIN_WEEKLY_SAMPLE", { enumerable: true, get: function () { return calibration_1.MIN_WEEKLY_SAMPLE; } });
Object.defineProperty(exports, "computeAndStoreWeeklySnapshots", { enumerable: true, get: function () { return calibration_1.computeAndStoreWeeklySnapshots; } });
Object.defineProperty(exports, "loadWeeklySnapshots", { enumerable: true, get: function () { return calibration_1.loadWeeklySnapshots; } });
Object.defineProperty(exports, "countStableWeeksFromSnapshots", { enumerable: true, get: function () { return calibration_1.countStableWeeksFromSnapshots; } });
// ============================================================
// CAPABILITY
// ============================================================
var capability_1 = require("./capability");
Object.defineProperty(exports, "computeCapabilities", { enumerable: true, get: function () { return capability_1.computeCapabilities; } });
Object.defineProperty(exports, "storeCapabilities", { enumerable: true, get: function () { return capability_1.storeCapabilities; } });
Object.defineProperty(exports, "loadLatestCapabilities", { enumerable: true, get: function () { return capability_1.loadLatestCapabilities; } });
Object.defineProperty(exports, "isFeatureEnabled", { enumerable: true, get: function () { return capability_1.isFeatureEnabled; } });
Object.defineProperty(exports, "getCapabilityStatus", { enumerable: true, get: function () { return capability_1.getCapabilityStatus; } });
Object.defineProperty(exports, "getFeatureRequirements", { enumerable: true, get: function () { return capability_1.getFeatureRequirements; } });
// ============================================================
// EXTENSIONS
// ============================================================
var extensions_1 = require("./extensions");
Object.defineProperty(exports, "BaseExtension", { enumerable: true, get: function () { return extensions_1.BaseExtension; } });
Object.defineProperty(exports, "RegimeDetectionExtension", { enumerable: true, get: function () { return extensions_1.RegimeDetectionExtension; } });
Object.defineProperty(exports, "SimulationBoundsExtension", { enumerable: true, get: function () { return extensions_1.SimulationBoundsExtension; } });
Object.defineProperty(exports, "SmoothingExtension", { enumerable: true, get: function () { return extensions_1.SmoothingExtension; } });
Object.defineProperty(exports, "NeuralFlagsExtension", { enumerable: true, get: function () { return extensions_1.NeuralFlagsExtension; } });
Object.defineProperty(exports, "storeExtensionResult", { enumerable: true, get: function () { return extensions_1.storeExtensionResult; } });
Object.defineProperty(exports, "loadExtensionResults", { enumerable: true, get: function () { return extensions_1.loadExtensionResults; } });
Object.defineProperty(exports, "loadExtensionResult", { enumerable: true, get: function () { return extensions_1.loadExtensionResult; } });
Object.defineProperty(exports, "runExtensions", { enumerable: true, get: function () { return extensions_1.runExtensions; } });
// ============================================================
// EXTENSION REGISTRY
// ============================================================
var extension_registry_1 = require("./extension-registry");
Object.defineProperty(exports, "getAllExtensions", { enumerable: true, get: function () { return extension_registry_1.getAllExtensions; } });
Object.defineProperty(exports, "getExtensionById", { enumerable: true, get: function () { return extension_registry_1.getExtensionById; } });
Object.defineProperty(exports, "getExtensionsByKind", { enumerable: true, get: function () { return extension_registry_1.getExtensionsByKind; } });
Object.defineProperty(exports, "getEnabledExtensions", { enumerable: true, get: function () { return extension_registry_1.getEnabledExtensions; } });
Object.defineProperty(exports, "getDisabledExtensions", { enumerable: true, get: function () { return extension_registry_1.getDisabledExtensions; } });
Object.defineProperty(exports, "isExtensionEnabled", { enumerable: true, get: function () { return extension_registry_1.isExtensionEnabled; } });
Object.defineProperty(exports, "getExtensionStatusSummary", { enumerable: true, get: function () { return extension_registry_1.getExtensionStatusSummary; } });
Object.defineProperty(exports, "getExtensionRequirements", { enumerable: true, get: function () { return extension_registry_1.getExtensionRequirements; } });
// (C) Extension gate audit
Object.defineProperty(exports, "recordAllSkippedExtensions", { enumerable: true, get: function () { return extension_registry_1.recordAllSkippedExtensions; } });
Object.defineProperty(exports, "loadExtensionSkipRecords", { enumerable: true, get: function () { return extension_registry_1.loadExtensionSkipRecords; } });
Object.defineProperty(exports, "getExtensionSkipSummary", { enumerable: true, get: function () { return extension_registry_1.getExtensionSkipSummary; } });
// ============================================================
// CLOUD FUNCTIONS
// ============================================================
var scheduled_quality_1 = require("./scheduled-quality");
Object.defineProperty(exports, "scheduledWeeklyQualityReport", { enumerable: true, get: function () { return scheduled_quality_1.scheduledWeeklyQualityReport; } });
Object.defineProperty(exports, "getCalibrationReport", { enumerable: true, get: function () { return scheduled_quality_1.getCalibrationReport; } });
Object.defineProperty(exports, "getForecastCapabilities", { enumerable: true, get: function () { return scheduled_quality_1.getForecastCapabilities; } });
Object.defineProperty(exports, "triggerQualityReport", { enumerable: true, get: function () { return scheduled_quality_1.triggerQualityReport; } });
Object.defineProperty(exports, "getQualityReportHistory", { enumerable: true, get: function () { return scheduled_quality_1.getQualityReportHistory; } });
//# sourceMappingURL=index.js.map