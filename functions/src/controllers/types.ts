/**
 * Controller Types (V1.1)
 *
 * Read-only supervisory types used by the system readiness controller.
 * These types are intentionally stable and API-safe for paid usage.
 */

export type ReadinessDimension =
  | "DATA_SUFFICIENCY"
  | "RESOLUTION_DENSITY"
  | "SCORING_COVERAGE"
  | "CALIBRATION_STABILITY"
  | "SYSTEM_INTEGRITY";

export type DimensionStatus = "PASS" | "WARN" | "FAIL";

export interface ReadinessDimensionReport {
  status: DimensionStatus;
  reason: string;
  metrics: Record<string, number | string>;
  thresholds?: Record<string, number>;
}

export interface ReadinessCapabilities {
  learningEligible: boolean;
  promotionEligible: boolean;
  backtestingEligible: boolean;
}

export interface ReadinessReport {
  generatedAt: string;
  systemVersion: string;

  overallStatus: "NOT_READY" | "PARTIALLY_READY" | "READY";

  /**
   * Informational only.
   * MUST NOT be used to automatically enable features.
   */
  readinessScore: number; // 0–100

  dimensions: Record<ReadinessDimension, ReadinessDimensionReport>;

  recommendations: string[];

  capabilities: ReadinessCapabilities;
}
