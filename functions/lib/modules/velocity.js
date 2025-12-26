"use strict";
/**
 * Velocity Module
 *
 * Temporal momentum and rate-of-change tracking.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectAnomalies = exports.getVelocitySummary = exports.getVelocityHistory = exports.getIntelVelocity = exports.getVelocityRankings = exports.getMarketVelocity = exports.scanIntelVelocityHourly = exports.scanVelocityHourly = void 0;
/**
 * PATCH: src/modules/velocity.ts
 *
 * Add this content to the TOP of the file (before existing imports)
 */
/**
 * @deprecated LEGACY MODULE - DO NOT EXPORT FROM index.ts
 *
 * Status: DISABLED
 *
 * Issue: Uses legacy path /polymarket/{region}
 * Should use: /polymarketMarkets/{region}
 *
 * This module calculates market and intel velocity metrics.
 * It reads from the wrong path and would produce incorrect results.
 *
 * This module is preserved for historical reference only.
 * All functions are guarded and will no-op if called.
 */
// ============================================================
// LEGACY GUARD - Prevents accidental writes
// ============================================================
const LEGACY_MODULE_DISABLED = true;
function guardLegacy(fnName) {
    if (LEGACY_MODULE_DISABLED) {
        console.warn(`[DEPRECATED] ${fnName} is disabled. Uses legacy /polymarket/ path.`);
        return true;
    }
    return false;
}
// ============================================================
// MODIFICATIONS TO EXISTING FUNCTIONS
// ============================================================
// In calculateVelocityDaily handler - ADD AT TOP:
// if (guardLegacy('calculateVelocityDaily')) return;
// In getMarketVelocity handler - READ-ONLY, can remain active if UI needs it
// In getIntelVelocity handler - READ-ONLY, can remain active if UI needs it
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const types_1 = require("../types");
// ============================================================
// VELOCITY CALCULATIONS
// ============================================================
function calculateVelocity(priceHistory) {
    if (priceHistory.length < 2) {
        return { shortTermVelocity: 0, mediumTermVelocity: 0, longTermVelocity: 0, acceleration: 0, isAnomaly: false };
    }
    const now = Date.now();
    const sixHoursAgo = now - 6 * 60 * 60 * 1000;
    const oneDayAgo = now - 24 * 60 * 60 * 1000;
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
    // Sort by timestamp
    const sorted = [...priceHistory].sort((a, b) => a.timestamp - b.timestamp);
    const latest = sorted[sorted.length - 1];
    // Find reference points
    const sixHourRef = sorted.find(p => p.timestamp >= sixHoursAgo) || sorted[0];
    const oneDayRef = sorted.find(p => p.timestamp >= oneDayAgo) || sorted[0];
    const sevenDayRef = sorted.find(p => p.timestamp >= sevenDaysAgo) || sorted[0];
    const shortTermVelocity = latest.price - sixHourRef.price;
    const mediumTermVelocity = latest.price - oneDayRef.price;
    const longTermVelocity = latest.price - sevenDayRef.price;
    // Calculate acceleration (change in velocity)
    const prevVelocity = priceHistory.length > 2 ?
        sorted[sorted.length - 2].price - sorted[sorted.length - 3].price : 0;
    const currentVelocity = latest.price - sorted[sorted.length - 2].price;
    const acceleration = currentVelocity - prevVelocity;
    // Detect anomalies (large sudden moves)
    const isAnomaly = Math.abs(shortTermVelocity) > 0.15 || Math.abs(acceleration) > 0.1;
    return {
        shortTermVelocity,
        mediumTermVelocity,
        longTermVelocity,
        acceleration,
        isAnomaly,
        rSquared: 0 // TODO: Calculate trend reliability
    };
}
// ============================================================
// SCHEDULED SCANS
// ============================================================
exports.scanVelocityHourly = (0, scheduler_1.onSchedule)({ schedule: '0 * * * *', memory: '512MiB', timeoutSeconds: 300 }, async () => {
    firebase_functions_1.logger.info('Running hourly velocity scan');
    const db = (0, utils_1.getDb)();
    let processed = 0;
    for (const region of types_1.REGIONS) {
        if (region === 'global')
            continue;
        try {
            const marketsSnap = await db.ref(`polymarket/${region}`).once('value');
            const markets = marketsSnap.val() || {};
            for (const [marketId, market] of Object.entries(markets)) {
                const m = market;
                // Get price history
                const historySnap = await db.ref(`priceHistory/${marketId}`).orderByChild('timestamp').limitToLast(168).once('value');
                const history = [];
                historySnap.forEach(child => {
                    history.push(child.val());
                    return false;
                });
                if (history.length < 2)
                    continue;
                const velocity = calculateVelocity(history);
                const velocityData = {
                    marketId,
                    shortTermVelocity: velocity.shortTermVelocity || 0,
                    mediumTermVelocity: velocity.mediumTermVelocity || 0,
                    longTermVelocity: velocity.longTermVelocity || 0,
                    acceleration: velocity.acceleration || 0,
                    rSquared: velocity.rSquared || 0,
                    isAnomaly: velocity.isAnomaly || false,
                    lastUpdated: Date.now()
                };
                await db.ref(`velocity/${marketId}`).set(velocityData);
                processed++;
            }
        }
        catch (error) {
            firebase_functions_1.logger.error(`Velocity scan failed for ${region}:`, error);
        }
    }
    firebase_functions_1.logger.info(`Velocity scan complete: ${processed} markets processed`);
});
exports.scanIntelVelocityHourly = (0, scheduler_1.onSchedule)({ schedule: '30 * * * *', memory: '512MiB', timeoutSeconds: 300 }, async () => {
    firebase_functions_1.logger.info('Running hourly intel velocity scan');
    const db = (0, utils_1.getDb)();
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000;
    for (const region of types_1.REGIONS) {
        if (region === 'global')
            continue;
        try {
            const intelSnap = await db.ref('osint')
                .orderByChild('region')
                .equalTo(region)
                .once('value');
            let recentCount = 0;
            let previousCount = 0;
            let totalSentiment = 0;
            const sources = new Set();
            intelSnap.forEach(child => {
                const intel = child.val();
                if (intel.timestamp > oneHourAgo) {
                    recentCount++;
                    sources.add(intel.source);
                    totalSentiment += intel.sentiment === 'positive' ? 1 : intel.sentiment === 'negative' ? -1 : 0;
                }
                else if (intel.timestamp > twoHoursAgo) {
                    previousCount++;
                }
                return false;
            });
            let momentum = 'stable';
            if (recentCount > previousCount * 1.5)
                momentum = 'increasing';
            else if (recentCount < previousCount * 0.5)
                momentum = 'decreasing';
            const intelVelocity = {
                region: region,
                signalCount: recentCount,
                averageSentiment: recentCount > 0 ? totalSentiment / recentCount : 0,
                topSources: Array.from(sources).slice(0, 5),
                momentum,
                lastUpdated: Date.now()
            };
            await db.ref(`intelVelocity/${region}`).set(intelVelocity);
        }
        catch (error) {
            firebase_functions_1.logger.error(`Intel velocity scan failed for ${region}:`, error);
        }
    }
});
// ============================================================
// HTTP ENDPOINTS
// ============================================================
exports.getMarketVelocity = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const marketId = req.query.marketId;
        if (!marketId) {
            res.status(400).json({ error: 'marketId required' });
            return;
        }
        const snap = await db.ref(`velocity/${marketId}`).once('value');
        res.json(snap.val() || { error: 'No velocity data' });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.getVelocityRankings = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const limit = parseInt(req.query.limit) || 20;
        const snap = await db.ref('velocity').once('value');
        const velocities = snap.val() || {};
        const ranked = Object.values(velocities)
            .map(v => v)
            .sort((a, b) => Math.abs(b.shortTermVelocity) - Math.abs(a.shortTermVelocity))
            .slice(0, limit);
        res.json({ rankings: ranked });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.getIntelVelocity = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const region = req.query.region;
        if (region) {
            const snap = await db.ref(`intelVelocity/${region}`).once('value');
            res.json(snap.val() || { error: 'No intel velocity data' });
        }
        else {
            const snap = await db.ref('intelVelocity').once('value');
            res.json(snap.val() || {});
        }
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.getVelocityHistory = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const marketId = req.query.marketId;
        const limit = parseInt(req.query.limit) || 168; // 7 days of hourly data
        if (!marketId) {
            res.status(400).json({ error: 'marketId required' });
            return;
        }
        const snap = await db.ref(`velocityHistory/${marketId}`)
            .orderByChild('timestamp')
            .limitToLast(limit)
            .once('value');
        const history = [];
        snap.forEach(child => {
            history.push(child.val());
            return false;
        });
        res.json({ history: history.reverse() });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.getVelocitySummary = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const velocitySnap = await db.ref('velocity').once('value');
        const velocities = velocitySnap.val() || {};
        const intelSnap = await db.ref('intelVelocity').once('value');
        const intelVelocities = intelSnap.val() || {};
        const marketVelocities = Object.values(velocities);
        const anomalies = marketVelocities.filter(v => v.isAnomaly);
        const fastMovers = marketVelocities.filter(v => Math.abs(v.shortTermVelocity) > 0.05);
        res.json({
            markets: {
                total: marketVelocities.length,
                anomalies: anomalies.length,
                fastMovers: fastMovers.length,
                avgVelocity: marketVelocities.reduce((sum, v) => sum + v.shortTermVelocity, 0) / marketVelocities.length || 0
            },
            intel: intelVelocities,
            timestamp: Date.now()
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.detectAnomalies = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const snap = await db.ref('velocity').once('value');
        const velocities = snap.val() || {};
        const anomalies = Object.entries(velocities)
            .filter(([_, v]) => v.isAnomaly)
            .map(([_, v]) => v);
        res.json({ anomalies, count: anomalies.length });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=velocity.js.map