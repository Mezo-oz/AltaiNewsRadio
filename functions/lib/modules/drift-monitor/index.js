"use strict";
/**
 * Drift Monitor - Tracks divergence between AIE assessments and Polymarket
 *
 * Key metrics:
 * - Current divergence (AIE prob - Polymarket prob)
 * - Historical divergence trend
 * - Anomaly detection (when divergence exceeds threshold)
 * - "Alpha" detection (when AIE was right and market was wrong)
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCurrentDrift = exports.getDriftHistory = exports.checkAIEPolymarketDrift = exports.scheduledDriftCheck = void 0;
exports.calculateDrift = calculateDrift;
exports.summarizeDrift = summarizeDrift;
exports.detectAlphaOpportunities = detectAlphaOpportunities;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const v2_1 = require("firebase-functions/v2");
const db = admin.firestore();
const rtdb = admin.database();
// Thresholds
const DIVERGENCE_WARNING_THRESHOLD = 0.10; // 10%
const DIVERGENCE_ALERT_THRESHOLD = 0.15; // 15%
const DIVERGENCE_CRITICAL_THRESHOLD = 0.25; // 25%
/**
 * Calculate drift severity level
 */
function getSeverity(absDivergence) {
    if (absDivergence >= DIVERGENCE_CRITICAL_THRESHOLD)
        return "critical";
    if (absDivergence >= DIVERGENCE_ALERT_THRESHOLD)
        return "alert";
    if (absDivergence >= DIVERGENCE_WARNING_THRESHOLD)
        return "warning";
    return "normal";
}
/**
 * Fetch current AIE assessments from Realtime Database
 */
async function getAIEAssessments() {
    const assessments = new Map();
    try {
        // Get deep assessments
        const deepSnap = await rtdb.ref("deepAssessments").once("value");
        const deepData = deepSnap.val() || {};
        for (const [marketId, data] of Object.entries(deepData)) {
            const d = data;
            if (d.aieProb !== undefined) {
                assessments.set(marketId, {
                    prob: d.aieProb / 100, // Convert to 0-1
                    source: "deep",
                    region: d.region
                });
            }
        }
        // Get shallow assessments (fallback if no deep)
        const shallowSnap = await rtdb.ref("shallowAssessments").once("value");
        const shallowData = shallowSnap.val() || {};
        for (const [marketId, data] of Object.entries(shallowData)) {
            if (!assessments.has(marketId)) {
                const d = data;
                if (d.aieProb !== undefined) {
                    assessments.set(marketId, {
                        prob: d.aieProb / 100,
                        source: "shallow",
                        region: d.region
                    });
                }
            }
        }
        // Get manual assessments (highest priority)
        const manualSnap = await rtdb.ref("manualAssessments").once("value");
        const manualData = manualSnap.val() || {};
        for (const [marketId, data] of Object.entries(manualData)) {
            const d = data;
            if (d.probability !== undefined) {
                assessments.set(marketId, {
                    prob: d.probability / 100,
                    source: "manual",
                    region: d.region
                });
            }
        }
    }
    catch (e) {
        v2_1.logger.error("Failed to fetch AIE assessments:", e);
    }
    return assessments;
}
/**
 * Fetch current Polymarket prices
 */
async function getPolymarketPrices() {
    var _a, _b;
    const prices = new Map();
    try {
        const snap = await rtdb.ref("polymarket").once("value");
        const data = snap.val() || {};
        for (const [marketId, market] of Object.entries(data)) {
            const m = market;
            // Get YES token price (represents probability)
            const yesPrice = (_b = (_a = m.tokens) === null || _a === void 0 ? void 0 : _a.find((t) => t.outcome === "Yes")) === null || _b === void 0 ? void 0 : _b.price;
            if (yesPrice !== undefined) {
                prices.set(marketId, {
                    prob: yesPrice,
                    question: m.question || "Unknown"
                });
            }
        }
    }
    catch (e) {
        v2_1.logger.error("Failed to fetch Polymarket prices:", e);
    }
    return prices;
}
/**
 * Calculate drift for all markets
 */
