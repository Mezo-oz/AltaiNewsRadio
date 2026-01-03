"use strict";
/**
 * Indicator Saturation Tracking
 *
 * DESCRIPTIVE ONLY - No auto-weighting, no learning
 *
 * Purpose:
 * - Track how often indicators have fired recently
 * - Identify when an indicator is "saturated" (fired many times)
 * - Provide metadata for human analysts to interpret
 *
 * INVARIANT: This module does NOT modify probabilities
 * INVARIANT: This module does NOT auto-weight indicators
 * INVARIANT: All data is descriptive metadata only
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordObservation = recordObservation;
exports.getIndicatorSaturation = getIndicatorSaturation;
exports.getMultipleIndicatorSaturation = getMultipleIndicatorSaturation;
exports.getSaturatedIndicators = getSaturatedIndicators;
exports.getAnomalousIndicators = getAnomalousIndicators;
exports.formatSaturationForAudit = formatSaturationForAudit;
exports.clearAllObservations = clearAllObservations;
exports.setBaselineExpectation = setBaselineExpectation;
exports.exportSaturationAudit = exportSaturationAudit;
const firebase_functions_1 = require("firebase-functions");
// ============================================================
// CONFIGURATION
// ============================================================
// Default observation window (7 days)
const DEFAULT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
// Saturation thresholds (ratio of observations to baseline)
const SATURATION_THRESHOLDS = {
    LOW: 0.5, // Less than 50% of baseline
    MED: 1.5, // 50% to 150% of baseline
    HIGH: 1.5 // More than 150% of baseline
};
// Default baseline expectations per indicator type
const DEFAULT_BASELINES = {
    // Military indicators - expected to fire frequently in active conflict
    'military_activity': 10,
    'troop_movement': 5,
    'artillery_exchange': 15,
    'air_activity': 8,
    // Political indicators - expected less frequently
    'diplomatic_meeting': 2,
    'leadership_statement': 5,
    'policy_announcement': 1,
    'sanction_action': 1,
    // Economic indicators
    'trade_disruption': 2,
    'currency_movement': 3,
    'aid_package': 1,
    // Default
    'default': 5
};
// ============================================================
// IN-MEMORY TRACKING (Non-persistent)
// ============================================================
const observationStore = new Map();
// ============================================================
// CORE FUNCTIONS
// ============================================================
/**
 * Record an indicator observation.
 *
 * INVARIANT: Descriptive only - does not affect probabilities
 */
function recordObservation(observation) {
    const { indicatorId } = observation;
    if (!observationStore.has(indicatorId)) {
        observationStore.set(indicatorId, []);
    }
    const observations = observationStore.get(indicatorId);
    observations.push(Object.assign(Object.assign({}, observation), { observedAt: observation.observedAt || Date.now() }));
    // Prune old observations (keep last 30 days)
    const cutoff = Date.now() - (30 * 24 * 60 * 60 * 1000);
    const pruned = observations.filter(o => o.observedAt > cutoff);
    observationStore.set(indicatorId, pruned);
    firebase_functions_1.logger.info('[SaturationTracker] Recorded observation', {
        indicatorId,
        totalObservations: pruned.length
    });
}
/**
 * Get saturation metadata for an indicator.
 *
 * INVARIANT: Returns descriptive data only
 * INVARIANT: Does not modify any weights or probabilities
 */
