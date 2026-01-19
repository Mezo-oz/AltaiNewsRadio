"use strict";
/**
 * REPLAY MODULE - PUBLIC API
 *
 * Tier-1 observe-only backtesting infrastructure.
 *
 * SAFETY GUARANTEES:
 * - All exports are READ-ONLY with respect to model parameters
 * - No automatic tuning or learning
 * - All outputs go to isolated paths (/replay_runs/, /metrics/, /runs/)
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.testRecordRun = exports.triggerDailyMetrics = exports.weeklyEvaluation = exports.aggregateDailyMetrics = exports.getDailyMetrics = exports.computeDailyMetrics = exports.listResolvedMarkets = exports.getMarketOutcome = exports.resolveMarketOutcome = exports.runEvaluation = exports.computeCalibrationBuckets = exports.computeBrierScore = exports.getRunsByDateRange = exports.getRunsByMarket = exports.recordAssessmentRun = exports.getReplayResult = exports.listReplays = exports.runReplayBatch = exports.runReplay = void 0;
// Engine
var engine_1 = require("./engine");
Object.defineProperty(exports, "runReplay", { enumerable: true, get: function () { return engine_1.runReplay; } });
Object.defineProperty(exports, "runReplayBatch", { enumerable: true, get: function () { return engine_1.runReplayBatch; } });
Object.defineProperty(exports, "listReplays", { enumerable: true, get: function () { return engine_1.listReplays; } });
Object.defineProperty(exports, "getReplayResult", { enumerable: true, get: function () { return engine_1.getReplayResult; } });
// Drift monitoring
var drift_monitor_1 = require("./drift-monitor");
Object.defineProperty(exports, "recordAssessmentRun", { enumerable: true, get: function () { return drift_monitor_1.recordAssessmentRun; } });
Object.defineProperty(exports, "getRunsByMarket", { enumerable: true, get: function () { return drift_monitor_1.getRunsByMarket; } });
Object.defineProperty(exports, "getRunsByDateRange", { enumerable: true, get: function () { return drift_monitor_1.getRunsByDateRange; } });
// Evaluation metrics
var evaluation_1 = require("./evaluation");
Object.defineProperty(exports, "computeBrierScore", { enumerable: true, get: function () { return evaluation_1.computeBrierScore; } });
Object.defineProperty(exports, "computeCalibrationBuckets", { enumerable: true, get: function () { return evaluation_1.computeCalibrationBuckets; } });
Object.defineProperty(exports, "runEvaluation", { enumerable: true, get: function () { return evaluation_1.runEvaluation; } });
// Outcome store
var outcome_store_1 = require("./outcome-store");
Object.defineProperty(exports, "resolveMarketOutcome", { enumerable: true, get: function () { return outcome_store_1.resolveMarketOutcome; } });
Object.defineProperty(exports, "getMarketOutcome", { enumerable: true, get: function () { return outcome_store_1.getMarketOutcome; } });
Object.defineProperty(exports, "listResolvedMarkets", { enumerable: true, get: function () { return outcome_store_1.listResolvedMarkets; } });
// Drift monitor additional exports
var drift_monitor_2 = require("./drift-monitor");
Object.defineProperty(exports, "computeDailyMetrics", { enumerable: true, get: function () { return drift_monitor_2.computeDailyMetrics; } });
Object.defineProperty(exports, "getDailyMetrics", { enumerable: true, get: function () { return drift_monitor_2.getDailyMetrics; } });
// Scheduled jobs
var scheduled_jobs_1 = require("./scheduled-jobs");
Object.defineProperty(exports, "aggregateDailyMetrics", { enumerable: true, get: function () { return scheduled_jobs_1.aggregateDailyMetrics; } });
Object.defineProperty(exports, "weeklyEvaluation", { enumerable: true, get: function () { return scheduled_jobs_1.weeklyEvaluation; } });
Object.defineProperty(exports, "triggerDailyMetrics", { enumerable: true, get: function () { return scheduled_jobs_1.triggerDailyMetrics; } });
Object.defineProperty(exports, "testRecordRun", { enumerable: true, get: function () { return scheduled_jobs_1.testRecordRun; } });
//# sourceMappingURL=index.js.map