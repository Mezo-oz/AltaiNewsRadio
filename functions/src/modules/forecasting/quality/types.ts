/**
 * QUALITY MODULE TYPES
 * 
 * Type definitions for calibration tracking, capability snapshots,
 * and the extension framework.
 * 
 * These types are stable and versioned for forward compatibility.
 */

// ============================================================
// CALIBRATION TYPES
// ============================================================

/**
 * A single calibration bucket (decile).
 */
export interface CalibrationBucket {
  /** Bucket lower bound (0.0, 0.1, ..., 0.9) */
  bucket: number;
  
  /** Number of predictions in this bucket */
  count: number;
  
  /** Average predicted probability in this bucket (null if empty) */
  predictedAvg: number | null;
  
  /** Actual resolution rate in this bucket (null if empty) */
  actualRate: number | null;
  
  /** Laplace-smoothed actual rate for small samples (optional) */
  smoothedActualRate?: number | null;
}

/**
 * Filters applied when computing calibration.
 */
export interface CalibrationFilters {
  /** Filter by region */
  region?: string;
  
  /** Filter by engine version */
  engineVersion?: string;
  
  /** Only include predictions after this timestamp */
  since?: number;
}

/**
 * Complete calibration report.
 * 
 * Stored at:
 * - system/calibration/latest/global
 * - system/calibration/latest/byRegion/{region}
 * - system/calibration/history/{pushId}
 */
export interface CalibrationReportV1 {
  /** Schema version */
  schemaVersion: 1;
  
  /** When this report was generated */
  generatedAt: number;
  
  /** Total number of scored predictions */
  sampleSize: number;
  
  /** Expected Calibration Error (weighted average bucket error) */
  ece: number | null;
  
  /** Maximum Calibration Error (worst bucket) */
  mce: number | null;
  
  /** Per-bucket calibration data */
  buckets: CalibrationBucket[];
  
  /** Filters used to compute this report */
  filters: CalibrationFilters;
}

// ============================================================
// CAPABILITY TYPES
// ============================================================

/**
 * Calibration metrics within capabilities.
 */
export interface CapabilityCalibration {
  /** Current ECE (null if insufficient data) */
  ece: number | null;
  
  /** Current MCE (null if insufficient data) */
  mce: number | null;
  
  /** Consecutive weeks ECE has been under threshold */
  stableWeeks: number;
}

/**
 * Readiness flags for advanced features.
 * 
 * All features are gated by data-driven thresholds.
 * Features only produce metadata/labels, they do NOT
 * modify the core probability output.
 */
export interface CapabilityReadiness {
  /** Whether Kalman-like smoothing is allowed (advisory only) */
  allowSmoothing: boolean;
  
  /** Whether regime detection is allowed (labels only) */
  allowRegimeDetection: boolean;
  
  /** Whether simulation bounds are allowed (confidence intervals only) */
  allowSimulationBounds: boolean;
  
  /** Whether neural flags are allowed (novelty flags only) */
  allowNeuralFlags: boolean;
  
  /** Whether calibration correction is allowed (NOT YET IMPLEMENTED) */
  allowCalibrationCorrection: boolean;
}

/**
 * Threshold configuration for capability gates.
 */
export interface CapabilityThresholds {
  /** Min resolved predictions for regime detection */
  minResolvedPredictionsForRegime: number;
  
  /** Min resolved predictions for simulation bounds */
  minResolvedPredictionsForSimulation: number;
  
  /** Min resolved predictions for neural flags */
  minResolvedPredictionsForNeural: number;
  
  /** Max ECE allowed for advanced features */
  maxECEForAdvanced: number;
}

/**
 * Complete capabilities snapshot.
 * 
 * Stored at:
 * - system/forecast_capabilities/latest
 * - system/forecast_capabilities/history/{pushId}
 */
export interface ForecastCapabilitiesV1 {
  /** Schema version */
  schemaVersion: 1;
  
  /** When this snapshot was computed */
  computedAt: number;
  
  /** Number of scored predictions (BrierResults) */
  resolvedPredictions: number;
  
  /** Number of unique resolved markets */
  resolvedMarkets: number;
  
  /** Lookback window in days */
  windowDays: number;
  
  /** Calibration metrics */
  calibration: CapabilityCalibration;
  
  /** Feature readiness flags */
  readiness: CapabilityReadiness;
  
