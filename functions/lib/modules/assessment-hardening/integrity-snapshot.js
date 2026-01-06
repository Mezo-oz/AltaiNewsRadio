"use strict";
/**
 * ASSESSMENT HARDENING - INTEGRITY SNAPSHOT
 *
 * Daily snapshot generation and storage.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateDailySnapshot = generateDailySnapshot;
exports.saveSnapshot = saveSnapshot;
exports.getRecentSnapshots = getRecentSnapshots;
exports.formatSnapshotForLog = formatSnapshotForLog;
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
const types_scoring_1 = require("./types-scoring");
const integrity_metrics_1 = require("./integrity-metrics");
// ═══════════════════════════════════════════════════════════════════════════════
// HEALTH FLAGS
// ═══════════════════════════════════════════════════════════════════════════════
async function detectHealthFlags() {
    try {
        const db = (0, utils_1.getDb)();
        const countries = ['ukraine', 'russia', 'israel', 'gaza', 'iran', 'yemen', 'taiwan', 'venezuela'];
        const staleCountries = [];
        const anomalies = [];
        const oneDayAgo = Date.now() - (24 * 60 * 60 * 1000);
        for (const country of countries) {
            const packetsRef = db.ref(`osint_packets/${country}/packets`);
            const snapshot = await packetsRef
                .orderByChild('timestamp')
                .startAt(oneDayAgo)
                .limitToFirst(1)
                .once('value');
            if (!snapshot.exists()) {
                staleCountries.push(country);
            }
        }
        if (staleCountries.length > countries.length / 2) {
            anomalies.push('MAJORITY_COUNTRIES_STALE');
        }
        return { staleCountries, silentSources: [], anomalies };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[IntegritySnapshot] Health flags failed: ${error.message}`);
        return { staleCountries: [], silentSources: [], anomalies: ['HEALTH_CHECK_FAILED'] };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// SNAPSHOT GENERATION
// ═══════════════════════════════════════════════════════════════════════════════
async function generateDailySnapshot() {
    const assessmentMetrics = await (0, integrity_metrics_1.getAssessmentMetrics)();
    const proposalMetrics = await (0, integrity_metrics_1.getProposalMetrics)();
    const ingestionMetrics = await (0, integrity_metrics_1.getIngestionMetrics)();
    const healthFlags = await detectHealthFlags();
    const fallbackRate = assessmentMetrics.totalAssessments > 0
        ? (assessmentMetrics.fallbackCount / assessmentMetrics.totalAssessments) * 100 : 0;
    const deepCost = (assessmentMetrics.totalAssessments - assessmentMetrics.fallbackCount) * types_scoring_1.COST_ESTIMATES.DEEP_ASSESSMENT_USD;
    const fallbackCost = assessmentMetrics.fallbackCount * types_scoring_1.COST_ESTIMATES.FALLBACK_ASSESSMENT_USD;
    const estimatedCostUsd = deepCost + fallbackCost;
    const totalMarkets = 50; // TODO: Get actual count
    const visibleMarkets = assessmentMetrics.marketsAssessed;
    const hiddenLowCoverage = assessmentMetrics.marketsSkippedLowEvidence;
    const hiddenPolicy = assessmentMetrics.marketsSkippedPolicy;
    return {
        date: new Date().toISOString().split('T')[0],
        assessments: {
            marketsAssessed: assessmentMetrics.marketsAssessed,
            marketsSkippedLowEvidence: assessmentMetrics.marketsSkippedLowEvidence,
            marketsSkippedPolicy: assessmentMetrics.marketsSkippedPolicy,
            fallbackRate: Math.round(fallbackRate * 10) / 10,
            estimatedCostUsd: Math.round(estimatedCostUsd * 100) / 100
        },
        freshness: {
            freshnessSLO: visibleMarkets > 0 ? 100 : 0, // TODO: Compute properly
            sloWindowHours: 24,
            assessmentLagP95: 0, // TODO: Compute properly
            marketsMeetingSLO: visibleMarkets,
            marketsFailingSLO: hiddenLowCoverage + hiddenPolicy,
            oldestAssessmentAgeHours: 0 // TODO: Compute properly
        },
        proposals: proposalMetrics,
        ingestion: ingestionMetrics,
        flags: healthFlags,
        uiVisibility: {
            totalMarkets,
            visibleMarkets,
            hiddenLowCoverage,
            hiddenPolicy,
            displayLine: `Showing ${visibleMarkets} markets (${hiddenLowCoverage + hiddenPolicy} hidden due to low coverage)`
        },
        generatedAt: new Date().toISOString()
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// STORAGE
// ═══════════════════════════════════════════════════════════════════════════════
async function saveSnapshot(snapshot) {
    try {
        const db = (0, utils_1.getDb)();
        const path = `integrity_snapshots/${snapshot.date}`;
        await db.ref(path).set(snapshot);
        firebase_functions_1.logger.info(`[IntegritySnapshot] Saved for ${snapshot.date}`);
    }
    catch (error) {
        firebase_functions_1.logger.error(`[IntegritySnapshot] Save failed: ${error.message}`);
    }
}
async function getRecentSnapshots(days = 7) {
    try {
        const db = (0, utils_1.getDb)();
        const snapshot = await db.ref('integrity_snapshots')
            .orderByKey()
            .limitToLast(days)
            .once('value');
        if (!snapshot.exists())
            return [];
        const snapshots = [];
        snapshot.forEach((child) => { snapshots.push(child.val()); });
        return snapshots.reverse();
    }
    catch (error) {
        firebase_functions_1.logger.error(`[IntegritySnapshot] Get recent failed: ${error.message}`);
        return [];
    }
}
function formatSnapshotForLog(snapshot) {
    return [
        `═══ SNAPSHOT: ${snapshot.date} ═══`,
        `Assessed: ${snapshot.assessments.marketsAssessed} | Skipped: ${snapshot.assessments.marketsSkippedLowEvidence}`,
        `Fallback: ${snapshot.assessments.fallbackRate}% | Cost: $${snapshot.assessments.estimatedCostUsd}`,
        `Pending proposals: ${snapshot.proposals.pendingProposals}`,
        `Packets today: ${snapshot.ingestion.packetsReceivedToday}`,
        `Stale: ${snapshot.flags.staleCountries.join(', ') || 'none'}`
    ].join('\n');
}
//# sourceMappingURL=integrity-snapshot.js.map