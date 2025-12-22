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

// ============================================================
// TYPES
// ============================================================

export type {
  CalibrationBucket,
  CalibrationFilters,
  CalibrationReportV1,
  CapabilityCalibration,
  CapabilityReadiness,
  CapabilityThresholds,
  ForecastCapabilitiesV1,
  ExtensionKind,
  ForecastContext,
  ExtensionResult,
  ForecastExtension,
} from './types';

export {
  isCalibrationReportV1,
  isForecastCapabilitiesV1,
  isExtensionResult,
  DEFAULT_THRESHOLDS,
  FEATURE_THRESHOLDS,
} from './types';

// ============================================================
// CALIBRATION
// ============================================================

export {
  computeCalibrationFromBrierScores,
  storeCalibrationReport,
  loadLatestCalibration,
  getRegionsWithScores,
  hasMinimumSamples,
  assessCalibrationQuality,
  // (A) Rollups
  storeCalibrationRollups,
  loadWeeklyRollup,
  loadMonthlyRollup,
  getISOWeekString,
  getMonthString,
  // (B) Weekly snapshots
  MIN_WEEKLY_SAMPLE,
  computeAndStoreWeeklySnapshots,
  loadWeeklySnapshots,
  countStableWeeksFromSnapshots,
} from './calibration';

export type { 
  CalibrationOptions,
  WeeklyCalibrationSnapshot,
} from './calibration';

// ============================================================
// CAPABILITY
// ============================================================

export {
  computeCapabilities,
  storeCapabilities,
  loadLatestCapabilities,
  isFeatureEnabled,
  getCapabilityStatus,
  getFeatureRequirements,
} from './capability';

export type { CapabilityOptions } from './capability';

// ============================================================
// EXTENSIONS
// ============================================================

export {
  BaseExtension,
  RegimeDetectionExtension,
  SimulationBoundsExtension,
  SmoothingExtension,
  NeuralFlagsExtension,
  storeExtensionResult,
  loadExtensionResults,
  loadExtensionResult,
  runExtensions,
} from './extensions';

// ============================================================
// EXTENSION REGISTRY
// ============================================================

export {
  getAllExtensions,
  getExtensionById,
  getExtensionsByKind,
  getEnabledExtensions,
  getDisabledExtensions,
  isExtensionEnabled,
  getExtensionStatusSummary,
  getExtensionRequirements,
  // (C) Extension gate audit
  recordAllSkippedExtensions,
  loadExtensionSkipRecords,
  getExtensionSkipSummary,
} from './extension-registry';

export type { ExtensionSkipRecord } from './extension-registry';

// ============================================================
// CLOUD FUNCTIONS
// ============================================================

export {
  scheduledWeeklyQualityReport,
  getCalibrationReport,
  getForecastCapabilities,
  triggerQualityReport,
  getQualityReportHistory,
} from './scheduled-quality';