function getIndicatorSaturation(indicatorId, windowMs = DEFAULT_WINDOW_MS) {
    var _a, _b;
    const now = Date.now();
    const cutoff = now - windowMs;
    const windowDays = windowMs / (24 * 60 * 60 * 1000);
    // Get observations in window
    const allObservations = observationStore.get(indicatorId) || [];
    const recentObservations = allObservations.filter(o => o.observedAt > cutoff);
    // Get baseline expectation
    const indicatorType = indicatorId.split('_').slice(0, 2).join('_');
    const baselineExpectation = DEFAULT_BASELINES[indicatorType] || DEFAULT_BASELINES['default'];
    // Calculate saturation level
    const ratio = recentObservations.length / (baselineExpectation || 1);
    let saturationLevel;
    if (ratio < SATURATION_THRESHOLDS.LOW) {
        saturationLevel = 'LOW';
    }
    else if (ratio > SATURATION_THRESHOLDS.HIGH) {
        saturationLevel = 'HIGH';
    }
    else {
        saturationLevel = 'MED';
    }
    // Calculate observation rate (per day)
    const observationRate = recentObservations.length / windowDays;
    // Determine if anomalous (>2x or <0.25x baseline)
    const isAnomalous = ratio > 2.0 || ratio < 0.25;
    // Get first/last observation timestamps
    const sortedObservations = [...recentObservations].sort((a, b) => a.observedAt - b.observedAt);
    const firstObservedAt = ((_a = sortedObservations[0]) === null || _a === void 0 ? void 0 : _a.observedAt) || null;
    const lastObservedAt = ((_b = sortedObservations[sortedObservations.length - 1]) === null || _b === void 0 ? void 0 : _b.observedAt) || null;
    return {
        indicatorId,
        recentObservations: recentObservations.length,
        baselineExpectation,
        saturationLevel,
        observationWindow: windowMs,
        lastObservedAt,
        firstObservedAt,
        observationRate,
        isAnomalous,
        metadata: {
            computedAt: now,
            windowDays
        }
    };
}
/**
 * Get saturation metadata for multiple indicators.
 */
function getMultipleIndicatorSaturation(indicatorIds, windowMs = DEFAULT_WINDOW_MS) {
    const results = new Map();
    for (const indicatorId of indicatorIds) {
        results.set(indicatorId, getIndicatorSaturation(indicatorId, windowMs));
    }
    return results;
}
/**
 * Get all saturated indicators (HIGH level).
 */
function getSaturatedIndicators(windowMs = DEFAULT_WINDOW_MS) {
    const saturated = [];
    for (const indicatorId of observationStore.keys()) {
        const metadata = getIndicatorSaturation(indicatorId, windowMs);
        if (metadata.saturationLevel === 'HIGH') {
            saturated.push(metadata);
        }
    }
    return saturated;
}
/**
 * Get all anomalous indicators.
 */
function getAnomalousIndicators(windowMs = DEFAULT_WINDOW_MS) {
    const anomalous = [];
    for (const indicatorId of observationStore.keys()) {
        const metadata = getIndicatorSaturation(indicatorId, windowMs);
        if (metadata.isAnomalous) {
            anomalous.push(metadata);
        }
    }
    return anomalous;
}
/**
 * Format saturation metadata for assessment audit.
 *
 * INVARIANT: Descriptive only - for logging/display
 */
function formatSaturationForAudit(saturationData) {
    const lines = ['=== INDICATOR SATURATION REPORT ==='];
    for (const [indicatorId, metadata] of saturationData.entries()) {
        const status = metadata.isAnomalous ? '⚠️ ANOMALOUS' : '✓';
        lines.push(`${status} ${indicatorId}: ${metadata.recentObservations}/${metadata.baselineExpectation} ` +
            `(${metadata.saturationLevel}) - ${metadata.observationRate.toFixed(1)}/day`);
    }
    return lines.join('\n');
}
/**
 * Clear all observations (for testing).
 */
function clearAllObservations() {
    observationStore.clear();
    firebase_functions_1.logger.info('[SaturationTracker] Cleared all observations');
}
/**
 * Set baseline expectation for an indicator type.
 */
function setBaselineExpectation(indicatorType, expectation) {
    DEFAULT_BASELINES[indicatorType] = expectation;
    firebase_functions_1.logger.info('[SaturationTracker] Updated baseline', { indicatorType, expectation });
}
// ============================================================
// AUDIT EXPORT
// ============================================================
/**
 * Export saturation data for audit purposes.
 */
function exportSaturationAudit() {
    const indicators = [];
    let saturatedCount = 0;
    let anomalousCount = 0;
    for (const indicatorId of observationStore.keys()) {
        const metadata = getIndicatorSaturation(indicatorId);
        indicators.push(metadata);
        if (metadata.saturationLevel === 'HIGH')
            saturatedCount++;
        if (metadata.isAnomalous)
            anomalousCount++;
    }
    return {
        timestamp: Date.now(),
        indicators,
        saturatedCount,
        anomalousCount
    };
}
//# sourceMappingURL=indicator-saturation.js.map