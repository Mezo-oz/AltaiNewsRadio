"use strict";
/**
 * EVALUATION METRICS
 *
 * Computes Brier scores, calibration buckets, and other evaluation metrics.
 *
 * SAFETY: This module is STRICTLY READ-ONLY:
 * - Never modifies base rates
 * - Never modifies parameters
 * - Never modifies assessment paths
 * - All outputs go to /metrics/evaluation/{date}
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
exports.computeBrierScore = computeBrierScore;
exports.computeAverageBrierScore = computeAverageBrierScore;
exports.computeCalibrationBuckets = computeCalibrationBuckets;
exports.runEvaluation = runEvaluation;
exports.getEvaluationHistory = getEvaluationHistory;
const admin = __importStar(require("firebase-admin"));
const firebase_functions_1 = require("firebase-functions");
const outcome_store_1 = require("./outcome-store");
const engine_1 = require("./engine");
/**
 * Compute Brier score for a single prediction.
 *
 * Brier Score = (probability - outcome)²
 * Lower is better. Range: [0, 1]
 */
function computeBrierScore(probability, outcome) {
    // Probability should be in [0, 1]
    const p = Math.max(0, Math.min(1, probability / 100));
    return Math.pow(p - outcome, 2);
}
/**
 * Compute average Brier score for multiple predictions.
 */
function computeAverageBrierScore(predictions) {
    if (predictions.length === 0)
        return 0;
    const totalBrier = predictions.reduce((sum, p) => sum + computeBrierScore(p.probability, p.outcome), 0);
    return totalBrier / predictions.length;
}
/**
 * Compute calibration buckets.
 *
 * Groups predictions by probability range (0-10%, 10-20%, ..., 90-100%)
 * and compares predicted probability to actual outcome rate.
 */
function computeCalibrationBuckets(predictions) {
    // Initialize buckets
    const buckets = new Map();
    const bucketRanges = [
        { min: 0, max: 10, label: '0-10%' },
        { min: 10, max: 20, label: '10-20%' },
        { min: 20, max: 30, label: '20-30%' },
        { min: 30, max: 40, label: '30-40%' },
        { min: 40, max: 50, label: '40-50%' },
        { min: 50, max: 60, label: '50-60%' },
        { min: 60, max: 70, label: '60-70%' },
        { min: 70, max: 80, label: '70-80%' },
        { min: 80, max: 90, label: '80-90%' },
        { min: 90, max: 100, label: '90-100%' },
    ];
    // Initialize all buckets
    for (const range of bucketRanges) {
        buckets.set(range.label, { predictions: [], outcomes: [] });
    }
    // Assign predictions to buckets
    for (const pred of predictions) {
        const prob = Math.max(0, Math.min(100, pred.probability));
        const range = bucketRanges.find(r => prob >= r.min && prob < r.max) || bucketRanges[9];
        const bucket = buckets.get(range.label);
        bucket.predictions.push(prob);
        bucket.outcomes.push(pred.outcome);
    }
    // Compute statistics for each bucket
    return bucketRanges.map(range => {
        const bucket = buckets.get(range.label);
        const count = bucket.predictions.length;
        if (count === 0) {
            return {
                bucket: range.label,
                predicted: (range.min + range.max) / 2,
                actual: 0,
                count: 0,
            };
        }
        const avgPredicted = bucket.predictions.reduce((a, b) => a + b, 0) / count;
        const actualRate = (bucket.outcomes.reduce((a, b) => a + b, 0) / count) * 100;
        return {
            bucket: range.label,
            predicted: Math.round(avgPredicted * 10) / 10,
            actual: Math.round(actualRate * 10) / 10,
            count,
        };
    });
}
/**
 * Run a full evaluation across all resolved markets.
 *
 * This function:
 * 1. Gets all resolved markets from /market_outcomes/
 * 2. Gets the latest replay (or assessment) for each market
 * 3. Computes Brier scores and calibration
 * 4. Stores results in /metrics/evaluation/{date}
 *
 * SAFETY: This is STRICTLY READ-ONLY with respect to:
 * - Assessment paths
 * - Model parameters
 * - Base rates
 */
