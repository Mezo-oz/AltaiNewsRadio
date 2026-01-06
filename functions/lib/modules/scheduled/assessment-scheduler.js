"use strict";
/**
 * ASSESSMENT SCHEDULER
 *
 * FIX #6: Cost ceiling with persistent cursor.
 * Market count doubling does not double hourly cost.
 *
 * @version 1.1.0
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
exports.getSchedulerStatus = exports.resetSchedulerCursor = exports.retrySkippedAssessments = exports.runDailySnapshot = exports.runScheduledAssessments = void 0;
const functions = __importStar(require("firebase-functions/v1"));
const firebase_functions_1 = require("firebase-functions");
const assessment_hardening_1 = require("../assessment-hardening");
const alerting_1 = require("../core/alerting");
const scheduler_cursor_1 = require("./scheduler-cursor");
// ═══════════════════════════════════════════════════════════════════════════════
// ASSESSMENT RUNNER (STUB)
// ═══════════════════════════════════════════════════════════════════════════════
async function runDeepAssessment(market) {
    // TODO: Implement actual LLM assessment
    firebase_functions_1.logger.info(`[Scheduler] Running deep assessment: ${market.marketId}`);
}
async function runTriageAssessment(market) {
    // TODO: Implement triage assessment
    firebase_functions_1.logger.info(`[Scheduler] Running triage assessment: ${market.marketId}`);
}
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN SCHEDULER
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Run assessments for next batch of markets.
 * Uses cursor for deterministic pagination.
 * Runs every hour.
 */
exports.runScheduledAssessments = functions
    .runWith({ timeoutSeconds: 540, memory: '1GB' })
    .pubsub.schedule('every 1 hours')
    .onRun(async () => {
    const runStartTime = Date.now();
    const maxPerRun = await (0, scheduler_cursor_1.getMaxMarketsPerRun)();
    firebase_functions_1.logger.info(`[Scheduler] Starting assessment run (max ${maxPerRun} markets)`);
    const allMarkets = await (0, scheduler_cursor_1.getActiveMarkets)();
    const cursor = await (0, scheduler_cursor_1.getCursor)();
    const { markets, isNewCycle } = await (0, scheduler_cursor_1.getNextBatch)(allMarkets, cursor, maxPerRun);
    if (isNewCycle) {
        firebase_functions_1.logger.info(`[Scheduler] Starting new cycle over ${allMarkets.length} markets`);
    }
    else {
        firebase_functions_1.logger.info(`[Scheduler] Resuming from cursor: ${cursor === null || cursor === void 0 ? void 0 : cursor.lastMarketId}`);
    }
    if (markets.length === 0) {
        firebase_functions_1.logger.info('[Scheduler] No markets to process');
        return null;
    }
    let assessed = 0;
    let skipped = 0;
    let triaged = 0;
    let lastProcessedId = '';
    for (const market of markets) {
        try {
            const eligibility = await (0, assessment_hardening_1.checkAssessmentEligibility)(market.marketId, market.country);
            if (!eligibility.eligibleForAssessment) {
                await (0, assessment_hardening_1.writeSkipRecord)(market.marketId, market.country, eligibility);
                skipped++;
            }
            else if (eligibility.allowedAssessmentLevel === 'triage') {
                await runTriageAssessment(market);
                triaged++;
            }
            else {
                await runDeepAssessment(market);
                assessed++;
            }
            lastProcessedId = market.marketId;
        }
        catch (error) {
            firebase_functions_1.logger.error(`[Scheduler] Error on ${market.marketId}: ${error.message}`);
            lastProcessedId = market.marketId;
        }
    }
    // Save cursor
    const newCursor = {
        lastMarketId: lastProcessedId,
        lastRunAt: new Date().toISOString(),
        marketsProcessed: markets.length,
        cycleId: isNewCycle ? `cycle_${Date.now()}` : ((cursor === null || cursor === void 0 ? void 0 : cursor.cycleId) || `cycle_${Date.now()}`)
    };
    await (0, scheduler_cursor_1.saveCursor)(newCursor);
    const elapsed = Date.now() - runStartTime;
    firebase_functions_1.logger.info(`[Scheduler] Complete in ${elapsed}ms: ` +
        `${assessed} deep, ${triaged} triage, ${skipped} skipped ` +
        `(${markets.length}/${allMarkets.length} markets this run)`);
    return null;
});
// ═══════════════════════════════════════════════════════════════════════════════
// DAILY SNAPSHOT
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Generate daily integrity snapshot and send alerts.
 * Runs daily at midnight UTC.
 */
