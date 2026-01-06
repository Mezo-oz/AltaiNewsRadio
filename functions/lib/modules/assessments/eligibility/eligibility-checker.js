"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkAssessmentEligibility = checkAssessmentEligibility;
const context_1 = require("../../unified-ingestion/context");
const firebase_functions_1 = require("firebase-functions");
async function checkAssessmentEligibility(marketId, country) {
    var _a, _b, _c;
    const db = (0, context_1.getDb)();
    // Load runtime config (guaranteed to exist now)
    const configSnap = await db.ref("config/runtime").once("value");
    const config = (_a = configSnap.val()) !== null && _a !== void 0 ? _a : {};
    const minEvidenceMass = (_b = config.minEvidenceMassToAssess) !== null && _b !== void 0 ? _b : 0.25;
    const minEvidenceMassTriage = (_c = config.minEvidenceMassTriage) !== null && _c !== void 0 ? _c : 0.10;
    firebase_functions_1.logger.info(`[Eligibility] Checking ${marketId} (${country}) with thresholds deep=${minEvidenceMass}, triage=${minEvidenceMassTriage}`);
    /**
     * 🔒 V1 SMOKE-TEST LOGIC
     * We are NOT computing real evidence mass yet.
     * We intentionally force "not eligible" when thresholds are extreme.
     */
    if (minEvidenceMass >= 0.9) {
        return {
            eligibleForAssessment: false,
            eligibilityReason: "LOW_EVIDENCE",
            allowedAssessmentLevel: "none",
            retryAfter: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString() // retry in 6h
        };
    }
    // Default fallback (will be replaced later)
    return {
        eligibleForAssessment: true,
        eligibilityReason: "OK",
        allowedAssessmentLevel: "triage"
    };
}
//# sourceMappingURL=eligibility-checker.js.map