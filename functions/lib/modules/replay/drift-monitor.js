"use strict";
/**
 * DRIFT MONITOR
 *
 * Records and queries assessment run data for drift monitoring.
 *
 * SAFETY: This module is READ-ONLY with respect to:
 * - Decision logic
 * - Model parameters
 * - Base rates
 *
 * All writes go to /runs/{runId} - an isolated audit path.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordAssessmentRun = recordAssessmentRun;
exports.getRunsByMarket = getRunsByMarket;
exports.getRunsByDateRange = getRunsByDateRange;
exports.computeDailyMetrics = computeDailyMetrics;
exports.getDailyMetrics = getDailyMetrics;
const firebase_functions_1 = require("firebase-functions");
const uuid_1 = require("uuid");
const utils_1 = require("../../utils");
// Current code version
const MODEL_VERSION = '4.4.0';
/**
 * Record an assessment run for drift monitoring.
 *
 * Call this at the end of every assessment to build the drift monitoring dataset.
 * This is APPEND-ONLY and does not modify any existing data.
 */
async function recordAssessmentRun(params) {
    var _a, _b;
    const runId = (0, uuid_1.v4)();
    const db = (0, utils_1.getDb)();
    const record = {
        runId,
        marketId: params.marketId,
        region: params.region,
        timestamp: new Date().toISOString(),
        baseRate: params.baseRate,
        delta: params.delta,
        finalProb: params.finalProb,
        confidence: params.confidence,
        evidenceCount: params.evidenceCount,
        tierCounts: params.tierCounts,
        advisoryBands: {
            novelty: ((_a = params.advisoryBands) === null || _a === void 0 ? void 0 : _a.novelty) || 'none',
            diversity: ((_b = params.advisoryBands) === null || _b === void 0 ? void 0 : _b.diversity) || 'none',
        },
        ragStats: params.ragStats || {
            enabled: false,
            contextCount: 0,
            retrievalTimeMs: 0,
        },
        modelVersion: MODEL_VERSION,
    };
    // Write to isolated /runs/ path
    await db.ref(`runs/${runId}`).set(record);
    firebase_functions_1.logger.info('[DriftMonitor] Recorded assessment run', {
        runId,
        marketId: params.marketId,
        delta: params.delta,
    });
    return runId;
}
/**
 * Get all runs for a specific market.
 */
async function getRunsByMarket(marketId) {
    const db = (0, utils_1.getDb)();
    const snap = await db.ref('runs')
        .orderByChild('marketId')
        .equalTo(marketId)
        .once('value');
    const data = snap.val();
    if (!data)
        return [];
    return Object.values(data);
}
/**
 * Get all runs within a date range.
 */
async function getRunsByDateRange(startDate, endDate) {
    const db = (0, utils_1.getDb)();
    const snap = await db.ref('runs')
        .orderByChild('timestamp')
        .startAt(startDate)
        .endAt(endDate)
        .once('value');
    const data = snap.val();
    if (!data)
        return [];
    return Object.values(data);
}
/**
 * Compute daily aggregate metrics for drift monitoring.
 *
 * This is called by a scheduled job to aggregate /runs/ data into /metrics/daily/.
 * It is READ-ONLY with respect to the original run data.
 */
async function computeDailyMetrics(date) {
    const db = (0, utils_1.getDb)();
    // Get all runs for the date
    const startOfDay = `${date}T00:00:00.000Z`;
    const endOfDay = `${date}T23:59:59.999Z`;
    const runs = await getRunsByDateRange(startOfDay, endOfDay);
    if (runs.length === 0) {
        return {
            date,
            runCount: 0,
            meanDelta: 0,
            stdDelta: 0,
            pctHighConfidence: 0,
            pctLargeDelta: 0,
            advisoryMentionRates: { noveltyMentioned: 0, diversityMentioned: 0 },
            runFullRate: 0,
            computedAt: new Date().toISOString(),
        };
    }
    // Compute statistics
    const deltas = runs.map(r => r.delta);
    const meanDelta = deltas.reduce((a, b) => a + b, 0) / deltas.length;
    const variance = deltas.reduce((sum, d) => sum + Math.pow(d - meanDelta, 2), 0) / deltas.length;
    const stdDelta = Math.sqrt(variance);
    const highConfidenceCount = runs.filter(r => r.confidence === 'high').length;
    const largeDeltaCount = runs.filter(r => Math.abs(r.delta) > 10).length;
    const noveltyMentioned = runs.filter(r => { var _a; return ((_a = r.advisoryBands) === null || _a === void 0 ? void 0 : _a.novelty) && r.advisoryBands.novelty !== 'none'; }).length;
    const diversityMentioned = runs.filter(r => { var _a; return ((_a = r.advisoryBands) === null || _a === void 0 ? void 0 : _a.diversity) && r.advisoryBands.diversity !== 'none'; }).length;
    // Full assessment rate (runs with evidence)
    const fullRunCount = runs.filter(r => r.evidenceCount > 0).length;
    const metrics = {
        date,
        runCount: runs.length,
        meanDelta: Math.round(meanDelta * 100) / 100,
        stdDelta: Math.round(stdDelta * 100) / 100,
        pctHighConfidence: Math.round((highConfidenceCount / runs.length) * 100),
        pctLargeDelta: Math.round((largeDeltaCount / runs.length) * 100),
        advisoryMentionRates: {
            noveltyMentioned: Math.round((noveltyMentioned / runs.length) * 100),
            diversityMentioned: Math.round((diversityMentioned / runs.length) * 100),
        },
        runFullRate: Math.round((fullRunCount / runs.length) * 100),
        computedAt: new Date().toISOString(),
    };
    // Store in metrics path
    await db.ref(`metrics/daily/${date}`).set(metrics);
    firebase_functions_1.logger.info('[DriftMonitor] Computed daily metrics', {
        date,
        runCount: metrics.runCount,
        meanDelta: metrics.meanDelta,
    });
    return metrics;
}
/**
 * Get daily metrics for a date range.
 */
async function getDailyMetrics(startDate, endDate) {
    const db = (0, utils_1.getDb)();
    const snap = await db.ref('metrics/daily')
        .orderByKey()
        .startAt(startDate)
        .endAt(endDate)
        .once('value');
    const data = snap.val();
    if (!data)
        return [];
    return Object.values(data);
}
//# sourceMappingURL=drift-monitor.js.map