"use strict";
/**
 * Resolutions Module
 *
 * Market resolution tracking and accuracy measurement.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getResolutionSyncStatus = exports.getAccuracyStats = exports.checkResolutionsNow = exports.checkMarketResolutions = exports.resolvePredictions = exports.syncResolutionsNow = exports.syncResolutionsHourly = void 0;
/**
 * PATCH: src/modules/resolutions.ts
 *
 * Add this content to the TOP of the file (before existing imports)
 */
/**
 * @deprecated LEGACY MODULE - DO NOT EXPORT FROM index.ts
 *
 * Status: DISABLED
 * Superseded by: src/modules/resolution/
 *
 * Legacy paths written by this module:
 * - /accuracy/{marketId}
 * - /resolved_markets/{marketId}
 * - /polymarket/{region}/{marketId}
 *
 * V1 canonical paths (use these instead):
 * - /resolutions/{resolutionId}
 * - /polymarketMarkets/{region}/{marketId}
 * - /shadow_scores/{marketId}/**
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
        console.warn(`[DEPRECATED] ${fnName} is disabled. Use modules/resolution/ instead.`);
        return true;
    }
    return false;
}
// ============================================================
// MODIFICATIONS TO EXISTING FUNCTIONS
// ============================================================
// In syncResolutionsHourly handler - ADD AT TOP:
// if (guardLegacy('syncResolutionsHourly')) return;
// In syncResolutionsNow handler - ADD AT TOP:
// if (guardLegacy('syncResolutionsNow')) { res.json({ disabled: true }); return; }
// In resolvePredictions handler - ADD AT TOP:
// if (guardLegacy('resolvePredictions')) { res.json({ disabled: true }); return; }
// In checkResolutionsNow handler - ADD AT TOP:
// if (guardLegacy('checkResolutionsNow')) { res.json({ disabled: true }); return; }
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const types_1 = require("../types");
// ============================================================
// RESOLUTION SYNC
// ============================================================
async function syncPolymarketResolutions() {
    var _a;
    const db = (0, utils_1.getDb)();
    const axios = (0, utils_1.getAxios)();
    let resolved = 0;
    let errors = 0;
    if (guardLegacy('syncPolymarketResolutions'))
        return { resolved: 0, errors: 0 };
    for (const region of types_1.REGIONS) {
        if (region === 'global')
            continue;
        try {
            const marketsSnap = await db.ref(`polymarket/${region}`).once('value');
            const markets = marketsSnap.val() || {};
            for (const [marketId, market] of Object.entries(markets)) {
                const m = market;
                if (m.resolved)
                    continue; // Already resolved
                try {
                    // Check Polymarket API for resolution
                    const response = await axios.get(`https://clob.polymarket.com/markets/${m.id || marketId}`, {
                        timeout: 10000,
                        validateStatus: () => true
                    });
                    if (response.status === 200 && response.data) {
                        const apiMarket = response.data;
                        if (apiMarket.closed || apiMarket.resolved) {
                            const resolution = apiMarket.resolution || (apiMarket.outcome === 'Yes' ? 'YES' : 'NO');
                            // Record resolution
                            await db.ref(`polymarket/${region}/${marketId}`).update({
                                resolved: true,
                                resolution,
                                resolvedAt: Date.now()
                            });
                            // Store in resolved_markets
                            await db.ref(`resolved_markets/${marketId}`).set(Object.assign(Object.assign({}, m), { resolved: true, resolution, resolvedAt: Date.now(), region }));
                            // Calculate accuracy if we had a prediction
                            if (((_a = m.ensemble) === null || _a === void 0 ? void 0 : _a.ensembleProbability) !== undefined) {
                                const aiePrediction = m.ensemble.ensembleProbability * 100;
                                // Validate before storing
                                if (typeof aiePrediction !== 'number' || isNaN(aiePrediction) || aiePrediction < 0 || aiePrediction > 100) {
                                    firebase_functions_1.logger.warn(`Skipping invalid ensemble prediction for ${marketId}: ${aiePrediction}`);
                                }
                                else {
                                    const brierScore = (0, utils_1.calculateBrierScore)(aiePrediction, resolution === 'YES');
                                    await db.ref(`accuracy/${marketId}`).set({
                                        marketId,
                                        region,
                                        aiePrediction,
                                        polymarketProbability: (m.probability || 0) * 100,
                                        resolution,
                                        brierScore,
                                        resolvedAt: Date.now()
                                    });
                                }
                            }
                            resolved++;
                            firebase_functions_1.logger.info(`Market resolved: ${marketId} -> ${resolution}`);
                        }
                    }
                }
                catch (err) {
                    // Individual market error - continue with others
                }
            }
        }
        catch (error) {
            firebase_functions_1.logger.error(`Resolution sync failed for ${region}:`, error);
            errors++;
        }
    }
    return { resolved, errors };
}
// ============================================================
// SCHEDULED SYNC
// ============================================================
exports.syncResolutionsHourly = (0, scheduler_1.onSchedule)({ schedule: '30 * * * *', memory: '512MiB', timeoutSeconds: 300 }, async () => {
    firebase_functions_1.logger.info('Running hourly resolution sync');
    const { resolved, errors } = await syncPolymarketResolutions();
    firebase_functions_1.logger.info(`Resolution sync complete: ${resolved} resolved, ${errors} errors`);
});
// ============================================================
// HTTP ENDPOINTS
// ============================================================
exports.syncResolutionsNow = (0, https_1.onRequest)({ cors: true, memory: '512MiB', timeoutSeconds: 300 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    try {
        const { resolved, errors } = await syncPolymarketResolutions();
        res.json({ ok: true, resolved, errors });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.resolvePredictions = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    try {
        const db = (0, utils_1.getDb)();
        const { marketId, resolution } = req.body || {};
        if (!marketId || !resolution) {
            res.status(400).json({ error: 'marketId and resolution required' });
            return;
        }
        if (!['YES', 'NO'].includes(resolution)) {
            res.status(400).json({ error: 'resolution must be YES or NO' });
            return;
        }
        // Find the market
        let marketData = null;
        let marketRegion = null;
        for (const region of types_1.REGIONS) {
            const snap = await db.ref(`polymarket/${region}/${marketId}`).once('value');
            if (snap.exists()) {
                marketData = snap.val();
                marketRegion = region;
                break;
            }
        }
        if (!marketData) {
            res.status(404).json({ error: 'Market not found' });
            return;
        }
        // Update market
        await db.ref(`polymarket/${marketRegion}/${marketId}`).update({
            resolved: true,
            resolution,
            resolvedAt: Date.now(),
            resolvedBy: user.uid
        });
        // Store in resolved_markets
        await db.ref(`resolved_markets/${marketId}`).set(Object.assign(Object.assign({}, marketData), { resolved: true, resolution, resolvedAt: Date.now(), resolvedBy: user.uid, region: marketRegion }));
        res.json({ ok: true, marketId, resolution });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.checkMarketResolutions = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const resolvedSnap = await db.ref('resolved_markets').limitToLast(100).once('value');
        const resolved = resolvedSnap.val() || {};
        const markets = Object.entries(resolved).map(([id, data]) => (Object.assign({ id }, data)));
        res.json({
            markets: markets.sort((a, b) => (b.resolvedAt || 0) - (a.resolvedAt || 0)),
            count: markets.length
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.checkResolutionsNow = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    try {
        const { resolved, errors } = await syncPolymarketResolutions();
        res.json({ ok: true, resolved, errors });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.getAccuracyStats = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const region = req.query.region;
        const accuracySnap = await db.ref('accuracy').once('value');
        const accuracy = accuracySnap.val() || {};
        let records = Object.values(accuracy);
        if (region) {
            records = records.filter(r => r.region === region);
        }
        if (records.length === 0) {
            res.json({ message: 'No resolved predictions yet' });
            return;
        }
        const totalBrier = records.reduce((sum, r) => sum + r.brierScore, 0);
        const avgBrier = totalBrier / records.length;
        const correctPredictions = records.filter(r => {
            const predicted = r.aiePrediction >= 50 ? 'YES' : 'NO';
            return predicted === r.resolution;
        }).length;
        const accuracy_pct = (correctPredictions / records.length) * 100;
        // Calculate by region
        const byRegion = {};
        for (const r of records) {
            if (!byRegion[r.region]) {
                byRegion[r.region] = { count: 0, brier: 0, accuracy: 0 };
            }
            byRegion[r.region].count++;
            byRegion[r.region].brier += r.brierScore;
            const predicted = r.aiePrediction >= 50 ? 'YES' : 'NO';
            if (predicted === r.resolution)
                byRegion[r.region].accuracy++;
        }
        for (const region of Object.keys(byRegion)) {
            byRegion[region].brier /= byRegion[region].count;
            byRegion[region].accuracy = (byRegion[region].accuracy / byRegion[region].count) * 100;
        }
        res.json({
            overall: {
                brierScore: avgBrier,
                accuracy: accuracy_pct,
                sampleSize: records.length
            },
            byRegion
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.getResolutionSyncStatus = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        let totalMarkets = 0;
        let resolvedMarkets = 0;
        for (const region of types_1.REGIONS) {
            if (region === 'global')
                continue;
            const snap = await db.ref(`polymarket/${region}`).once('value');
            const markets = snap.val() || {};
            for (const market of Object.values(markets)) {
                totalMarkets++;
                if (market.resolved)
                    resolvedMarkets++;
            }
        }
        res.json({
            total: totalMarkets,
            resolved: resolvedMarkets,
            pending: totalMarkets - resolvedMarkets,
            resolvedPct: totalMarkets > 0 ? (resolvedMarkets / totalMarkets) * 100 : 0
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=resolutions.js.map