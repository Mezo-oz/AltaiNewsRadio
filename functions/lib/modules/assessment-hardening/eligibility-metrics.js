"use strict";
/**
 * ASSESSMENT HARDENING - ELIGIBILITY METRICS
 *
 * Functions for computing eligibility metrics from OSINT data.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.countRecentPackets = countRecentPackets;
exports.computeSourceDiversity = computeSourceDiversity;
exports.computeEvidenceMass = computeEvidenceMass;
exports.wouldUseFallback = wouldUseFallback;
exports.getFallbackCountThisWeek = getFallbackCountThisWeek;
exports.getHoursSinceLastAssessment = getHoursSinceLastAssessment;
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
const types_eligibility_1 = require("./types-eligibility");
// ═══════════════════════════════════════════════════════════════════════════════
// PACKET COUNTING
// ═══════════════════════════════════════════════════════════════════════════════
async function countRecentPackets(country, windowHours = types_eligibility_1.ELIGIBILITY_THRESHOLDS.RECENT_WINDOW_HOURS) {
    try {
        const db = (0, utils_1.getDb)();
        const cutoffTime = Date.now() - (windowHours * 60 * 60 * 1000);
        const packetsRef = db.ref(`osint_packets/${country}/packets`);
        const snapshot = await packetsRef
            .orderByChild('timestamp')
            .startAt(cutoffTime)
            .once('value');
        if (!snapshot.exists()) {
            return { count: 0, oldestAgeHours: Infinity, newestAgeHours: Infinity };
        }
        let count = 0;
        let oldest = Date.now();
        let newest = 0;
        snapshot.forEach((child) => {
            count++;
            const ts = child.val().timestamp || 0;
            if (ts < oldest)
                oldest = ts;
            if (ts > newest)
                newest = ts;
        });
        const oldestAgeHours = (Date.now() - oldest) / (60 * 60 * 1000);
        const newestAgeHours = (Date.now() - newest) / (60 * 60 * 1000);
        return { count, oldestAgeHours, newestAgeHours };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[EligibilityMetrics] Failed to count packets: ${error.message}`);
        return { count: 0, oldestAgeHours: Infinity, newestAgeHours: Infinity };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE DIVERSITY
// ═══════════════════════════════════════════════════════════════════════════════
async function computeSourceDiversity(country, windowHours = types_eligibility_1.ELIGIBILITY_THRESHOLDS.RECENT_WINDOW_HOURS) {
    try {
        const db = (0, utils_1.getDb)();
        const cutoffTime = Date.now() - (windowHours * 60 * 60 * 1000);
        const packetsRef = db.ref(`osint_packets/${country}/packets`);
        const snapshot = await packetsRef
            .orderByChild('timestamp')
            .startAt(cutoffTime)
            .once('value');
        if (!snapshot.exists()) {
            return { score: 0, uniqueSources: 0, totalPackets: 0 };
        }
        const sources = new Set();
        let totalPackets = 0;
        snapshot.forEach((child) => {
            totalPackets++;
            const source = child.val().source || child.val().channel;
            if (source) {
                sources.add(source);
            }
        });
        const uniqueSources = sources.size;
        let score = totalPackets > 0 ? uniqueSources / totalPackets : 0;
        if (uniqueSources >= 3)
            score = Math.min(1.0, score + 0.2);
        if (uniqueSources >= 5)
            score = Math.min(1.0, score + 0.1);
        return { score, uniqueSources, totalPackets };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[EligibilityMetrics] Failed to compute diversity: ${error.message}`);
        return { score: 0, uniqueSources: 0, totalPackets: 0 };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// EVIDENCE MASS
// ═══════════════════════════════════════════════════════════════════════════════
function computeEvidenceMass(recentPacketCount, newestPacketAgeHours, sourceDiversityScore) {
    let packetScore = 0;
    if (recentPacketCount >= 10)
        packetScore = 0.5;
    else if (recentPacketCount >= 5)
        packetScore = 0.4;
    else if (recentPacketCount >= 3)
        packetScore = 0.3;
    else if (recentPacketCount >= 1)
        packetScore = 0.15;
    let recencyScore = 0;
    if (newestPacketAgeHours < 6)
        recencyScore = 0.3;
    else if (newestPacketAgeHours < 24)
        recencyScore = 0.2;
    else if (newestPacketAgeHours < 48)
        recencyScore = 0.1;
    const diversityScore = sourceDiversityScore * 0.2;
    return Math.min(1.0, packetScore + recencyScore + diversityScore);
}
function wouldUseFallback(evidenceMassScore, recentPacketCount) {
    return evidenceMassScore < 0.4 || recentPacketCount < 3;
}
// ═══════════════════════════════════════════════════════════════════════════════
// POLICY HELPERS
// ═══════════════════════════════════════════════════════════════════════════════
async function getFallbackCountThisWeek(marketId) {
    try {
        const db = (0, utils_1.getDb)();
        const now = new Date();
        const dayOfWeek = now.getDay();
        const diff = now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
        const weekStart = new Date(now.setDate(diff));
        weekStart.setHours(0, 0, 0, 0);
        const assessmentsRef = db.ref(`assessments/${marketId}`);
        const snapshot = await assessmentsRef
            .orderByChild('timestamp')
            .startAt(weekStart.getTime())
            .once('value');
        if (!snapshot.exists())
            return 0;
        let fallbackCount = 0;
        snapshot.forEach((child) => {
            if (child.val().usedFallback)
                fallbackCount++;
        });
        return fallbackCount;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[EligibilityMetrics] Failed to get fallback count: ${error.message}`);
        return 0;
    }
}
async function getHoursSinceLastAssessment(marketId) {
    try {
        const db = (0, utils_1.getDb)();
        const assessmentsRef = db.ref(`assessments/${marketId}`);
        const snapshot = await assessmentsRef
            .orderByChild('timestamp')
            .limitToLast(1)
            .once('value');
        if (!snapshot.exists())
            return Infinity;
        let lastTimestamp = 0;
        snapshot.forEach((child) => {
            lastTimestamp = child.val().timestamp || 0;
        });
        return (Date.now() - lastTimestamp) / (60 * 60 * 1000);
    }
    catch (error) {
        firebase_functions_1.logger.error(`[EligibilityMetrics] Failed to get last assessment: ${error.message}`);
        return Infinity;
    }
}
//# sourceMappingURL=eligibility-metrics.js.map