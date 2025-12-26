/**
 * Shadow Scores Module (V1.1)
 * 
 * Read-only performance metrics computed from resolved markets.
 * 
 * INVARIANTS:
 * - Shadow scores never feed back into beliefs
 * - Shadow scores never trigger learning
 * - Shadow scores are append-only
 */

// Core functions
export {
  computeBrierScore,
  computeDirectionalCorrectness,
  computeConfidence,
  scoreSingleMarket,
  scoreAllUnscored
} from "./computeBrier";

export { selectFinalSnapshot, getAllSnapshots } from "./selectFinalSnapshot";
export { computeCalibration } from "./computeCalibration";

// Scheduled + HTTP endpoints
export {
  scheduledShadowScoring,
  runShadowScoringManual,
  getShadowScoringStatus
} from "./scheduledShadowScoring";

// Types
export type {
  BrierScoreV1,
  DirectionalScoreV1,
  CalibrationBucketV1,
  CalibrationSummaryV1,
  ShadowScoringRun,
  CalibrationBucketName
} from "./types";

export {
  getBucketForProbability,
  getBucketMidpoint,
  ALL_CALIBRATION_BUCKETS
} from "./types";