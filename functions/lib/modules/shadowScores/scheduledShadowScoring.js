"use strict";
/**
 * Scheduled Shadow Scoring (V1.1)
 *
 * Daily job that:
 * 1. Scores all unscored resolved markets
 * 2. Recomputes calibration buckets
 *
 * INVARIANT: This is shadow scoring - READ-ONLY, no feedback to beliefs.
 * Runs daily at 6 AM UTC (after resolution poll has had time to run).
 */
var _a, _b;
Object.defineProperty(exports, "__esModule", { value: true });
exports.getShadowScoringStatus = exports.runShadowScoringManual = exports.scheduledShadowScoring = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const crypto_1 = require("crypto");
const utils_1 = require("../../utils");
const computeBrier_1 = require("./computeBrier");
const computeCalibration_1 = require("./computeCalibration");
// System version for audit trail
const SYSTEM_VERSION = (_b = (_a = process.env.AIE_VERSION) !== null && _a !== void 0 ? _a : process.env.GIT_SHA) !== null && _b !== void 0 ? _b : "dev";
// ============================================================
// SCORING JOB
// ============================================================
async function runShadowScoring() {
    const db = (0, utils_1.getDb)();
    const runId = (0, crypto_1.randomUUID)();
    const runContextId = `shadow-scoring-${runId}`;
    const startedAt = new Date().toISOString();
    const errors = [];
    firebase_functions_1.logger.info(`[ShadowScoring] Starting run ${runId}`);
    // ════════════════════════════════════════════════════════════
    // 1. SCORE ALL UNSCORED MARKETS
    // ════════════════════════════════════════════════════════════
    let scoreResult;
    try {
        scoreResult = await (0, computeBrier_1.scoreAllUnscored)(runContextId);
        firebase_functions_1.logger.info(`[ShadowScoring] Scored ${scoreResult.scored} markets`);
    }
    catch (error) {
        const msg = `Scoring failed: ${error.message}`;
        firebase_functions_1.logger.error(`[ShadowScoring] ${msg}`);
        errors.push(msg);
        scoreResult = {
            scored: 0,
            skipped: 0,
            void: 0,
            unscorable: 0,
            alreadyScored: 0,
            errors: 1
        };
    }
    // ════════════════════════════════════════════════════════════
    // 2. RECOMPUTE CALIBRATION
    // ════════════════════════════════════════════════════════════
    try {
        const calibration = await (0, computeCalibration_1.computeCalibration)(runContextId);
        firebase_functions_1.logger.info(`[ShadowScoring] Calibration complete: mean Brier=${calibration.meanBrierScore.toFixed(4)}`);
    }
    catch (error) {
        const msg = `Calibration failed: ${error.message}`;
        firebase_functions_1.logger.error(`[ShadowScoring] ${msg}`);
        errors.push(msg);
    }
    // ════════════════════════════════════════════════════════════
    // 3. RECORD RUN
    // ════════════════════════════════════════════════════════════
    const completedAt = new Date().toISOString();
    const run = {
        runId,
        runContextId,
        startedAt,
        completedAt,
        marketsScored: scoreResult.scored,
        marketsSkipped: scoreResult.skipped + scoreResult.alreadyScored,
        marketsVoid: scoreResult.void,
        marketsUnscorable: scoreResult.unscorable,
        errors,
        systemVersion: SYSTEM_VERSION
    };
    await db.ref(`shadow_scores/_runs/${runId}`).set(run);
    await db.ref("system/lastShadowScoringRun").set({
        runId,
        completedAt,
        marketsScored: scoreResult.scored
    });
    firebase_functions_1.logger.info(`[ShadowScoring] Run ${runId} complete`);
    return run;
}
// ============================================================
// SCHEDULED FUNCTION
// ============================================================
/**
 * Scheduled shadow scoring - runs daily at 6 AM UTC
 */
exports.scheduledShadowScoring = (0, scheduler_1.onSchedule)({
    schedule: "0 6 * * *", // Daily at 6 AM UTC
    memory: "1GiB",
    timeoutSeconds: 540, // 9 minutes
    retryCount: 1
}, async () => {
    await runShadowScoring();
});
// ============================================================
// MANUAL TRIGGER
// ============================================================
/**
 * Manual trigger for shadow scoring (admin only)
 */
exports.runShadowScoringManual = (0, https_1.onRequest)({
    cors: true,
    memory: "1GiB",
    timeoutSeconds: 540,
}, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    firebase_functions_1.logger.warn("[ShadowScoring] Manual run triggered (NO AUTH, V1)");
    try {
        const result = await runShadowScoring();
        res.json(Object.assign({ ok: true }, result));
    }
    catch (error) {
        firebase_functions_1.logger.error("[ShadowScoring] Manual run error:", error);
        res.status(500).json({
            error: error.message,
        });
    }
});
// ============================================================
// STATUS ENDPOINT
// ============================================================
/**
 * Get shadow scoring status and calibration summary
 */
exports.getShadowScoringStatus = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const [lastRunSnap, calibrationSnap] = await Promise.all([
            db.ref("system/lastShadowScoringRun").once("value"),
            db.ref("shadow_scores/_calibration/summary").once("value")
        ]);
        res.json({
            lastRun: lastRunSnap.val(),
            calibration: calibrationSnap.val()
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=scheduledShadowScoring.js.map