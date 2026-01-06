"use strict";
/**
 * ASSESSMENT HARDENING - INTEGRITY METRICS
 *
 * Metric collection for daily integrity snapshots.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAssessmentMetrics = getAssessmentMetrics;
exports.getProposalMetrics = getProposalMetrics;
exports.getIngestionMetrics = getIngestionMetrics;
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
// ═══════════════════════════════════════════════════════════════════════════════
// ASSESSMENT METRICS
// ═══════════════════════════════════════════════════════════════════════════════
async function getAssessmentMetrics() {
    try {
        const db = (0, utils_1.getDb)();
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const logsRef = db.ref('assessment_logs');
        const snapshot = await logsRef
            .orderByChild('timestamp')
            .startAt(todayStart.getTime())
            .once('value');
        if (!snapshot.exists()) {
            return {
                marketsAssessed: 0,
                marketsSkippedLowEvidence: 0,
                marketsSkippedPolicy: 0,
                fallbackCount: 0,
                totalAssessments: 0
            };
        }
        const assessedMarkets = new Set();
        let skippedLowEvidence = 0;
        let skippedPolicy = 0;
        let fallbackCount = 0;
        let totalAssessments = 0;
        snapshot.forEach((child) => {
            var _a;
            const log = child.val();
            if (log.status === 'completed') {
                assessedMarkets.add(log.marketId);
                totalAssessments++;
                if (log.usedFallback)
                    fallbackCount++;
            }
            else if (log.status === 'skipped') {
                if ((_a = log.reason) === null || _a === void 0 ? void 0 : _a.includes('evidence'))
                    skippedLowEvidence++;
                else
                    skippedPolicy++;
            }
        });
        return {
            marketsAssessed: assessedMarkets.size,
            marketsSkippedLowEvidence: skippedLowEvidence,
            marketsSkippedPolicy: skippedPolicy,
            fallbackCount,
            totalAssessments
        };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[IntegrityMetrics] Assessment metrics failed: ${error.message}`);
        return { marketsAssessed: 0, marketsSkippedLowEvidence: 0, marketsSkippedPolicy: 0, fallbackCount: 0, totalAssessments: 0 };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// PROPOSAL METRICS
// ═══════════════════════════════════════════════════════════════════════════════
async function getProposalMetrics() {
    try {
        const db = (0, utils_1.getDb)();
        const proposalsRef = db.ref('world_model_proposals');
        const snapshot = await proposalsRef.once('value');
        if (!snapshot.exists()) {
            return { pendingProposals: 0, oldestPendingProposalHours: 0, proposalsPromotedToday: 0, proposalsRejectedToday: 0 };
        }
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        let pendingCount = 0;
        let oldestPendingTime = Date.now();
        let promotedToday = 0;
        let rejectedToday = 0;
        const processProposals = (snap) => {
            if (snap.hasChild('proposalId')) {
                const proposal = snap.val();
                if (proposal.status === 'proposed' || proposal.status === 'approved') {
                    pendingCount++;
                    const createdAt = new Date(proposal.createdAt).getTime();
                    if (createdAt < oldestPendingTime)
                        oldestPendingTime = createdAt;
                }
                if (proposal.statusUpdatedAt) {
                    const updatedAt = new Date(proposal.statusUpdatedAt).getTime();
                    if (updatedAt >= todayStart.getTime()) {
                        if (proposal.status === 'promoted')
                            promotedToday++;
                        if (proposal.status === 'rejected')
                            rejectedToday++;
                    }
                }
            }
            else {
                snap.forEach((child) => processProposals(child));
            }
        };
        processProposals(snapshot);
        const oldestAgeHours = pendingCount > 0 ? (Date.now() - oldestPendingTime) / (60 * 60 * 1000) : 0;
        return {
            pendingProposals: pendingCount,
            oldestPendingProposalHours: Math.round(oldestAgeHours),
            proposalsPromotedToday: promotedToday,
            proposalsRejectedToday: rejectedToday
        };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[IntegrityMetrics] Proposal metrics failed: ${error.message}`);
        return { pendingProposals: 0, oldestPendingProposalHours: 0, proposalsPromotedToday: 0, proposalsRejectedToday: 0 };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// INGESTION METRICS
// ═══════════════════════════════════════════════════════════════════════════════
async function getIngestionMetrics() {
    try {
        const db = (0, utils_1.getDb)();
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const countries = ['ukraine', 'russia', 'israel', 'gaza', 'iran', 'yemen', 'taiwan', 'venezuela'];
        const countriesWithFresh = [];
        const allSources = new Set();
        let totalPackets = 0;
        for (const country of countries) {
            const packetsRef = db.ref(`osint_packets/${country}/packets`);
            const snapshot = await packetsRef
                .orderByChild('timestamp')
                .startAt(todayStart.getTime())
                .once('value');
            if (snapshot.exists()) {
                let countryPackets = 0;
                snapshot.forEach((child) => {
                    countryPackets++;
                    const source = child.val().source || child.val().channel;
                    if (source)
                        allSources.add(source);
                });
                if (countryPackets > 0) {
                    countriesWithFresh.push(country);
                    totalPackets += countryPackets;
                }
            }
        }
        return {
            packetsReceivedToday: totalPackets,
            uniqueSourcesActive: allSources.size,
            countriesWithFreshData: countriesWithFresh
        };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[IntegrityMetrics] Ingestion metrics failed: ${error.message}`);
        return { packetsReceivedToday: 0, uniqueSourcesActive: 0, countriesWithFreshData: [] };
    }
}
//# sourceMappingURL=integrity-metrics.js.map