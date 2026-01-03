"use strict";
/**
 * Probability Snapshot Diffing
 *
 * AUDIT ONLY - Does not affect scoring or learning
 *
 * Purpose:
 * - Track probability changes between snapshots
 * - Record change reasons for audit trail
 * - Enable historical analysis
 *
 * INVARIANT: This module does NOT affect scoring
 * INVARIANT: This module does NOT enable learning
 * INVARIANT: All data is for audit purposes only
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeSnapshotDiff = computeSnapshotDiff;
exports.generateChangeReason = generateChangeReason;
exports.storeDiffAuditRecord = storeDiffAuditRecord;
exports.getMarketDiffHistory = getMarketDiffHistory;
exports.getDiffsByTag = getDiffsByTag;
exports.getExtremeChanges = getExtremeChanges;
exports.formatDiffForDisplay = formatDiffForDisplay;
exports.formatDiffTimeline = formatDiffTimeline;
exports.createProbabilitySnapshot = createProbabilitySnapshot;
exports.analyzeMarketVolatility = analyzeMarketVolatility;
exports.getDiffStatsSummary = getDiffStatsSummary;
const firebase_functions_1 = require("firebase-functions");
// ============================================================
// CHANGE MAGNITUDE THRESHOLDS
// ============================================================
const MAGNITUDE_THRESHOLDS = {
    trivial: 2, // < 2pp change
    minor: 5, // 2-5pp change
    moderate: 10, // 5-10pp change
    major: 20, // 10-20pp change
    extreme: 20 // > 20pp change
};
// ============================================================
// CORE DIFFING LOGIC
// ============================================================
/**
 * Compute the diff between two probability snapshots.
 *
 * INVARIANT: Audit only - does not affect any scoring
 */
function computeSnapshotDiff(previous, current, changeReason = 'Assessment updated') {
    const delta = current.probability - previous.probability;
    const absoluteDelta = Math.abs(delta);
    // Determine direction
    let direction;
    if (delta > 0.5)
        direction = 'up';
    else if (delta < -0.5)
        direction = 'down';
    else
        direction = 'unchanged';
    // Determine magnitude
    let changeMagnitude;
    if (absoluteDelta < MAGNITUDE_THRESHOLDS.trivial) {
        changeMagnitude = 'trivial';
    }
    else if (absoluteDelta < MAGNITUDE_THRESHOLDS.minor) {
        changeMagnitude = 'minor';
    }
    else if (absoluteDelta < MAGNITUDE_THRESHOLDS.moderate) {
        changeMagnitude = 'moderate';
    }
    else if (absoluteDelta < MAGNITUDE_THRESHOLDS.major) {
        changeMagnitude = 'major';
    }
    else {
        changeMagnitude = 'extreme';
    }
    const diff = {
        marketId: current.marketId,
        region: current.region,
        previousProbability: previous.probability,
        currentProbability: current.probability,
        delta,
        absoluteDelta,
        direction,
        changeReason,
        changeMagnitude,
        previousTimestamp: previous.timestamp,
        currentTimestamp: current.timestamp,
        timeDeltaMs: current.timestamp - previous.timestamp,
        previousSnapshotId: previous.snapshotId,
        currentSnapshotId: current.snapshotId,
        auditMetadata: {
            diffComputedAt: Date.now(),
            previousModel: previous.model,
            currentModel: current.model,
            confidenceChanged: previous.confidence !== current.confidence
        }
    };
    // Log for audit trail
    firebase_functions_1.logger.info('[SnapshotDiff] Computed diff', {
        marketId: current.marketId,
        delta,
        direction,
        changeMagnitude,
        previousProb: previous.probability,
        currentProb: current.probability
    });
    return diff;
}
/**
 * Generate a human-readable change reason from diff context.
 */
function generateChangeReason(diff, context) {
    const parts = [];
    // Direction
    if (diff.direction === 'up') {
        parts.push(`Probability increased by ${diff.absoluteDelta.toFixed(1)}pp`);
    }
    else if (diff.direction === 'down') {
        parts.push(`Probability decreased by ${diff.absoluteDelta.toFixed(1)}pp`);
    }
    else {
        parts.push('Probability unchanged');
    }
    // Context-based reasons
    if (context) {
        if (context.newIntelCount && context.newIntelCount > 0) {
            parts.push(`(${context.newIntelCount} new intel items)`);
        }
        if (context.modelChanged) {
            parts.push('(model version changed)');
        }
        if (context.indicatorsTriggered && context.indicatorsTriggered.length > 0) {
            parts.push(`(indicators: ${context.indicatorsTriggered.slice(0, 3).join(', ')})`);
        }
        if (context.marketPriceChanged) {
            parts.push('(Polymarket price moved)');
        }
    }
    return parts.join(' ');
}
// ============================================================
// AUDIT RECORD MANAGEMENT
// ============================================================
// In-memory audit store (would be replaced with DB in production)
const auditRecords = new Map();
/**
 * Store a diff audit record.
 *
 * INVARIANT: Audit only - no scoring impact
 */
