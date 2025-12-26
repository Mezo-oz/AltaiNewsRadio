/**
 * Shadow Scoring Types (V1.1)
 * 
 * Paths:
 * - /shadow_scores/{marketId}/brier
 * - /shadow_scores/{marketId}/directional
 * - /shadow_scores/_calibration/{bucket}
 * - /shadow_scores/_calibration/summary
 * 
 * INVARIANT: Shadow scores are read-only computations.
 * They never feed back into beliefs or learning.
 */

// ============================================================
// BRIER SCORE
// ============================================================

export interface BrierScoreV1 {
  schemaVersion: 1;
  
  // Identity
  marketId: string;
  region: string;
  
  // Score
  brierScore: number;                // 0 = perfect, 1 = worst
  
  // Inputs
  forecastProbability: number;       // 0-100 scale
  outcome: 0 | 1;                    // YES=1, NO=0
  
  // Lineage
  snapshotId: string;                // Which snapshot was scored
  snapshotType: "POST_UPDATE" | "PRE_UPDATE";
  resolutionId: string;
  runContextId: string;              // Scoring run context
  
  // Timestamps
  scoredAt: string;                  // ISO: when score computed
  systemVersion: string;
}

// ============================================================
// DIRECTIONAL SCORE
// ============================================================

export interface DirectionalScoreV1 {
  schemaVersion: 1;
  
  marketId: string;
  region: string;
  
  correct: boolean;                  // Did we predict the right side?
  forecastProbability: number;       // 0-100 scale
  outcome: 0 | 1;
  confidence: number;                // abs(forecast - 50) / 50
  
  snapshotId: string;
  resolutionId: string;
  scoredAt: string;
  systemVersion: string;
}

// ============================================================
// CALIBRATION BUCKET
// ============================================================

export type CalibrationBucketName = 
  | "0.0-0.1" 
  | "0.1-0.2" 
  | "0.2-0.3" 
  | "0.3-0.4" 
  | "0.4-0.5"
  | "0.5-0.6"
  | "0.6-0.7"
  | "0.7-0.8"
  | "0.8-0.9"
  | "0.9-1.0";

export interface CalibrationBucketV1 {
  schemaVersion: 1;
  
  bucket: CalibrationBucketName;
  
  // Counts
  marketCount: number;
  yesCount: number;                  // How many resolved YES
  
  // Frequencies
  expectedFrequency: number;         // Bucket midpoint (e.g., 0.85 for 0.8-0.9)
  observedFrequency: number;         // yesCount / marketCount
  
  // Error
  calibrationError: number;          // observed - expected
  
  // Drill-down
  marketIds: string[];               // Markets in this bucket
  
  // Metadata
  computedAt: string;
  systemVersion: string;
  runContextId: string;
}

// ============================================================
// CALIBRATION SUMMARY
// ============================================================

export interface CalibrationSummaryV1 {
  schemaVersion: 1;
  
  overconfidenceScore: number;       // Mean positive calibration error
  underconfidenceScore: number;      // Mean negative calibration error
  netBias: number;                   // overconfidence - underconfidence
  
  meanBrierScore: number;            // Average Brier across all markets
  
  totalMarkets: number;
  voidedMarkets: number;
  unscorableMarkets: number;
  
  computedAt: string;
  systemVersion: string;
  runContextId: string;
}

// ============================================================
// SCORING RUN
// ============================================================

export interface ShadowScoringRun {
  runId: string;
  runContextId: string;
  
  startedAt: string;
  completedAt: string;
  
  marketsScored: number;
  marketsSkipped: number;
  marketsVoid: number;
  marketsUnscorable: number;
  
  errors: string[];
  
  systemVersion: string;
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

/**
 * Determine which calibration bucket a probability falls into
 */
export function getBucketForProbability(probability: number): CalibrationBucketName {
  // Normalize to 0-1 if needed
  const p = probability > 1 ? probability / 100 : probability;
  
  if (p < 0.1) return "0.0-0.1";
  if (p < 0.2) return "0.1-0.2";
  if (p < 0.3) return "0.2-0.3";
  if (p < 0.4) return "0.3-0.4";
  if (p < 0.5) return "0.4-0.5";
  if (p < 0.6) return "0.5-0.6";
  if (p < 0.7) return "0.6-0.7";
  if (p < 0.8) return "0.7-0.8";
  if (p < 0.9) return "0.8-0.9";
  return "0.9-1.0";
}

/**
 * Get the midpoint of a calibration bucket
 */
export function getBucketMidpoint(bucket: CalibrationBucketName): number {
  const map: Record<CalibrationBucketName, number> = {
    "0.0-0.1": 0.05,
    "0.1-0.2": 0.15,
    "0.2-0.3": 0.25,
    "0.3-0.4": 0.35,
    "0.4-0.5": 0.45,
    "0.5-0.6": 0.55,
    "0.6-0.7": 0.65,
    "0.7-0.8": 0.75,
    "0.8-0.9": 0.85,
    "0.9-1.0": 0.95,
  };
  return map[bucket];
}

/**
 * All bucket names for iteration
 */
export const ALL_CALIBRATION_BUCKETS: CalibrationBucketName[] = [
  "0.0-0.1",
  "0.1-0.2",
  "0.2-0.3",
  "0.3-0.4",
  "0.4-0.5",
  "0.5-0.6",
  "0.6-0.7",
  "0.7-0.8",
  "0.8-0.9",
  "0.9-1.0",
];