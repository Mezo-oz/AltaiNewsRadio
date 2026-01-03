"use strict";
/**
 * Learning & ML Scaffold
 *
 * SCAFFOLD ONLY - No activation logic, no updates
 *
 * This module provides METADATA FIELDS ONLY for future learning capabilities.
 * All learning is DISABLED by default and cannot be enabled without code changes.
 *
 * INVARIANT: learningEnabled = false ALWAYS
 * INVARIANT: No weight updates
 * INVARIANT: No auto-calibration
 * INVARIANT: No reinforcement learning
 * INVARIANT: No neural networks
 * INVARIANT: No embedding similarity inference
 * INVARIANT: No graph DBs
 *
 * PURPOSE:
 * - Define data structures for future learning
 * - Track readiness metrics without acting on them
 * - Provide audit trail for future implementation
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.isLearningEnabled = isLearningEnabled;
exports.computeLearningReadiness = computeLearningReadiness;
exports.updateIndicatorWeight = updateIndicatorWeight;
exports.updateSourceReliability = updateSourceReliability;
exports.applyCalibrationAdjustment = applyCalibrationAdjustment;
exports.getFutureLearningConfig = getFutureLearningConfig;
exports.exportLearningScaffoldStatus = exportLearningScaffoldStatus;
exports.assertLearningDisabled = assertLearningDisabled;
const firebase_functions_1 = require("firebase-functions");
// ============================================================
// INVARIANT ENFORCEMENT
// ============================================================
/**
 * HARD-CODED: Learning is ALWAYS disabled.
 * This cannot be changed at runtime.
 */
const LEARNING_ENABLED = false;
/**
 * Check if learning is enabled.
 * ALWAYS returns false.
 */
function isLearningEnabled() {
    // INVARIANT: Always return false
    return LEARNING_ENABLED;
}
// ============================================================
// READINESS COMPUTATION (Descriptive Only)
// ============================================================
/**
 * Compute learning readiness score.
 *
 * INVARIANT: This DOES NOT enable learning
 * INVARIANT: This is for audit/planning purposes only
 */
function computeLearningReadiness(context) {
    const factors = [];
    // Factor 1: Resolved markets (need ground truth)
    const resolvedScore = Math.min(100, (context.resolvedMarketCount / 100) * 100);
    factors.push({
        factor: 'Resolved Markets',
        score: resolvedScore,
        weight: 0.3,
        notes: `${context.resolvedMarketCount} resolved markets available`,
        blockers: resolvedScore < 50 ? ['Need at least 100 resolved markets'] : undefined
    });
    // Factor 2: Data density
    const densityScore = Math.min(100, (context.avgDataPointsPerMarket / 50) * 100);
    factors.push({
        factor: 'Data Density',
        score: densityScore,
        weight: 0.2,
        notes: `Average ${context.avgDataPointsPerMarket} data points per market`,
        blockers: densityScore < 50 ? ['Need more data points per market'] : undefined
    });
    // Factor 3: Source diversity
    const sourceScore = Math.min(100, (context.sourceCount / 20) * 100);
    factors.push({
        factor: 'Source Diversity',
        score: sourceScore,
        weight: 0.15,
        notes: `${context.sourceCount} unique sources`,
        blockers: sourceScore < 50 ? ['Need more diverse sources'] : undefined
    });
    // Factor 4: Source reliability
    const reliabilityScore = context.avgSourceReliability * 100;
    factors.push({
        factor: 'Source Reliability',
        score: reliabilityScore,
        weight: 0.15,
        notes: `Average reliability: ${(context.avgSourceReliability * 100).toFixed(0)}%`,
        blockers: reliabilityScore < 50 ? ['Source reliability too low'] : undefined
    });
    // Factor 5: Historical data
    const historyScore = Math.min(100, (context.historicalSnapshotCount / 1000) * 100);
    factors.push({
        factor: 'Historical Snapshots',
        score: historyScore,
        weight: 0.1,
        notes: `${context.historicalSnapshotCount} historical snapshots`,
        blockers: historyScore < 50 ? ['Need more historical data'] : undefined
    });
    // Factor 6: Calibration data
    const calibrationScore = context.calibrationDataAvailable ? 100 : 0;
    factors.push({
        factor: 'Calibration Data',
        score: calibrationScore,
        weight: 0.1,
        notes: context.calibrationDataAvailable ? 'Calibration data available' : 'No calibration data',
        blockers: !context.calibrationDataAvailable ? ['Need calibration tracking'] : undefined
    });
    // Compute weighted score
    const totalWeight = factors.reduce((sum, f) => sum + f.weight, 0);
    const weightedScore = factors.reduce((sum, f) => sum + (f.score * f.weight), 0) / totalWeight;
    // Generate TODOs
    const todos = [
        'TODO: Define minimum sample size for learning activation',
        'TODO: Implement calibration tracking infrastructure',
        'TODO: Design weight update algorithm (with bounds)',
        'TODO: Build A/B testing framework for learning experiments',
        'TODO: Create rollback mechanism for learned weights',
        'TODO: Establish human oversight for weight changes'
    ];
    // Add blocker-specific TODOs
    for (const factor of factors) {
        if (factor.blockers) {
            for (const blocker of factor.blockers) {
                todos.push(`TODO: ${blocker}`);
            }
        }
    }
    const metadata = {
        learningEnabled: false, // ALWAYS false
        learningReadinessScore: Math.round(weightedScore),
        readinessFactors: factors,
        computedAt: Date.now(),
        implementationTodos: todos
    };
    // Log for audit
    firebase_functions_1.logger.info('[LearningScaffold] Computed readiness (NOT ENABLED)', {
        readinessScore: metadata.learningReadinessScore,
        learningEnabled: false,
        factorCount: factors.length
    });
    return metadata;
}
// ============================================================
// PLACEHOLDER FUNCTIONS (All No-Ops)
// ============================================================
/**
 * PLACEHOLDER: Would update indicator weights.
 * CURRENTLY: Does nothing, logs attempt.
 */