function storeDiffAuditRecord(diff, tags = []) {
    const diffId = `diff-${diff.marketId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const record = {
        diffId,
        diff,
        createdAt: Date.now(),
        tags
    };
    // Store by market
    const marketRecords = auditRecords.get(diff.marketId) || [];
    marketRecords.push(record);
    auditRecords.set(diff.marketId, marketRecords);
    firebase_functions_1.logger.info('[SnapshotDiff] Stored audit record', {
        diffId,
        marketId: diff.marketId,
        delta: diff.delta,
        tags
    });
    return record;
}
/**
 * Get audit records for a market.
 */
function getMarketDiffHistory(marketId, limit = 50) {
    const records = auditRecords.get(marketId) || [];
    return records.slice(-limit);
}
/**
 * Get all records with a specific tag.
 */
function getDiffsByTag(tag) {
    const results = [];
    for (const records of auditRecords.values()) {
        for (const record of records) {
            if (record.tags.includes(tag)) {
                results.push(record);
            }
        }
    }
    return results;
}
/**
 * Get all "extreme" changes for review.
 */
function getExtremeChanges() {
    const results = [];
    for (const records of auditRecords.values()) {
        for (const record of records) {
            if (record.diff.changeMagnitude === 'extreme') {
                results.push(record);
            }
        }
    }
    return results;
}
// ============================================================
// FORMATTING FOR DISPLAY
// ============================================================
/**
 * Format a diff for display in assessment output.
 */
function formatDiffForDisplay(diff) {
    const arrow = diff.direction === 'up' ? '↑' : diff.direction === 'down' ? '↓' : '→';
    const emoji = diff.changeMagnitude === 'extreme' ? '🚨' :
        diff.changeMagnitude === 'major' ? '⚠️' :
            diff.changeMagnitude === 'moderate' ? '📊' : '📉';
    return `${emoji} ${diff.previousProbability}% ${arrow} ${diff.currentProbability}% ` +
        `(${diff.delta > 0 ? '+' : ''}${diff.delta.toFixed(1)}pp, ${diff.changeMagnitude})`;
}
/**
 * Format diff history as a timeline.
 */
function formatDiffTimeline(records) {
    if (records.length === 0) {
        return 'No probability change history available.';
    }
    const lines = ['=== PROBABILITY CHANGE TIMELINE ==='];
    for (const record of records.slice(-10)) { // Last 10 changes
        const date = new Date(record.diff.currentTimestamp).toISOString().split('T')[0];
        lines.push(`${date}: ${formatDiffForDisplay(record.diff)}`);
        if (record.diff.changeReason) {
            lines.push(`         ${record.diff.changeReason}`);
        }
    }
    return lines.join('\n');
}
// ============================================================
// SNAPSHOT CREATION HELPER
// ============================================================
/**
 * Create a probability snapshot with all required fields.
 */
function createProbabilitySnapshot(marketId, region, probability, polymarketProb, confidence, model) {
    return {
        marketId,
        region,
        probability,
        polymarketProb,
        confidence,
        timestamp: Date.now(),
        model,
        snapshotId: `snap-${marketId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    };
}
// ============================================================
// ANALYSIS HELPERS (Audit Only)
// ============================================================
/**
 * Analyze volatility of a market's probability over time.
 *
 * INVARIANT: Analysis only - does not affect anything
 */
function analyzeMarketVolatility(marketId) {
    const records = getMarketDiffHistory(marketId);
    if (records.length === 0) {
        return {
            averageDelta: 0,
            maxDelta: 0,
            changeCount: 0,
            volatilityLevel: 'stable'
        };
    }
    const deltas = records.map(r => r.diff.absoluteDelta);
    const averageDelta = deltas.reduce((a, b) => a + b, 0) / deltas.length;
    const maxDelta = Math.max(...deltas);
    let volatilityLevel;
    if (averageDelta < 5)
        volatilityLevel = 'stable';
    else if (averageDelta < 15)
        volatilityLevel = 'moderate';
    else
        volatilityLevel = 'volatile';
    return {
        averageDelta,
        maxDelta,
        changeCount: records.length,
        volatilityLevel
    };
}
/**
 * Get summary statistics for all tracked markets.
 *
 * INVARIANT: Statistics only - does not affect anything
 */
function getDiffStatsSummary() {
    let totalDiffs = 0;
    let extremeChanges = 0;
    let totalAbsoluteDelta = 0;
    for (const records of auditRecords.values()) {
        totalDiffs += records.length;
        for (const record of records) {
            totalAbsoluteDelta += record.diff.absoluteDelta;
            if (record.diff.changeMagnitude === 'extreme') {
                extremeChanges++;
            }
        }
    }
    return {
        totalMarkets: auditRecords.size,
        totalDiffs,
        extremeChanges,
        averageAbsoluteDelta: totalDiffs > 0 ? totalAbsoluteDelta / totalDiffs : 0
    };
}
//# sourceMappingURL=snapshot-diffing.js.map