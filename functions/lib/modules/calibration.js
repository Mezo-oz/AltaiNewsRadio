"use strict";
/**
 * Calibration Module
 *
 * Reliability curves, Brier scores, and prediction tracking.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.backfillCalibration = exports.getReliabilityDiagram = exports.getCalibrationDrift = exports.getCalibrationByRegion = exports.getCalibrationReport = exports.dailyCalibrationCheck = exports.recordCalibrationPrediction = void 0;
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const types_1 = require("../types");
// ============================================================
// CALIBRATION CALCULATIONS
// ============================================================
function calculateCalibration(predictions) {
    const buckets = new Map();
    // Initialize buckets (0.05, 0.15, 0.25, ..., 0.95)
    for (let i = 0.05; i <= 0.95; i += 0.1) {
        buckets.set(Math.round(i * 100) / 100, { total: 0, resolved: 0 });
    }
    let totalBrier = 0;
    let resolvedCount = 0;
    for (const pred of predictions) {
        if (pred.resolved === undefined)
            continue;
        // Validate prediction data before using
        const probability = pred.predictedProbability;
        if (typeof probability !== 'number' || isNaN(probability) || probability < 0 || probability > 100) {
            firebase_functions_1.logger.warn(`Skipping invalid prediction: probability=${probability}`);
            continue;
        }
        const prob = probability / 100;
        const bucketKey = Math.round(Math.round(prob * 10) / 10 * 100) / 100;
        const bucket = buckets.get(bucketKey) || { total: 0, resolved: 0 };
        bucket.total++;
        if (pred.resolution === 'YES')
            bucket.resolved++;
        buckets.set(bucketKey, bucket);
        totalBrier += (0, utils_1.calculateBrierScore)(probability, pred.resolution === 'YES');
        resolvedCount++;
    }
    const calibrationBuckets = [];
    let calibrationError = 0;
    for (const [predicted, data] of buckets.entries()) {
        if (data.total === 0)
            continue;
        const actual = data.resolved / data.total;
        calibrationBuckets.push({
            predicted,
            actual,
            count: data.total
        });
        calibrationError += Math.abs(predicted - actual) * data.total;
    }
    const sampleSize = resolvedCount;
    calibrationError = sampleSize > 0 ? calibrationError / sampleSize : 0;
    const brierScore = sampleSize > 0 ? totalBrier / sampleSize : 0;
    return {
        buckets: calibrationBuckets,
        brierScore,
        calibrationError,
        resolution: 0, // TODO: Calculate resolution
        reliability: 1 - calibrationError,
        sampleSize,
        generatedAt: Date.now()
    };
}
// ============================================================
// PREDICTION RECORDING
// ============================================================
exports.recordCalibrationPrediction = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const { marketId, region, predictedProbability, polymarketProbability } = req.body || {};
        if (!marketId || !region || predictedProbability === undefined) {
            res.status(400).json({ error: 'Missing required fields' });
            return;
        }
        const snapshot = {
            marketId,
            region,
            predictedProbability,
            polymarketProbability: polymarketProbability || 0,
            timestamp: Date.now()
        };
        await db.ref(`calibration/predictions/${marketId}`).push(snapshot);
        res.json({ ok: true, recorded: snapshot });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ============================================================
// SCHEDULED CHECKS
// ============================================================
exports.dailyCalibrationCheck = (0, scheduler_1.onSchedule)({ schedule: '0 7 * * *', memory: '512MiB', timeoutSeconds: 300 }, async () => {
    firebase_functions_1.logger.info('Running daily calibration check');
    const db = (0, utils_1.getDb)();
    for (const region of types_1.REGIONS) {
        if (region === 'global')
            continue;
        try {
            // Get all predictions for this region
            const predSnap = await db.ref('calibration/predictions')
                .orderByChild('region')
                .equalTo(region)
                .once('value');
            const predictions = [];
            predSnap.forEach(child => {
                child.forEach(snap => {
                    predictions.push(snap.val());
                    return false;
                });
                return false;
            });
            if (predictions.length > 0) {
                const report = calculateCalibration(predictions);
                await db.ref(`calibration/reports/${region}`).set(report);
                firebase_functions_1.logger.info(`Calibration for ${region}: Brier=${report.brierScore.toFixed(3)}, samples=${report.sampleSize}`);
            }
        }
        catch (error) {
            firebase_functions_1.logger.error(`Calibration check failed for ${region}:`, error);
        }
    }
});
// ============================================================
// HTTP ENDPOINTS
// ============================================================
exports.getCalibrationReport = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const region = req.query.region;
        if (region) {
            const snap = await db.ref(`calibration/reports/${region}`).once('value');
            res.json(snap.val() || { error: 'No calibration data' });
        }
        else {
            const snap = await db.ref('calibration/reports').once('value');
            res.json(snap.val() || {});
        }
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.getCalibrationByRegion = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const region = (req.query.region || 'ukraine');
        const snap = await db.ref(`calibration/reports/${region}`).once('value');
        const report = snap.val();
        if (!report) {
            res.json({ error: 'No calibration data for this region' });
            return;
        }
        res.json(report);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.getCalibrationDrift = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const driftSnap = await db.ref('calibration/drift').orderByChild('timestamp').limitToLast(30).once('value');
        const drift = [];
        driftSnap.forEach(child => {
            drift.push(child.val());
            return false;
        });
        res.json({ drift: drift.reverse() });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.getReliabilityDiagram = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const region = req.query.region;
        const snap = await db.ref(`calibration/reports/${region || 'ukraine'}`).once('value');
        const report = snap.val();
        if (!report) {
            res.json({ buckets: [], message: 'No calibration data' });
            return;
        }
        // Format for reliability diagram
        const diagram = report.buckets.map(b => ({
            predicted: b.predicted * 100,
            actual: b.actual * 100,
            count: b.count,
            error: Math.abs(b.predicted - b.actual) * 100
        }));
        res.json({
            buckets: diagram,
            brierScore: report.brierScore,
            calibrationError: report.calibrationError,
            sampleSize: report.sampleSize
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.backfillCalibration = (0, https_1.onRequest)({ cors: true, memory: '1GiB', timeoutSeconds: 540 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        // Get resolved markets
        const marketsSnap = await db.ref('resolved_markets').once('value');
        const markets = marketsSnap.val() || {};
        let processed = 0;
        for (const [marketId, market] of Object.entries(markets)) {
            const m = market;
            if (!m.aiePrediction || !m.resolution)
                continue;
            const snapshot = {
                marketId,
                region: m.region || 'global',
                predictedProbability: m.aiePrediction,
                polymarketProbability: m.polymarketProbability || 0,
                timestamp: m.resolvedAt || Date.now(),
                resolved: true,
                resolution: m.resolution,
                resolvedAt: m.resolvedAt
            };
            await db.ref(`calibration/predictions/${marketId}`).push(snapshot);
            processed++;
        }
        res.json({ ok: true, processed });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=calibration.js.map