function updateIndicatorWeight(indicatorId, newWeight, reason) {
    firebase_functions_1.logger.warn('[LearningScaffold] BLOCKED: Attempted weight update', {
        indicatorId,
        attemptedWeight: newWeight,
        reason,
        blocked: true,
        message: 'Learning is disabled. Weight updates are not permitted.'
    });
    return {
        success: false,
        message: 'Learning is disabled. Weight updates are not permitted.'
    };
}
/**
 * PLACEHOLDER: Would update source reliability.
 * CURRENTLY: Does nothing, logs attempt.
 */
function updateSourceReliability(sourceId, newReliability, reason) {
    firebase_functions_1.logger.warn('[LearningScaffold] BLOCKED: Attempted reliability update', {
        sourceId,
        attemptedReliability: newReliability,
        reason,
        blocked: true,
        message: 'Learning is disabled. Reliability updates are not permitted.'
    });
    return {
        success: false,
        message: 'Learning is disabled. Reliability updates are not permitted.'
    };
}
/**
 * PLACEHOLDER: Would apply calibration adjustment.
 * CURRENTLY: Does nothing, logs attempt.
 */
function applyCalibrationAdjustment(marketId, adjustment, basis) {
    firebase_functions_1.logger.warn('[LearningScaffold] BLOCKED: Attempted calibration adjustment', {
        marketId,
        attemptedAdjustment: adjustment,
        basis,
        blocked: true,
        message: 'Learning is disabled. Calibration adjustments are not permitted.'
    });
    return {
        success: false,
        message: 'Learning is disabled. Calibration adjustments are not permitted.'
    };
}
// ============================================================
// FUTURE CONFIG (All Disabled)
// ============================================================
/**
 * Get the future learning configuration.
 * ALL OPTIONS ARE DISABLED.
 */
function getFutureLearningConfig() {
    return {
        calibration: {
            enabled: false,
            minSamplesRequired: 100, // Placeholder
            lookbackDays: 90 // Placeholder
        },
        indicatorWeights: {
            enabled: false,
            updateFrequency: 'never',
            maxAdjustment: 0.1 // Placeholder
        },
        sourceReliability: {
            enabled: false,
            trackAccuracy: true, // Could track without learning
            adjustWeights: false
        }
    };
}
// ============================================================
// AUDIT EXPORT
// ============================================================
/**
 * Export learning scaffold status for audit.
 */
function exportLearningScaffoldStatus() {
    return {
        learningEnabled: false,
        message: 'Learning is DISABLED. This is a scaffold only.',
        invariants: [
            'learningEnabled = false ALWAYS',
            'No weight updates permitted',
            'No auto-calibration permitted',
            'No reinforcement learning',
            'No neural networks',
            'No embedding similarity inference',
            'No graph DBs'
        ],
        timestamp: Date.now()
    };
}
// ============================================================
// TYPE GUARDS
// ============================================================
/**
 * Assert that learning is disabled.
 * Throws if somehow enabled (should never happen).
 */
function assertLearningDisabled() {
    if (LEARNING_ENABLED) {
        // This should NEVER execute
        throw new Error('CRITICAL: Learning was enabled in violation of invariants. ' +
            'This is a code bug that must be fixed immediately.');
    }
}
//# sourceMappingURL=learning-scaffold.js.map