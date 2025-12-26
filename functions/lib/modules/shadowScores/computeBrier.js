"use strict";
/**
 * Brier Score Computation (V1.1)
 *
 * Computes Brier score and directional accuracy for a resolved market.
 *
 * INVARIANT: This is shadow scoring - READ-ONLY, no feedback.
 * Scores are written to /shadow_scores/, never to beliefs or markets.
 */
var _a, _b;
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeBrierScore = computeBrierScore;
exports.computeDirectionalCorrectness = computeDirectionalCorrectness;
exports.computeConfidence = computeConfidence;
exports.scoreSingleMarket = scoreSingleMarket;
exports.scoreAllUnscored = scoreAllUnscored;
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../../utils");
const selectFinalSnapshot_1 = require("./selectFinalSnapshot");
// System version for audit trail
const SYSTEM_VERSION = (_b = (_a = process.env.AIE_VERSION) !== null && _a !== void 0 ? _a : process.env.GIT_SHA) !== null && _b !== void 0 ? _b : "dev";
// ============================================================
// BRIER SCORE FORMULA
// ============================================================
/**
 * Compute Brier score for a single prediction
 *
 * Brier Score = (forecast - outcome)²
 * - forecast: probability as 0-1
 * - outcome: 1 for YES, 0 for NO
 *
 * Range: 0 (perfect) to 1 (worst)
 */
function computeBrierScore(forecastProbability, // 0-100 scale
outcome) {
    // Normalize to 0-1
    const forecast = forecastProbability > 1
        ? forecastProbability / 100
        : forecastProbability;
    const error = forecast - outcome;
    return error * error;
}
/**
 * Compute directional correctness
 *
 * Returns true if:
 * - forecast >= 50% and outcome = YES, or
 * - forecast < 50% and outcome = NO
 */
function computeDirectionalCorrectness(forecastProbability, // 0-100 scale
outcome) {
    const p = forecastProbability > 1 ? forecastProbability : forecastProbability * 100;
    if (outcome === 1) {
        return p >= 50;
    }
    else {
        return p < 50;
    }
}
/**
 * Compute confidence (how far from 50%)
 */
function computeConfidence(forecastProbability) {
    const p = forecastProbability > 1 ? forecastProbability : forecastProbability * 100;
    return Math.abs(p - 50) / 50;
}
/**
 * Score a single resolved market
 *
 * Writes:
 * - /shadow_scores/{marketId}/brier
 * - /shadow_scores/{marketId}/directional
 */
async function scoreSingleMarket(resolutionId, runContextId) {
    const db = (0, utils_1.getDb)();
    // ════════════════════════════════════════════════════════════
    // 1. GET RESOLUTION
    // ════════════════════════════════════════════════════════════
    const resSnap = await db.ref(`resolutions/${resolutionId}`).once("value");
    if (!resSnap.exists()) {
        return { scored: false, reason: "resolution_not_found" };
    }
    const resolution = resSnap.val();
    // ════════════════════════════════════════════════════════════
    // 2. SKIP VOID MARKETS
    // ════════════════════════════════════════════════════════════
    if (resolution.outcomeNumeric === null) {
        return { scored: false, reason: "void_market" };
    }
    const marketId = resolution.marketId;
    const outcome = resolution.outcomeNumeric;
    // ════════════════════════════════════════════════════════════
    // 3. CHECK IF ALREADY SCORED
    // ════════════════════════════════════════════════════════════
    const existingScore = await db.ref(`shadow_scores/${marketId}/brier`).once("value");
    if (existingScore.exists()) {
        return { scored: false, reason: "already_scored" };
    }
    // ════════════════════════════════════════════════════════════
    // 4. SELECT FINAL SNAPSHOT
    // ════════════════════════════════════════════════════════════
    const selected = await (0, selectFinalSnapshot_1.selectFinalSnapshot)(marketId, resolution.effectiveAt);
    if (!selected) {
        firebase_functions_1.logger.warn(`[ShadowScore] No snapshot found for ${marketId}`);
        return { scored: false, reason: "no_snapshot_found" };
    }
    const { snapshot, source: snapshotType } = selected;
    const forecastProbability = snapshot.probability;
    // ════════════════════════════════════════════════════════════
    // 5. COMPUTE BRIER SCORE
    // ════════════════════════════════════════════════════════════
    const brierScore = computeBrierScore(forecastProbability, outcome);
    const now = new Date().toISOString();
    const brierRecord = {
        schemaVersion: 1,
        marketId,
        region: resolution.region,
        brierScore,
        forecastProbability,
        outcome,
        snapshotId: snapshot.snapshotId,
        snapshotType,
        resolutionId,
        runContextId,
        scoredAt: now,
        systemVersion: SYSTEM_VERSION
    };
    await db.ref(`shadow_scores/${marketId}/brier`).set(brierRecord);
    // ════════════════════════════════════════════════════════════
    // 6. COMPUTE DIRECTIONAL SCORE
    // ════════════════════════════════════════════════════════════
    const directionalCorrect = computeDirectionalCorrectness(forecastProbability, outcome);
    const confidence = computeConfidence(forecastProbability);
    const directionalRecord = {
        schemaVersion: 1,
        marketId,
        region: resolution.region,
        correct: directionalCorrect,
        forecastProbability,
        outcome,
        confidence,
        snapshotId: snapshot.snapshotId,
        resolutionId,
        scoredAt: now,
        systemVersion: SYSTEM_VERSION
    };
    await db.ref(`shadow_scores/${marketId}/directional`).set(directionalRecord);
    firebase_functions_1.logger.info(`[ShadowScore] Scored ${marketId}: Brier=${brierScore.toFixed(4)}, Correct=${directionalCorrect}`);
    return {
        scored: true,
        brierScore,
        directionalCorrect
    };
}
/**
 * Score all unscored resolved markets
 */
async function scoreAllUnscored(runContextId) {
    const db = (0, utils_1.getDb)();
    const result = {
        scored: 0,
        skipped: 0,
        void: 0,
        unscorable: 0,
        alreadyScored: 0,
        errors: 0
    };
    // Get all resolutions
    const resolutionsSnap = await db.ref("resolutions").once("value");
    const resolutions = resolutionsSnap.val() || {};
    for (const [resolutionId, resolution] of Object.entries(resolutions)) {
        // Skip superseded resolutions
        if (resolution.supersededAt) {
            result.skipped++;
            continue;
        }
        try {
            const scoreResult = await scoreSingleMarket(resolutionId, runContextId);
            if (scoreResult.scored) {
                result.scored++;
            }
            else {
                switch (scoreResult.reason) {
                    case "void_market":
                        result.void++;
                        break;
                    case "no_snapshot_found":
                        result.unscorable++;
                        break;
                    case "already_scored":
                        result.alreadyScored++;
                        break;
                    default:
                        result.skipped++;
                }
            }
        }
        catch (error) {
            firebase_functions_1.logger.error(`[ShadowScore] Error scoring ${resolutionId}:`, error);
            result.errors++;
        }
    }
    return result;
}
//# sourceMappingURL=computeBrier.js.map