  /** Threshold configuration used */
  thresholds: CapabilityThresholds;
}

// ============================================================
// EXTENSION TYPES
// ============================================================

/**
 * Kind of extension output.
 * - 'label': Categorical classification (e.g., regime type)
 * - 'bounds': Confidence intervals or ranges
 * - 'signal': Numeric indicator or flag
 */
export type ExtensionKind = 'label' | 'bounds' | 'signal';

/**
 * Context provided to extensions for computation.
 */
export interface ForecastContext {
  /** Region identifier */
  region: string;
  
  /** Market identifier */
  marketId: string;
  
  /** Assessment hash (links to proof chain) */
  assessmentHash: string;
  
  /** Current core probability (0-1, NOT 0-100) */
  probability: number;
  
  /** Actual outcome if resolved (0 = NO, 1 = YES) */
  outcome?: 0 | 1;
  
  /** Additional metadata for extensions */
  metadata?: Record<string, unknown>;
}

/**
 * Result from an extension computation.
 */
export interface ExtensionResult {
  /** Extension identifier */
  id: string;
  
  /** Kind of result */
  kind: ExtensionKind;
  
  /** When result was created */
  createdAt: number;
  
  /** Extension-specific payload */
  payload: Record<string, unknown>;
}

/**
 * Interface for forecast extensions.
 * 
 * Extensions are gated by capabilities and produce
 * optional metadata. They do NOT modify probability.
 */
export interface ForecastExtension {
  /** Unique extension identifier */
  id: string;
  
  /** Kind of output this extension produces */
  kind: ExtensionKind;
  
  /** Human-readable description */
  description: string;
  
  /**
   * Check if this extension is allowed given current capabilities.
   * 
   * @param cap - Current capabilities snapshot
   * @returns true if extension can run
   */
  isAllowed(cap: ForecastCapabilitiesV1): boolean;
  
  /**
   * Compute extension result for a forecast context.
   * 
   * @param ctx - Forecast context
   * @returns Extension result or null if not applicable
   */
  compute(ctx: ForecastContext): Promise<ExtensionResult | null>;
}

// ============================================================
// TYPE GUARDS
// ============================================================

export function isCalibrationReportV1(obj: unknown): obj is CalibrationReportV1 {
  if (typeof obj !== 'object' || obj === null) return false;
  const report = obj as Record<string, unknown>;
  return (
    report.schemaVersion === 1 &&
    typeof report.generatedAt === 'number' &&
    typeof report.sampleSize === 'number' &&
    Array.isArray(report.buckets)
  );
}

export function isForecastCapabilitiesV1(obj: unknown): obj is ForecastCapabilitiesV1 {
  if (typeof obj !== 'object' || obj === null) return false;
  const cap = obj as Record<string, unknown>;
  return (
    cap.schemaVersion === 1 &&
    typeof cap.computedAt === 'number' &&
    typeof cap.resolvedPredictions === 'number' &&
    typeof cap.readiness === 'object'
  );
}

export function isExtensionResult(obj: unknown): obj is ExtensionResult {
  if (typeof obj !== 'object' || obj === null) return false;
  const result = obj as Record<string, unknown>;
  return (
    typeof result.id === 'string' &&
    typeof result.kind === 'string' &&
    typeof result.createdAt === 'number' &&
    typeof result.payload === 'object'
  );
}

// ============================================================
// DEFAULT THRESHOLDS
// ============================================================

/**
 * Conservative default thresholds for capability gates.
 * 
 * These are intentionally strict to prevent premature
 * activation of advanced features.
 */
export const DEFAULT_THRESHOLDS: CapabilityThresholds = {
  minResolvedPredictionsForRegime: 100,
  minResolvedPredictionsForSimulation: 150,
  minResolvedPredictionsForNeural: 300,
  maxECEForAdvanced: 0.08,
};

/**
 * Thresholds for specific features (more granular).
 */
export const FEATURE_THRESHOLDS = {
  smoothing: {
    minPredictions: 50,
  },
  regimeDetection: {
    minPredictions: 100,
    maxECE: 0.08,
  },
  simulationBounds: {
    minPredictions: 150,
    maxECE: 0.07,
  },
  neuralFlags: {
    minPredictions: 300,
    maxECE: 0.06,
  },
} as const;
