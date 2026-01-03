"use strict";
/**
 * Shadow Statistics Module for Precursor Evidence Tier
 *
 * ╔═══════════════════════════════════════════════════════════════════════════╗
 * ║  Shadow statistics are observational only. Any code that reads from       ║
 * ║  shadow namespaces during assessment execution is a critical bug.         ║
 * ╚═══════════════════════════════════════════════════════════════════════════╝
 *
 * This module provides WRITE-ONLY logging for future offline analysis of
 * precursor tier effectiveness. It is a "flight data recorder" not a control system.
 *
 * INVARIANTS:
 * - MUST be write-only
 * - MUST NEVER be read during assessment execution
 * - MUST NOT affect any assessment logic
 * - MUST be side-effect free
 * - MUST be easy to disable
 *
 * If shadow stats were silently deleted tomorrow, the system would behave
 * exactly the same. That is the bar.
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SHADOW_PATHS = exports.SHADOW_STATS_ENABLED = void 0;
exports.writePrecursorSnapshot = writePrecursorSnapshot;
exports.writeTierTransition = writeTierTransition;
exports.writeOutcomeReconciliation = writeOutcomeReconciliation;
exports.buildPrecursorSnapshot = buildPrecursorSnapshot;
exports.inferTransitionTrigger = inferTransitionTrigger;
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../../utils");
// ============================================================
// CONFIGURATION
// ============================================================
/**
 * Global flag to enable/disable shadow statistics.
 * Can be disabled without any effect on system behavior.
 */
exports.SHADOW_STATS_ENABLED = true;
/**
 * Storage paths for shadow statistics.
 * These paths must NEVER be queried during assessment.
 */
exports.SHADOW_PATHS = {
    /** Per-assessment precursor snapshots */
    PRECURSOR: '/system/shadow/precursor',
    /** Tier transition events */
    TIERS: '/system/shadow/tiers',
    /** Outcome reconciliation records */
    OUTCOMES: '/system/shadow/outcomes'
};
// ============================================================
// WRITE FUNCTIONS (APPEND-ONLY)
// ============================================================
/**
 * Write a precursor snapshot record.
 *
 * MUST be called ONLY after:
 * 1. Final output is frozen
 * 2. Assessment is written to Firebase
 * 3. Audit is written
 *
 * @param record - Precursor snapshot data
 */
async function writePrecursorSnapshot(record) {
    if (!exports.SHADOW_STATS_ENABLED) {
        return;
    }
    try {
        const db = (0, utils_1.getDb)();
        const path = `${exports.SHADOW_PATHS.PRECURSOR}/${record.region}/${record.marketId}/${record.runId}`;
        await db.ref(path).set(Object.assign(Object.assign({}, record), { _writtenAt: Date.now() }));
        firebase_functions_1.logger.debug('[ShadowStats] Precursor snapshot written', {
            marketId: record.marketId,
            tier: record.evidenceTier
        });
    }
    catch (error) {
        // Shadow stats failures must not affect main flow
        firebase_functions_1.logger.warn('[ShadowStats] Failed to write precursor snapshot', {
            marketId: record.marketId,
            error: error.message
        });
    }
}
/**
 * Write a tier transition record.
 *
 * MUST be called ONLY after assessment is complete.
 *
 * @param record - Tier transition data
 */
async function writeTierTransition(record) {
    if (!exports.SHADOW_STATS_ENABLED) {
        return;
    }
    try {
        const db = (0, utils_1.getDb)();
        const transitionId = `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const path = `${exports.SHADOW_PATHS.TIERS}/${record.region}/${record.marketId}/${transitionId}`;
        await db.ref(path).set(Object.assign(Object.assign({}, record), { _writtenAt: Date.now() }));
        firebase_functions_1.logger.debug('[ShadowStats] Tier transition written', {
            marketId: record.marketId,
            from: record.fromTier,
            to: record.toTier
        });
    }
    catch (error) {
        firebase_functions_1.logger.warn('[ShadowStats] Failed to write tier transition', {
            marketId: record.marketId,
            error: error.message
        });
    }
}
/**
 * Write an outcome reconciliation record.
 *
 * MUST be called ONLY when market resolves or expires.
 *
 * @param record - Outcome reconciliation data
 */
async function writeOutcomeReconciliation(record) {
    if (!exports.SHADOW_STATS_ENABLED) {
        return;
    }
    try {
        const db = (0, utils_1.getDb)();
        const path = `${exports.SHADOW_PATHS.OUTCOMES}/${record.region}/${record.marketId}`;
        await db.ref(path).set(Object.assign(Object.assign({}, record), { _writtenAt: Date.now() }));
        firebase_functions_1.logger.debug('[ShadowStats] Outcome reconciliation written', {
            marketId: record.marketId,
            outcome: record.finalOutcome
        });
    }
    catch (error) {
        firebase_functions_1.logger.warn('[ShadowStats] Failed to write outcome reconciliation', {
            marketId: record.marketId,
            error: error.message
        });
    }
}
// ============================================================
// HELPER FUNCTIONS
// ============================================================
/**
 * Build a precursor snapshot record from assessment data.
 *
 * @param marketId - Market identifier
 * @param region - Region code
 * @param tier - Evidence tier
 * @param marketClass - Market classification
 * @param signals - Precursor signals (if any)
 * @param bounds - Probability bounds (if PRECURSOR_ONLY)
 * @param assessment - Assessment output (if any)
 * @param scoring - Scoring statistics
 * @param flags - Warning flags
 */
function buildPrecursorSnapshot(marketId, region, tier, marketClass, signals, bounds, assessment, scoring, flags) {
    // Count signal types
    const signalTypes = {};
    for (const signal of signals) {
        signalTypes[signal.type] = (signalTypes[signal.type] || 0) + 1;
    }
    const runId = `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    return {
        marketId,
        region,
        timestamp: new Date().toISOString(),
        runId,
        evidenceTier: tier,
        marketClass,
        signalStats: {
            signalCount: signals.length,
            signalTypes,
            avgCredibility: (scoring === null || scoring === void 0 ? void 0 : scoring.avgCredibility) || 0,
            netScore: (scoring === null || scoring === void 0 ? void 0 : scoring.netScore) || 0,
            upScore: (scoring === null || scoring === void 0 ? void 0 : scoring.upScore) || 0,
            downScore: (scoring === null || scoring === void 0 ? void 0 : scoring.downScore) || 0,
            distinctSources: (scoring === null || scoring === void 0 ? void 0 : scoring.distinctSources) || 0,
            maxSingleSourceContribution: (scoring === null || scoring === void 0 ? void 0 : scoring.maxSingleSourceContribution) || 0
        },
        bounds: bounds ? {
            min: bounds.min,
            max: bounds.max,
            boundPressure: undefined // Added by caller if available
        } : undefined,
        assessment: assessment ? {
            probability: assessment.probability / 100, // Normalize to 0-1
            confidence: assessment.confidence,
            pricingSignal: assessment.pricingSignal
        } : undefined,
        flags
    };
}
/**
 * Determine transition trigger from tier change.
 */
function inferTransitionTrigger(fromTier, toTier, confirmatoryMatches, signalCount) {
    if (toTier === 'CONFIRMATORY' && confirmatoryMatches > 0) {
        return 'confirmatory_pattern_match';
    }
    if (toTier === 'PRECURSOR_ONLY' && signalCount > 0) {
        return 'precursor_signals_found';
    }
    if (toTier === 'NONE' && fromTier !== 'NONE') {
        return 'signals_expired';
    }
    return 'unknown';
}
//# sourceMappingURL=shadow-stats.js.map