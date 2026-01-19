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

// Types
export {
  ReplayConfig,
  ReplayResult,
  MarketOutcome,
  AssessmentRunRecord,
  DailyMetrics,
  EvaluationMetrics,
} from './types';

// Engine
export {
  runReplay,
  runReplayBatch,
  listReplays,
  getReplayResult,
} from './engine';

// Drift monitoring
export {
  recordAssessmentRun,
  getRunsByMarket,
  getRunsByDateRange,
} from './drift-monitor';

// Evaluation metrics
export {
  computeBrierScore,
  computeCalibrationBuckets,
  runEvaluation,
} from './evaluation';

// Outcome store
export {
  resolveMarketOutcome,
  getMarketOutcome,
  listResolvedMarkets,
} from './outcome-store';

// Drift monitor additional exports
export {
  computeDailyMetrics,
  getDailyMetrics,
} from './drift-monitor';

// Scheduled jobs
export {
  aggregateDailyMetrics,
  weeklyEvaluation,
  triggerDailyMetrics,
  testRecordRun,
} from './scheduled-jobs';
