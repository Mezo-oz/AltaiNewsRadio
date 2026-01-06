"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runScheduledAssessment = runScheduledAssessment;
const firebase_functions_1 = require("firebase-functions");
const context_1 = require("../../unified-ingestion/context");
const eligibility_checker_1 = require("../../assessment-hardening/eligibility-checker");
const skip_writer_1 = require("../eligibility/skip-writer");
async function runScheduledAssessment() {
    var _a;
    firebase_functions_1.logger.info("[Scheduled:Assessment] Starting assessment loop");
    const db = (0, context_1.getDb)();
    // 🔹 LOAD MARKETS (adjust path ONLY if your schema differs)
    const snap = await db.ref("markets").once("value");
    const marketsObj = (_a = snap.val()) !== null && _a !== void 0 ? _a : {};
    const markets = Object.entries(marketsObj).map(([marketId, data]) => (Object.assign({ marketId, country: data.country }, data)));
    firebase_functions_1.logger.info(`[Scheduled:Assessment] Loaded ${markets.length} markets`);
    if (markets.length === 0) {
        firebase_functions_1.logger.warn("[Scheduled:Assessment] No markets found — exiting");
        return;
    }
    for (const market of markets) {
        firebase_functions_1.logger.info(`[Scheduled:Assessment] Evaluating market ${market.marketId}`);
        const eligibility = await (0, eligibility_checker_1.checkAssessmentEligibility)(market.marketId, market.country);
        if (!eligibility.eligibleForAssessment) {
            firebase_functions_1.logger.info(`[Scheduled:Assessment] Skipping ${market.marketId}: ${eligibility.eligibilityReason}`);
            await (0, skip_writer_1.writeSkipRecord)(market.marketId, market.country, eligibility);
            continue;
        }
        // 🔒 V1: assessment execution gated / disabled
        firebase_functions_1.logger.info(`[Scheduled:Assessment] ${market.marketId} eligible (${eligibility.allowedAssessmentLevel})`);
    }
    firebase_functions_1.logger.info("[Scheduled:Assessment] Assessment loop complete");
}
//# sourceMappingURL=scheduledAssessmentCore.js.map