async function runEvaluation(date) {
    const evalDate = date || new Date().toISOString().split('T')[0];
    const db = admin.database();
    firebase_functions_1.logger.info('[Evaluation] Starting evaluation run', { date: evalDate });
    // Get all resolved markets
    const resolvedMarkets = await (0, outcome_store_1.listResolvedMarkets)();
    if (resolvedMarkets.length === 0) {
        firebase_functions_1.logger.warn('[Evaluation] No resolved markets found');
        return {
            date: evalDate,
            overallBrierScore: 0,
            resolvedMarketCount: 0,
            brierByType: {},
            calibrationBuckets: computeCalibrationBuckets([]),
            computedAt: new Date().toISOString(),
        };
    }
    // Collect predictions and outcomes
    const predictions = [];
    for (const { marketId, outcome } of resolvedMarkets) {
        // Try to get replay result first, then fall back to stored assessment
        let finalProbability = null;
        let marketType = 'unknown';
        // Check for replay results
        const replays = await (0, engine_1.listReplays)(marketId);
        if (replays.length > 0) {
            // Use the most recent replay
            const latestReplay = replays.sort((a, b) => new Date(b.metadata.replayedAt).getTime() - new Date(a.metadata.replayedAt).getTime())[0];
            finalProbability = latestReplay.assessment.finalProbability;
        }
        // Fall back to stored deep assessment if no replay
        if (finalProbability === null) {
            // Check both polymarketMarkets and markets paths
            const paths = [
                `polymarketMarkets/ukraine/${marketId}/deepAssessment`,
                `polymarketMarkets/middle-east/${marketId}/deepAssessment`,
                `polymarketMarkets/north-korea/${marketId}/deepAssessment`,
                `markets/ukraine/${marketId}/deepAssessment`,
                `markets/middle-east/${marketId}/deepAssessment`,
                `markets/north-korea/${marketId}/deepAssessment`,
            ];
            for (const path of paths) {
                const snap = await db.ref(path).once('value');
                const assessment = snap.val();
                if ((assessment === null || assessment === void 0 ? void 0 : assessment.newProbability) !== undefined) {
                    finalProbability = assessment.newProbability;
                    break;
                }
            }
        }
        if (finalProbability !== null) {
            predictions.push({
                marketId,
                probability: finalProbability,
                outcome: outcome.outcome,
                marketType,
            });
        }
    }
    if (predictions.length === 0) {
        firebase_functions_1.logger.warn('[Evaluation] No predictions found for resolved markets');
        return {
            date: evalDate,
            overallBrierScore: 0,
            resolvedMarketCount: resolvedMarkets.length,
            brierByType: {},
            calibrationBuckets: computeCalibrationBuckets([]),
            computedAt: new Date().toISOString(),
        };
    }
    // Compute overall Brier score
    const overallBrier = computeAverageBrierScore(predictions);
    // Compute Brier by market type
    const brierByType = {};
    const typeGroups = new Map();
    for (const pred of predictions) {
        const type = pred.marketType || 'unknown';
        if (!typeGroups.has(type)) {
            typeGroups.set(type, []);
        }
        typeGroups.get(type).push({ probability: pred.probability, outcome: pred.outcome });
    }
    for (const [type, preds] of typeGroups) {
        brierByType[type] = {
            score: Math.round(computeAverageBrierScore(preds) * 1000) / 1000,
            count: preds.length,
        };
    }
    // Compute calibration buckets
    const calibrationBuckets = computeCalibrationBuckets(predictions);
    // Build result
    const metrics = {
        date: evalDate,
        overallBrierScore: Math.round(overallBrier * 1000) / 1000,
        resolvedMarketCount: predictions.length,
        brierByType,
        calibrationBuckets,
        computedAt: new Date().toISOString(),
    };
    // Store in metrics path (NOT canonical assessment paths)
    await db.ref(`metrics/evaluation/${evalDate}`).set(metrics);
    firebase_functions_1.logger.info('[Evaluation] Completed evaluation', {
        date: evalDate,
        marketCount: predictions.length,
        brierScore: metrics.overallBrierScore,
    });
    return metrics;
}
/**
 * Get historical evaluation metrics.
 */
async function getEvaluationHistory(startDate, endDate) {
    const db = admin.database();
    const snap = await db.ref('metrics/evaluation')
        .orderByKey()
        .startAt(startDate)
        .endAt(endDate)
        .once('value');
    const data = snap.val();
    if (!data)
        return [];
    return Object.values(data);
}
//# sourceMappingURL=evaluation.js.map