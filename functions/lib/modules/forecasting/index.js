"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.runExtensions = exports.getEnabledExtensions = exports.loadLatestCapabilities = exports.computeCapabilities = exports.loadLatestCalibration = exports.computeCalibrationFromBrierScores = exports.getQualityReportHistory = exports.triggerQualityReport = exports.getForecastCapabilities = exports.getCalibrationReport = exports.scheduledWeeklyQualityReport = exports.getBrierStats = exports.getBacktestStatus = exports.manualBacktest = exports.scheduledWeeklyBacktest = exports.isMarketFullyScored = exports.loadScoresForMarket = exports.scoreAllResolvedMarkets = exports.scoreMarketById = exports.scoreResolvedMarket = exports.isBrierResult = exports.estimateResolutionTime = exports.findAllResolvedMarkets = exports.findResolvedMarkets = exports.loadMarketsForRegion = exports.loadMarket = exports.normalizeOutcome = exports.checkResolution = exports.BRIER_REFERENCE = exports.bucketPredictions = exports.computeBrierBatch = exports.computeMeanBrier = exports.computeBrierDetailed = exports.computeBrier = exports.loadSnapshot = exports.loadSnapshotsForMarket = exports.writePredictionSnapshot = exports.buildPredictionSnapshot = exports.isPredictionSnapshot = exports.CURRENT_ENGINE_VERSION = void 0;
// ============================================================
// PREDICTION SNAPSHOTS
// ============================================================
var prediction_snapshot_1 = require("./prediction-snapshot");
Object.defineProperty(exports, "CURRENT_ENGINE_VERSION", { enumerable: true, get: function () { return prediction_snapshot_1.CURRENT_ENGINE_VERSION; } });
Object.defineProperty(exports, "isPredictionSnapshot", { enumerable: true, get: function () { return prediction_snapshot_1.isPredictionSnapshot; } });
Object.defineProperty(exports, "buildPredictionSnapshot", { enumerable: true, get: function () { return prediction_snapshot_1.buildPredictionSnapshot; } });
Object.defineProperty(exports, "writePredictionSnapshot", { enumerable: true, get: function () { return prediction_snapshot_1.writePredictionSnapshot; } });
Object.defineProperty(exports, "loadSnapshotsForMarket", { enumerable: true, get: function () { return prediction_snapshot_1.loadSnapshotsForMarket; } });
Object.defineProperty(exports, "loadSnapshot", { enumerable: true, get: function () { return prediction_snapshot_1.loadSnapshot; } });
// ============================================================
// BRIER SCORE
// ============================================================
var brier_score_1 = require("./brier-score");
Object.defineProperty(exports, "computeBrier", { enumerable: true, get: function () { return brier_score_1.computeBrier; } });
Object.defineProperty(exports, "computeBrierDetailed", { enumerable: true, get: function () { return brier_score_1.computeBrierDetailed; } });
Object.defineProperty(exports, "computeMeanBrier", { enumerable: true, get: function () { return brier_score_1.computeMeanBrier; } });
Object.defineProperty(exports, "computeBrierBatch", { enumerable: true, get: function () { return brier_score_1.computeBrierBatch; } });
Object.defineProperty(exports, "bucketPredictions", { enumerable: true, get: function () { return brier_score_1.bucketPredictions; } });
Object.defineProperty(exports, "BRIER_REFERENCE", { enumerable: true, get: function () { return brier_score_1.BRIER_REFERENCE; } });
// ============================================================
// RESOLUTION
// ============================================================
var resolve_market_1 = require("./resolve-market");
Object.defineProperty(exports, "checkResolution", { enumerable: true, get: function () { return resolve_market_1.checkResolution; } });
Object.defineProperty(exports, "normalizeOutcome", { enumerable: true, get: function () { return resolve_market_1.normalizeOutcome; } });
Object.defineProperty(exports, "loadMarket", { enumerable: true, get: function () { return resolve_market_1.loadMarket; } });
Object.defineProperty(exports, "loadMarketsForRegion", { enumerable: true, get: function () { return resolve_market_1.loadMarketsForRegion; } });
Object.defineProperty(exports, "findResolvedMarkets", { enumerable: true, get: function () { return resolve_market_1.findResolvedMarkets; } });
Object.defineProperty(exports, "findAllResolvedMarkets", { enumerable: true, get: function () { return resolve_market_1.findAllResolvedMarkets; } });
Object.defineProperty(exports, "estimateResolutionTime", { enumerable: true, get: function () { return resolve_market_1.estimateResolutionTime; } });
// ============================================================
// SCORING PIPELINE
// ============================================================
var score_resolved_market_1 = require("./score-resolved-market");
Object.defineProperty(exports, "isBrierResult", { enumerable: true, get: function () { return score_resolved_market_1.isBrierResult; } });
Object.defineProperty(exports, "scoreResolvedMarket", { enumerable: true, get: function () { return score_resolved_market_1.scoreResolvedMarket; } });
Object.defineProperty(exports, "scoreMarketById", { enumerable: true, get: function () { return score_resolved_market_1.scoreMarketById; } });
Object.defineProperty(exports, "scoreAllResolvedMarkets", { enumerable: true, get: function () { return score_resolved_market_1.scoreAllResolvedMarkets; } });
Object.defineProperty(exports, "loadScoresForMarket", { enumerable: true, get: function () { return score_resolved_market_1.loadScoresForMarket; } });
Object.defineProperty(exports, "isMarketFullyScored", { enumerable: true, get: function () { return score_resolved_market_1.isMarketFullyScored; } });
// ============================================================
// BACKTEST CLOUD FUNCTIONS
// ============================================================
var scheduled_backtest_1 = require("./scheduled-backtest");
Object.defineProperty(exports, "scheduledWeeklyBacktest", { enumerable: true, get: function () { return scheduled_backtest_1.scheduledWeeklyBacktest; } });
Object.defineProperty(exports, "manualBacktest", { enumerable: true, get: function () { return scheduled_backtest_1.manualBacktest; } });
Object.defineProperty(exports, "getBacktestStatus", { enumerable: true, get: function () { return scheduled_backtest_1.getBacktestStatus; } });
Object.defineProperty(exports, "getBrierStats", { enumerable: true, get: function () { return scheduled_backtest_1.getBrierStats; } });
// Quality Cloud Functions (primary exports)
var quality_1 = require("./quality");
Object.defineProperty(exports, "scheduledWeeklyQualityReport", { enumerable: true, get: function () { return quality_1.scheduledWeeklyQualityReport; } });
Object.defineProperty(exports, "getCalibrationReport", { enumerable: true, get: function () { return quality_1.getCalibrationReport; } });
Object.defineProperty(exports, "getForecastCapabilities", { enumerable: true, get: function () { return quality_1.getForecastCapabilities; } });
Object.defineProperty(exports, "triggerQualityReport", { enumerable: true, get: function () { return quality_1.triggerQualityReport; } });
Object.defineProperty(exports, "getQualityReportHistory", { enumerable: true, get: function () { return quality_1.getQualityReportHistory; } });
// Quality Helpers (selective - for internal use)
var quality_2 = require("./quality");
Object.defineProperty(exports, "computeCalibrationFromBrierScores", { enumerable: true, get: function () { return quality_2.computeCalibrationFromBrierScores; } });
Object.defineProperty(exports, "loadLatestCalibration", { enumerable: true, get: function () { return quality_2.loadLatestCalibration; } });
Object.defineProperty(exports, "computeCapabilities", { enumerable: true, get: function () { return quality_2.computeCapabilities; } });
Object.defineProperty(exports, "loadLatestCapabilities", { enumerable: true, get: function () { return quality_2.loadLatestCapabilities; } });
Object.defineProperty(exports, "getEnabledExtensions", { enumerable: true, get: function () { return quality_2.getEnabledExtensions; } });
Object.defineProperty(exports, "runExtensions", { enumerable: true, get: function () { return quality_2.runExtensions; } });
//# sourceMappingURL=index.js.map