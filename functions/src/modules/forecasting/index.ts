/**
 * FORECASTING MODULE - Barrel Export
 * 
 * This module handles:
 * - Prediction snapshots (immutable forecast records)
 * - Market resolution detection
 * - Brier score computation
 * - Scoring pipeline
 * - Weekly backtest job
 * - Calibration tracking (quality/)
 * - Capability gates (quality/)
 * - Extension framework (quality/)
 */

// ============================================================
// CORE TYPES
// ============================================================

export type { PredictionSnapshot, CreateSnapshotInput } from './prediction-snapshot';
export type { BinaryOutcome, BrierScoreResult } from './brier-score';
export type { MarketData, ResolutionStatus, ResolvedMarket } from './resolve-market';
export type { BrierResult, ScoringResult, BatchScoringResult } from './score-resolved-market';

// ============================================================
// PREDICTION SNAPSHOTS
// ============================================================

export {
  CURRENT_ENGINE_VERSION,
  isPredictionSnapshot,
  buildPredictionSnapshot,
  writePredictionSnapshot,
  loadSnapshotsForMarket,
  loadSnapshot,
} from './prediction-snapshot';

// ============================================================
// BRIER SCORE
// ============================================================

export {
  computeBrier,
  computeBrierDetailed,
  computeMeanBrier,
  computeBrierBatch,
  bucketPredictions,
  BRIER_REFERENCE,
} from './brier-score';

// ============================================================
// RESOLUTION
// ============================================================

export {
  checkResolution,
  normalizeOutcome,
  loadMarket,
  loadMarketsForRegion,
  findResolvedMarkets,
  findAllResolvedMarkets,
  estimateResolutionTime,
} from './resolve-market';

// ============================================================
// SCORING PIPELINE
// ============================================================

export {
  isBrierResult,
  scoreResolvedMarket,
  scoreMarketById,
  scoreAllResolvedMarkets,
  loadScoresForMarket,
  isMarketFullyScored,
} from './score-resolved-market';

// ============================================================
// BACKTEST CLOUD FUNCTIONS
// ============================================================

export {
  scheduledWeeklyBacktest,
  manualBacktest,
  getBacktestStatus,
  getBrierStats,
} from './scheduled-backtest';

// ============================================================
// QUALITY MODULE - Calibration, Capabilities, Extensions
// ============================================================

// Quality Types (selective export - not everything)
export type {
  CalibrationReportV1,
  ForecastCapabilitiesV1,
  ForecastContext,
  ExtensionResult,
} from './quality';

// Quality Cloud Functions (primary exports)
export {
  scheduledWeeklyQualityReport,
  getCalibrationReport,
  getForecastCapabilities,
  triggerQualityReport,
  getQualityReportHistory,
} from './quality';

// Quality Helpers (selective - for internal use)
export {
  computeCalibrationFromBrierScores,
  loadLatestCalibration,
  computeCapabilities,
  loadLatestCapabilities,
  getEnabledExtensions,
  runExtensions,
} from './quality';
