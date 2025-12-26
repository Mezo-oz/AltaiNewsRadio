"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.ALL_CALIBRATION_BUCKETS = void 0;
exports.getBucketForProbability = getBucketForProbability;
exports.getBucketMidpoint = getBucketMidpoint;
// ============================================================
// HELPER FUNCTIONS
// ============================================================
/**
 * Determine which calibration bucket a probability falls into
 */
function getBucketForProbability(probability) {
    // Normalize to 0-1 if needed
    const p = probability > 1 ? probability / 100 : probability;
    if (p < 0.1)
        return "0.0-0.1";
    if (p < 0.2)
        return "0.1-0.2";
    if (p < 0.3)
        return "0.2-0.3";
    if (p < 0.4)
        return "0.3-0.4";
    if (p < 0.5)
        return "0.4-0.5";
    if (p < 0.6)
        return "0.5-0.6";
    if (p < 0.7)
        return "0.6-0.7";
    if (p < 0.8)
        return "0.7-0.8";
    if (p < 0.9)
        return "0.8-0.9";
    return "0.9-1.0";
}
/**
 * Get the midpoint of a calibration bucket
 */
function getBucketMidpoint(bucket) {
    const map = {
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
exports.ALL_CALIBRATION_BUCKETS = [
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
//# sourceMappingURL=types.js.map