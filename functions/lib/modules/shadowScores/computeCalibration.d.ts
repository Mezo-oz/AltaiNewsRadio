/**
 * Calibration Computation (V1.1)
 *
 * Computes calibration buckets from scored markets.
 *
 * INVARIANT: This is shadow scoring - READ-ONLY, no feedback.
 */
import { CalibrationSummaryV1 } from "./types";
/**
 * Compute calibration buckets from all scored markets
 *
 * Writes:
 * - /shadow_scores/_calibration/{bucket}
 * - /shadow_scores/_calibration/summary
 */
export declare function computeCalibration(runContextId: string): Promise<CalibrationSummaryV1>;
//# sourceMappingURL=computeCalibration.d.ts.map