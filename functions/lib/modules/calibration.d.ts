/**
 * Calibration Module
 *
 * Reliability curves, Brier scores, and prediction tracking.
 *
 * FIXED: Added indicator performance tracking for Calibration Loop panel
 */
export declare const recordCalibrationPrediction: import("firebase-functions/v2/https").HttpsFunction;
export declare const dailyCalibrationCheck: import("firebase-functions/v2/scheduler").ScheduleFunction;
export declare const getCalibrationReport: import("firebase-functions/v2/https").HttpsFunction;
export declare const getCalibrationByRegion: import("firebase-functions/v2/https").HttpsFunction;
export declare const getCalibrationDrift: import("firebase-functions/v2/https").HttpsFunction;
export declare const getReliabilityDiagram: import("firebase-functions/v2/https").HttpsFunction;
export declare const getIndicatorPerformance: import("firebase-functions/v2/https").HttpsFunction;
export declare const getCalibrationLoop: import("firebase-functions/v2/https").HttpsFunction;
export declare const backfillCalibration: import("firebase-functions/v2/https").HttpsFunction;
export declare const getReliabilityStats: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=calibration.d.ts.map