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
/**
 * Check if learning is enabled.
 * ALWAYS returns false.
 */
export declare function isLearningEnabled(): boolean;
export interface LearningMetadata {
    /**
     * ALWAYS false. Learning is not implemented.
     */
    learningEnabled: false;
    /**
     * Readiness score for potential future learning.
     * 0-100 scale measuring data quality.
     * THIS DOES NOT ENABLE ANYTHING.
     */
    learningReadinessScore: number;
    /**
     * Factors contributing to readiness.
     * For audit purposes only.
     */
    readinessFactors: LearningReadinessFactor[];
    /**
     * When this metadata was computed.
     */
    computedAt: number;
    /**
     * TODO items for learning implementation.
     */
    implementationTodos: string[];
}
export interface LearningReadinessFactor {
    factor: string;
    score: number;
    weight: number;
    notes: string;
    blockers?: string[];
}
export interface FutureLearningConfig {
    /**
     * Placeholder for future configuration.
     * ALL FIELDS ARE INACTIVE.
     */
    calibration: {
        enabled: false;
        minSamplesRequired: number;
        lookbackDays: number;
    };
    indicatorWeights: {
        enabled: false;
        updateFrequency: 'never';
        maxAdjustment: number;
    };
    sourceReliability: {
        enabled: false;
        trackAccuracy: boolean;
        adjustWeights: false;
    };
}
/**
 * Compute learning readiness score.
 *
 * INVARIANT: This DOES NOT enable learning
 * INVARIANT: This is for audit/planning purposes only
 */
export declare function computeLearningReadiness(context: {
    resolvedMarketCount: number;
    avgDataPointsPerMarket: number;
    sourceCount: number;
    avgSourceReliability: number;
    historicalSnapshotCount: number;
    calibrationDataAvailable: boolean;
}): LearningMetadata;
/**
 * PLACEHOLDER: Would update indicator weights.
 * CURRENTLY: Does nothing, logs attempt.
 */
export declare function updateIndicatorWeight(indicatorId: string, newWeight: number, reason: string): {
    success: false;
    message: string;
};
/**
 * PLACEHOLDER: Would update source reliability.
 * CURRENTLY: Does nothing, logs attempt.
 */
export declare function updateSourceReliability(sourceId: string, newReliability: number, reason: string): {
    success: false;
    message: string;
};
/**
 * PLACEHOLDER: Would apply calibration adjustment.
 * CURRENTLY: Does nothing, logs attempt.
 */
export declare function applyCalibrationAdjustment(marketId: string, adjustment: number, basis: string): {
    success: false;
    message: string;
};
/**
 * Get the future learning configuration.
 * ALL OPTIONS ARE DISABLED.
 */
export declare function getFutureLearningConfig(): FutureLearningConfig;
/**
 * Export learning scaffold status for audit.
 */
export declare function exportLearningScaffoldStatus(): {
    learningEnabled: false;
    message: string;
    invariants: string[];
    timestamp: number;
};
/**
 * Assert that learning is disabled.
 * Throws if somehow enabled (should never happen).
 */
export declare function assertLearningDisabled(): void;
//# sourceMappingURL=learning-scaffold.d.ts.map