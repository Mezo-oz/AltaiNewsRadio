"use strict";
/**
 * SCORE RESOLVED MARKET - Resolution → Scoring Pipeline
 *
 * This module implements the pipeline:
 *
 *   market resolved →
 *     load all PredictionSnapshots →
 *       compute Brier score for each →
 *         write results
 *
 * Storage path: brier_scores/{region}/{marketId}/{assessmentHash}
 *
 * The pipeline is:
 * - Idempotent: Safe to run multiple times
 * - Non-destructive: Never overwrites existing scores
 * - Auditable: Full trace from prediction to score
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
exports.isBrierResult = isBrierResult;
exports.scoreResolvedMarket = scoreResolvedMarket;
exports.scoreMarketById = scoreMarketById;
exports.scoreAllResolvedMarkets = scoreAllResolvedMarkets;
exports.loadScoresForMarket = loadScoresForMarket;
exports.isMarketFullyScored = isMarketFullyScored;
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const prediction_snapshot_1 = require("./prediction-snapshot");
const brier_score_1 = require("./brier-score");
const resolve_market_1 = require("./resolve-market");
// ============================================================
// TYPE GUARDS
// ============================================================
function isBrierResult(obj) {
    if (typeof obj !== 'object' || obj === null)
        return false;
    const result = obj;
    return (result.schemaVersion === 1 &&
        typeof result.assessmentHash === 'string' &&
        typeof result.probability === 'number' &&
        (result.outcome === 0 || result.outcome === 1) &&
        typeof result.brierScore === 'number' &&
        typeof result.resolvedAt === 'number' &&
        typeof result.scoredAt === 'number');
}
// ============================================================
// SCORE STORAGE
// ============================================================
/**
 * Check if a Brier score already exists.
 */
async function scoreExists(region, marketId, assessmentHash) {
    try {
        const db = admin.database();
        const path = `brier_scores/${region}/${marketId}/${assessmentHash}`;
        const snapshot = await db.ref(path).once('value');
        return snapshot.exists();
    }
    catch (error) {
        return false;
    }
}
/**
 * Write a Brier score result.
 *
 * This is a WRITE-ONCE operation. Existing scores are never overwritten.
 */
