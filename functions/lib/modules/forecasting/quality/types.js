"use strict";
/**
 * QUALITY MODULE TYPES
 *
 * Type definitions for calibration tracking, capability snapshots,
 * and the extension framework.
 *
 * These types are stable and versioned for forward compatibility.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.FEATURE_THRESHOLDS = exports.DEFAULT_THRESHOLDS = void 0;
exports.isCalibrationReportV1 = isCalibrationReportV1;
exports.isForecastCapabilitiesV1 = isForecastCapabilitiesV1;
exports.isExtensionResult = isExtensionResult;
// ============================================================
// TYPE GUARDS
// ============================================================
function isCalibrationReportV1(obj) {
    if (typeof obj !== 'object' || obj === null)
        return false;
    const report = obj;
    return (report.schemaVersion === 1 &&
        typeof report.generatedAt === 'number' &&
        typeof report.sampleSize === 'number' &&
        Array.isArray(report.buckets));
}
function isForecastCapabilitiesV1(obj) {
    if (typeof obj !== 'object' || obj === null)
        return false;
    const cap = obj;
    return (cap.schemaVersion === 1 &&
        typeof cap.computedAt === 'number' &&
        typeof cap.resolvedPredictions === 'number' &&
        typeof cap.readiness === 'object');
}
function isExtensionResult(obj) {
    if (typeof obj !== 'object' || obj === null)
        return false;
    const result = obj;
    return (typeof result.id === 'string' &&
        typeof result.kind === 'string' &&
        typeof result.createdAt === 'number' &&
        typeof result.payload === 'object');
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
exports.DEFAULT_THRESHOLDS = {
    minResolvedPredictionsForRegime: 100,
    minResolvedPredictionsForSimulation: 150,
    minResolvedPredictionsForNeural: 300,
    maxECEForAdvanced: 0.08,
};
/**
 * Thresholds for specific features (more granular).
 */
exports.FEATURE_THRESHOLDS = {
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
};
//# sourceMappingURL=types.js.map