async function calculateDrift() {
    const aieAssessments = await getAIEAssessments();
    const polymarketPrices = await getPolymarketPrices();
    const records = [];
    const timestamp = Date.now();
    // Find markets that have both AIE and Polymarket data
    for (const [marketId, aie] of aieAssessments) {
        const poly = polymarketPrices.get(marketId);
        if (!poly)
            continue;
        const divergence = aie.prob - poly.prob;
        const absDivergence = Math.abs(divergence);
        records.push({
            marketId,
            marketQuestion: poly.question,
            timestamp,
            aieProb: aie.prob,
            polymarketProb: poly.prob,
            divergence,
            absDivergence,
            severity: getSeverity(absDivergence),
            aieSource: aie.source,
            region: aie.region
        });
    }
    // Sort by absolute divergence (most divergent first)
    records.sort((a, b) => b.absDivergence - a.absDivergence);
    return records;
}
/**
 * Generate drift summary
 */
function summarizeDrift(records) {
    if (records.length === 0) {
        return {
            totalMarkets: 0,
            avgDivergence: 0,
            maxDivergence: 0,
            criticalCount: 0,
            alertCount: 0,
            warningCount: 0,
            normalCount: 0,
            topDivergent: [],
            timestamp: Date.now()
        };
    }
    const avgDivergence = records.reduce((sum, r) => sum + r.absDivergence, 0) / records.length;
    const maxDivergence = Math.max(...records.map(r => r.absDivergence));
    return {
        totalMarkets: records.length,
        avgDivergence: Math.round(avgDivergence * 1000) / 1000,
        maxDivergence: Math.round(maxDivergence * 1000) / 1000,
        criticalCount: records.filter(r => r.severity === "critical").length,
        alertCount: records.filter(r => r.severity === "alert").length,
        warningCount: records.filter(r => r.severity === "warning").length,
        normalCount: records.filter(r => r.severity === "normal").length,
        topDivergent: records.slice(0, 5), // Top 5 most divergent
        timestamp: Date.now()
    };
}
/**
 * Store drift snapshot for historical tracking
 */
async function storeDriftSnapshot(records, summary) {
    const timestamp = Date.now();
    const dateKey = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
    try {
        // Store summary in Firestore (for long-term history)
        await db.collection("drift_history").add(Object.assign(Object.assign({}, summary), { createdAt: admin.firestore.FieldValue.serverTimestamp() }));
        // Store current state in Realtime DB (for live dashboard)
        await rtdb.ref("driftMonitor/current").set({
            summary,
            records: records.slice(0, 20), // Top 20 for dashboard
            updatedAt: timestamp
        });
        // Store daily snapshot
        await rtdb.ref(`driftMonitor/daily/${dateKey}`).set({
            summary,
            timestamp
        });
        v2_1.logger.info(`Stored drift snapshot: ${records.length} markets, avg divergence ${(summary.avgDivergence * 100).toFixed(1)}%`);
    }
    catch (e) {
        v2_1.logger.error("Failed to store drift snapshot:", e);
    }
}
/**
 * Check for alpha opportunities (significant divergence that might indicate AIE edge)
 */
function detectAlphaOpportunities(records) {
    // Alpha = significant divergence where AIE might be right
    // Look for markets where:
    // 1. Divergence > 10%
    // 2. AIE has deep assessment (higher confidence)
    return records.filter(r => r.absDivergence >= DIVERGENCE_WARNING_THRESHOLD &&
        r.aieSource === "deep");
}
// ============================================================
// CLOUD FUNCTIONS
// ============================================================
/**
 * Scheduled drift check - runs every 6 hours
 */
