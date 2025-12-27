"use strict";
/**
 * Promotion Engine Controller (V1.1)
 *
 * READ-ONLY.
 * This controller NEVER:
 * - enables learning
 * - writes flags
 * - mutates beliefs
 *
 * It only reports eligibility under defined rules.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPromotionEligibility = void 0;
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const params_1 = require("firebase-functions/params");
const utils_1 = require("../../utils");
const requireApiKey_1 = require("../../api/auth/requireApiKey");
// Secret required because requireApiKey -> getApiKeysDb
const API_KEYS_FIRESTORE_DB_ID = (0, params_1.defineSecret)("API_KEYS_FIRESTORE_DB_ID");
const THRESHOLDS = {
    MIN_RESOLVED_GLOBAL: 100,
    MIN_SCORING_COVERAGE: 0.95,
    MIN_TEMPORAL_DAYS: 90,
};
exports.getPromotionEligibility = (0, https_1.onRequest)({
    cors: true,
    secrets: [API_KEYS_FIRESTORE_DB_ID],
}, async (req, res) => {
    var _a;
    try {
        // ------------------------------------------------------------
        // Auth (read-only governance endpoint)
        // ------------------------------------------------------------
        const { scopes } = await (0, requireApiKey_1.requireApiKey)(req);
        if (!scopes.readiness) {
            res.status(403).json({ error: "Missing scope: readiness" });
            return;
        }
        const db = (0, utils_1.getDb)();
        // ------------------------------------------------------------
        // Gather signals
        // ------------------------------------------------------------
        const [resolutionsSnap, shadowSnap, invariantSnap] = await Promise.all([
            db.ref("resolutions").once("value"),
            db.ref("shadow_scores").once("value"),
            db.ref("system/invariants").once("value"), // may not exist yet
        ]);
        const resolvedCount = resolutionsSnap.numChildren();
        const shadowScoredCount = shadowSnap.numChildren();
        const scoringCoverage = resolvedCount > 0
            ? shadowScoredCount / resolvedCount
            : 0;
        const invariantFailures = invariantSnap.exists()
            ? (_a = invariantSnap.val().failed) !== null && _a !== void 0 ? _a : 0
            : 0;
        // ------------------------------------------------------------
        // Gates (hard requirements)
        // ------------------------------------------------------------
        const gates = {
            dataSufficiency: resolvedCount >= THRESHOLDS.MIN_RESOLVED_GLOBAL,
            scoringCoverage: scoringCoverage >= THRESHOLDS.MIN_SCORING_COVERAGE,
            calibrationStability: false, // intentionally stubbed
            temporalCoverage: false, // requires historical span calc (future)
            invariantIntegrity: invariantFailures === 0,
        };
        // ------------------------------------------------------------
        // Eligibility logic (conservative)
        // ------------------------------------------------------------
        let eligibleLevel = 0;
        const reasons = [];
        if (!gates.dataSufficiency) {
            reasons.push("Insufficient resolved markets");
        }
        if (!gates.scoringCoverage) {
            reasons.push("Shadow scoring coverage below threshold");
        }
        if (!gates.invariantIntegrity) {
            reasons.push("Invariant failures detected");
        }
        if (!gates.calibrationStability) {
            reasons.push("Calibration stability not evaluated");
        }
        if (!gates.temporalCoverage) {
            reasons.push("Temporal coverage insufficient");
        }
        if (gates.dataSufficiency &&
            gates.scoringCoverage &&
            gates.invariantIntegrity) {
            eligibleLevel = 1; // Shadow learning only
        }
        const result = {
            eligibleLevel,
            promotionEligible: eligibleLevel > 0,
            reasons,
            metrics: {
                resolvedCount,
                scoringCoverage: Number(scoringCoverage.toFixed(3)),
                invariantFailures,
            },
            gates,
        };
        firebase_functions_1.logger.info("[PromotionEngine] Eligibility evaluated", result);
        res.json(result);
    }
    catch (err) {
        res.status(401).json({
            error: err.message,
        });
    }
});
//# sourceMappingURL=promotionController.js.map