async function writeBrierResult(result) {
    try {
        const db = admin.database();
        const path = `brier_scores/${result.region}/${result.marketId}/${result.assessmentHash}`;
        // Check if already exists (idempotent)
        const existing = await db.ref(path).once('value');
        if (existing.exists()) {
            firebase_functions_1.logger.debug(`[ScoreMarket] Score already exists: ${path}`);
            return false;
        }
        // Write score
        await db.ref(path).set(result);
        firebase_functions_1.logger.debug(`[ScoreMarket] Written: ${path}, Brier=${result.brierScore.toFixed(4)}`);
        return true;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ScoreMarket] Write failed: ${error.message}`);
        return false;
    }
}
// ============================================================
// SCORING PIPELINE
// ============================================================
/**
 * Score all predictions for a single resolved market.
 *
 * Pipeline:
 * 1. Load all PredictionSnapshots for this market
 * 2. For each snapshot, compute Brier score
 * 3. Write BrierResult (skip if already exists)
 *
 * @param resolvedMarket - Market with known outcome
 * @returns Scoring result with counts
 */
async function scoreResolvedMarket(resolvedMarket) {
    const { region, marketId, outcome, resolvedAt } = resolvedMarket;
    const result = {
        region,
        marketId,
        snapshotsFound: 0,
        scoresWritten: 0,
        scoresSkipped: 0,
        errors: [],
    };
    firebase_functions_1.logger.info(`[ScoreMarket] Scoring ${region}/${marketId}, outcome=${outcome}`);
    // 1. Load all prediction snapshots
    const snapshots = await (0, prediction_snapshot_1.loadSnapshotsForMarket)(region, marketId);
    result.snapshotsFound = snapshots.length;
    if (snapshots.length === 0) {
        firebase_functions_1.logger.info(`[ScoreMarket] No snapshots found for ${region}/${marketId}`);
        return result;
    }
    firebase_functions_1.logger.info(`[ScoreMarket] Found ${snapshots.length} snapshots for ${region}/${marketId}`);
    // 2. Score each snapshot
    for (const snapshot of snapshots) {
        try {
            // Check if already scored
            const exists = await scoreExists(region, marketId, snapshot.assessmentHash);
            if (exists) {
                result.scoresSkipped++;
                continue;
            }
            // Compute Brier score
            const brierScore = (0, brier_score_1.computeBrier)(snapshot.probability, outcome);
            // Build result
            const brierResult = {
                schemaVersion: 1,
                assessmentHash: snapshot.assessmentHash,
                probability: snapshot.probability,
                outcome,
                brierScore,
                resolvedAt,
                scoredAt: Date.now(),
                region,
                marketId,
                engineVersion: snapshot.engineVersion,
            };
            // Write result
            const written = await writeBrierResult(brierResult);
            if (written) {
                result.scoresWritten++;
            }
            else {
                result.scoresSkipped++;
            }
        }
        catch (error) {
            result.errors.push(`${snapshot.assessmentHash}: ${error.message}`);
        }
    }
    firebase_functions_1.logger.info(`[ScoreMarket] ${region}/${marketId}: ${result.scoresWritten} written, ${result.scoresSkipped} skipped`);
    return result;
}
/**
 * Score a market by ID (loads market data and checks resolution).
 *
 * @param region - Region identifier
 * @param marketId - Market identifier
 * @returns Scoring result, or null if market not resolved
 */
async function scoreMarketById(region, marketId) {
    // Load market
    const market = await (0, resolve_market_1.loadMarket)(region, marketId);
    if (!market) {
        firebase_functions_1.logger.warn(`[ScoreMarket] Market not found: ${region}/${marketId}`);
        return null;
    }
    // Check resolution
    const status = (0, resolve_market_1.checkResolution)(market);
    if (!status.isResolved) {
        firebase_functions_1.logger.debug(`[ScoreMarket] Market not resolved: ${region}/${marketId}`);
        return null;
    }
    if (status.outcome === undefined) {
        firebase_functions_1.logger.warn(`[ScoreMarket] Cannot determine outcome for ${region}/${marketId}: ${status.error}`);
        return null;
    }
    // Build resolved market
    const resolvedMarket = {
        region,
        marketId,
        outcome: status.outcome,
        resolvedAt: status.resolvedAt || Date.now(),
        question: market.question || market.title,
    };
    // Score it
    return scoreResolvedMarket(resolvedMarket);
}
// ============================================================
// BATCH SCORING
// ============================================================
/**
 * Score all resolved markets that don't have complete scores.
 *
 * This is the main entry point for the weekly backtest job.
 *
 * @param resolvedMarkets - Markets to score
 * @returns Batch result summary
 */
async function scoreAllResolvedMarkets(resolvedMarkets) {
    const batchResult = {
        marketsProcessed: 0,
        totalScoresWritten: 0,
        totalScoresSkipped: 0,
        errors: [],
        results: [],
    };
    firebase_functions_1.logger.info(`[ScoreMarket] Batch scoring ${resolvedMarkets.length} markets`);
    for (const market of resolvedMarkets) {
        try {
            const result = await scoreResolvedMarket(market);
            batchResult.marketsProcessed++;
            batchResult.totalScoresWritten += result.scoresWritten;
            batchResult.totalScoresSkipped += result.scoresSkipped;
            batchResult.errors.push(...result.errors);
            batchResult.results.push(result);
        }
        catch (error) {
            batchResult.errors.push(`${market.region}/${market.marketId}: ${error.message}`);
        }
    }
    firebase_functions_1.logger.info(`[ScoreMarket] Batch complete: ${batchResult.marketsProcessed} markets, ${batchResult.totalScoresWritten} scores written`);
    return batchResult;
}
// ============================================================
// SCORE LOADING
// ============================================================
/**
 * Load all Brier scores for a market.
 */
async function loadScoresForMarket(region, marketId) {
    try {
        const db = admin.database();
        const path = `brier_scores/${region}/${marketId}`;
        const snapshot = await db.ref(path).once('value');
        const data = snapshot.val();
        if (!data) {
            return [];
        }
        const scores = [];
        for (const hash of Object.keys(data)) {
            const score = data[hash];
            if (isBrierResult(score)) {
                scores.push(score);
            }
        }
        // Sort by scoredAt (oldest first)
        scores.sort((a, b) => a.scoredAt - b.scoredAt);
        return scores;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ScoreMarket] Load failed for ${region}/${marketId}: ${error.message}`);
        return [];
    }
}
/**
 * Check if a market has been fully scored.
 *
 * Returns true if all prediction snapshots have corresponding scores.
 */
async function isMarketFullyScored(region, marketId) {
    const snapshots = await (0, prediction_snapshot_1.loadSnapshotsForMarket)(region, marketId);
    if (snapshots.length === 0) {
        return true; // No predictions = nothing to score
    }
    const scores = await loadScoresForMarket(region, marketId);
    const scoredHashes = new Set(scores.map(s => s.assessmentHash));
    // Check if all snapshots have been scored
    return snapshots.every(snap => scoredHashes.has(snap.assessmentHash));
}
//# sourceMappingURL=score-resolved-market.js.map