exports.runDailySnapshot = functions
    .runWith({ timeoutSeconds: 120 })
    .pubsub.schedule('0 0 * * *')
    .timeZone('UTC')
    .onRun(async () => {
    firebase_functions_1.logger.info('[Scheduler] Generating daily snapshot');
    try {
        const snapshot = await (0, assessment_hardening_1.generateDailySnapshot)();
        await (0, assessment_hardening_1.saveSnapshot)(snapshot);
        if (snapshot.flags.staleCountries.length > 0) {
            await (0, alerting_1.alertStaleCountries)(snapshot.flags.staleCountries);
        }
        if (snapshot.assessments.fallbackRate > 50) {
            await (0, alerting_1.alertHighFallbackRate)(snapshot.assessments.fallbackRate);
        }
        if (snapshot.proposals.pendingProposals > 10) {
            await (0, alerting_1.alertPendingProposalsBacklog)(snapshot.proposals.pendingProposals, snapshot.proposals.oldestPendingProposalHours);
        }
        firebase_functions_1.logger.info(`[Scheduler] Snapshot saved for ${snapshot.date}`);
    }
    catch (error) {
        firebase_functions_1.logger.error(`[Scheduler] Snapshot failed: ${error.message}`);
    }
    return null;
});
// ═══════════════════════════════════════════════════════════════════════════════
// RETRY SKIPPED
// ═══════════════════════════════════════════════════════════════════════════════
const utils_1 = require("../../utils");
/**
 * Retry assessments that were skipped but are now retryable.
 * Runs every 6 hours.
 */
exports.retrySkippedAssessments = functions
    .runWith({ timeoutSeconds: 300 })
    .pubsub.schedule('0 */6 * * *')
    .onRun(async () => {
    firebase_functions_1.logger.info('[Scheduler] Checking retryable skips');
    try {
        const db = (0, utils_1.getDb)();
        const now = new Date().toISOString();
        const skipsRef = db.ref('assessment_skips');
        const snapshot = await skipsRef.once('value');
        if (!snapshot.exists())
            return null;
        let retried = 0;
        snapshot.forEach((marketSnap) => {
            marketSnap.forEach((skipSnap) => {
                const skip = skipSnap.val();
                if (skip.retryable && skip.retryAfter && skip.retryAfter < now) {
                    retried++;
                }
            });
        });
        firebase_functions_1.logger.info(`[Scheduler] Identified ${retried} retryable assessments`);
    }
    catch (error) {
        firebase_functions_1.logger.error(`[Scheduler] Retry check failed: ${error.message}`);
    }
    return null;
});
// ═══════════════════════════════════════════════════════════════════════════════
// ADMIN FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════
exports.resetSchedulerCursor = functions.https.onCall(async (data, context) => {
    var _a;
    if (!((_a = context.auth) === null || _a === void 0 ? void 0 : _a.token.admin)) {
        throw new functions.https.HttpsError('permission-denied', 'Admin required');
    }
    await (0, scheduler_cursor_1.resetCursor)();
    firebase_functions_1.logger.info(`[Scheduler] Cursor reset by ${context.auth.uid}`);
    return { success: true };
});
exports.getSchedulerStatus = functions.https.onCall(async (data, context) => {
    var _a, _b;
    if (!((_a = context.auth) === null || _a === void 0 ? void 0 : _a.token.admin) && !((_b = context.auth) === null || _b === void 0 ? void 0 : _b.token.ops)) {
        throw new functions.https.HttpsError('permission-denied', 'Ops or Admin required');
    }
    return await (0, scheduler_cursor_1.getSchedulerProgress)();
});
//# sourceMappingURL=assessment-scheduler.js.map