exports.scheduledDriftCheck = (0, scheduler_1.onSchedule)({
    schedule: "every 6 hours",
    timeoutSeconds: 120,
    memory: "256MiB"
}, async () => {
    v2_1.logger.info("Running scheduled drift check");
    const records = await calculateDrift();
    const summary = summarizeDrift(records);
    await storeDriftSnapshot(records, summary);
    // Log alerts
    if (summary.criticalCount > 0) {
        v2_1.logger.warn(`DRIFT ALERT: ${summary.criticalCount} markets with critical divergence (>25%)`);
    }
    const alpha = detectAlphaOpportunities(records);
    if (alpha.length > 0) {
        v2_1.logger.info(`Potential alpha opportunities: ${alpha.length} markets with significant AIE divergence`);
    }
});
/**
 * Manual drift check endpoint
 */
exports.checkAIEPolymarketDrift = (0, https_1.onRequest)({
    timeoutSeconds: 60,
    memory: "256MiB",
    cors: true
}, async (req, res) => {
    try {
        const records = await calculateDrift();
        const summary = summarizeDrift(records);
        // Optionally store snapshot
        if (req.query.store === "true") {
            await storeDriftSnapshot(records, summary);
        }
        // Format response
        const response = {
            success: true,
            summary: {
                totalMarkets: summary.totalMarkets,
                avgDivergence: `${(summary.avgDivergence * 100).toFixed(1)}%`,
                maxDivergence: `${(summary.maxDivergence * 100).toFixed(1)}%`,
                byStatus: {
                    critical: summary.criticalCount,
                    alert: summary.alertCount,
                    warning: summary.warningCount,
                    normal: summary.normalCount
                }
            },
            topDivergent: summary.topDivergent.map(r => ({
                market: r.marketQuestion.substring(0, 60) + (r.marketQuestion.length > 60 ? "..." : ""),
                aie: `${(r.aieProb * 100).toFixed(1)}%`,
                polymarket: `${(r.polymarketProb * 100).toFixed(1)}%`,
                divergence: `${r.divergence > 0 ? "+" : ""}${(r.divergence * 100).toFixed(1)}%`,
                severity: r.severity,
                source: r.aieSource
            })),
            alphaOpportunities: detectAlphaOpportunities(records).length,
            timestamp: new Date().toISOString()
        };
        res.json(response);
    }
    catch (e) {
        v2_1.logger.error("Drift check failed:", e);
        res.status(500).json({
            success: false,
            error: e.message
        });
    }
});
/**
 * Get drift history
 */
exports.getDriftHistory = (0, https_1.onRequest)({
    timeoutSeconds: 30,
    memory: "256MiB",
    cors: true
}, async (req, res) => {
    try {
        const days = parseInt(req.query.days) || 7;
        const cutoff = Date.now() - (days * 24 * 60 * 60 * 1000);
        const snap = await db.collection("drift_history")
            .where("timestamp", ">=", cutoff)
            .orderBy("timestamp", "desc")
            .limit(100)
            .get();
        const history = snap.docs.map(doc => (Object.assign({ id: doc.id }, doc.data())));
        res.json({
            success: true,
            days,
            records: history.length,
            history
        });
    }
    catch (e) {
        v2_1.logger.error("Failed to get drift history:", e);
        res.status(500).json({
            success: false,
            error: e.message
        });
    }
});
/**
 * Get current drift state (for dashboard)
 */
exports.getCurrentDrift = (0, https_1.onRequest)({
    timeoutSeconds: 30,
    memory: "128MiB",
    cors: true
}, async (req, res) => {
    try {
        const snap = await rtdb.ref("driftMonitor/current").once("value");
        const data = snap.val();
        if (!data) {
            // No cached data, calculate fresh
            const records = await calculateDrift();
            const summary = summarizeDrift(records);
            res.json({
                success: true,
                fresh: true,
                summary,
                records: records.slice(0, 20)
            });
        }
        else {
            res.json(Object.assign({ success: true, fresh: false }, data));
        }
    }
    catch (e) {
        v2_1.logger.error("Failed to get current drift:", e);
        res.status(500).json({
            success: false,
            error: e.message
        });
    }
});
//# sourceMappingURL=index.js.map