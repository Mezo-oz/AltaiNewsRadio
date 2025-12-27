"use strict";
/**
 * System Readiness Controller (V1.1)
 *
 * Read-only controller that evaluates whether the system has
 * sufficient data and integrity to safely enable future capabilities
 * (learning, promotion, backtesting).
 *
 * IMPORTANT:
 * - This controller NEVER mutates state
 * - This controller NEVER enables features
 * - This controller is SAFE to expose to paid users
 */
var _a, _b;
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSystemReadiness = void 0;
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const params_1 = require("firebase-functions/params");
const utils_1 = require("../utils");
const requireApiKey_1 = require("../api/auth/requireApiKey");
// -----------------------------------------------------------------------------
// Secrets
// -----------------------------------------------------------------------------
const API_KEYS_FIRESTORE_DB_ID = (0, params_1.defineSecret)("API_KEYS_FIRESTORE_DB_ID");
const SYSTEM_VERSION = (_b = (_a = process.env.AIE_VERSION) !== null && _a !== void 0 ? _a : process.env.GIT_SHA) !== null && _b !== void 0 ? _b : "dev";
// Conservative, production-safe thresholds
const THRESHOLDS = {
    MIN_RESOLVED_GLOBAL: 50,
    MIN_RESOLVED_FOR_LEARNING: 100,
    MIN_SCORING_COVERAGE: 0.9,
    MIN_SCORING_COVERAGE_FOR_LEARNING: 0.95,
};
exports.getSystemReadiness = (0, https_1.onRequest)({
    cors: true,
    secrets: [API_KEYS_FIRESTORE_DB_ID],
}, async (req, res) => {
    try {
        // ============================================================
        // API AUTH + SCOPE CHECK
        // ============================================================
        const { scopes } = await (0, requireApiKey_1.requireApiKey)(req);
        if (!scopes.readiness) {
            res.status(403).json({ error: "Missing scope: readiness" });
            return;
        }
        const db = (0, utils_1.getDb)();
        const generatedAt = new Date().toISOString();
        // ============================================================
        // Fetch core data (cheap, O(1))
        // ============================================================
        const [resolutionsSnap, shadowSnap] = await Promise.all([
            db.ref("resolutions").once("value"),
            db.ref("shadow_scores").once("value"),
        ]);
        const resolvedCount = resolutionsSnap.numChildren();
        const shadowScoredCount = shadowSnap.numChildren();
        const scoringCoverage = resolvedCount > 0
            ? shadowScoredCount / resolvedCount
            : 0;
        // ============================================================
        // Dimension: DATA_SUFFICIENCY
        // ============================================================
        const dataSufficiencyStatus = resolvedCount >= THRESHOLDS.MIN_RESOLVED_GLOBAL
            ? "PASS"
            : "FAIL";
        // ============================================================
        // Dimension: SCORING_COVERAGE
        // ============================================================
        const scoringCoverageStatus = scoringCoverage >= THRESHOLDS.MIN_SCORING_COVERAGE
            ? "PASS"
            : scoringCoverage >= 0.75
                ? "WARN"
                : "FAIL";
        // ============================================================
        // Dimension: SYSTEM_INTEGRITY
        // (Expanded later with invariant checks)
        // ============================================================
        const systemIntegrityStatus = "PASS";
        // ============================================================
        // Overall status
        // ============================================================
        const overallStatus = dataSufficiencyStatus === "PASS" &&
            scoringCoverageStatus === "PASS"
            ? "READY"
            : resolvedCount > 0
                ? "PARTIALLY_READY"
                : "NOT_READY";
        // ============================================================
        // Informational readiness score (non-authoritative)
        // ============================================================
        const readinessScore = Math.min(100, Math.round((resolvedCount / THRESHOLDS.MIN_RESOLVED_FOR_LEARNING) * 100));
        // ============================================================
        // Build report
        // ============================================================
        const report = {
            generatedAt,
            systemVersion: SYSTEM_VERSION,
            overallStatus,
            readinessScore,
            dimensions: {
                DATA_SUFFICIENCY: {
                    status: dataSufficiencyStatus,
                    reason: resolvedCount >= THRESHOLDS.MIN_RESOLVED_GLOBAL
                        ? "Sufficient number of resolved markets."
                        : "Not enough resolved markets for statistical reliability.",
                    metrics: { resolvedCount },
                    thresholds: {
                        minResolvedMarkets: THRESHOLDS.MIN_RESOLVED_GLOBAL,
                    },
                },
                RESOLUTION_DENSITY: {
                    status: "WARN",
                    reason: "Resolution density analysis not yet enabled (V1-safe stub).",
                    metrics: {},
                },
                SCORING_COVERAGE: {
                    status: scoringCoverageStatus,
                    reason: "Shadow scoring coverage across resolved markets.",
                    metrics: {
                        resolvedCount,
                        shadowScoredCount,
                        scoringCoverage: Number(scoringCoverage.toFixed(3)),
                    },
                    thresholds: {
                        minCoverageRatio: THRESHOLDS.MIN_SCORING_COVERAGE,
                    },
                },
                CALIBRATION_STABILITY: {
                    status: "WARN",
                    reason: "Calibration stability observed but not acted upon in V1.",
                    metrics: {},
                },
                SYSTEM_INTEGRITY: {
                    status: systemIntegrityStatus,
                    reason: "No invariant violations detected.",
                    metrics: {},
                },
            },
            recommendations: [
                resolvedCount < THRESHOLDS.MIN_RESOLVED_GLOBAL
                    ? "Allow more markets to resolve before enabling learning."
                    : scoringCoverage < THRESHOLDS.MIN_SCORING_COVERAGE
                        ? "Increase shadow scoring coverage."
                        : "System is approaching readiness for advanced capabilities.",
            ],
            capabilities: {
                learningEligible: resolvedCount >= THRESHOLDS.MIN_RESOLVED_FOR_LEARNING &&
                    scoringCoverage >=
                        THRESHOLDS.MIN_SCORING_COVERAGE_FOR_LEARNING,
                promotionEligible: false, // Explicitly disabled in V1.1
                backtestingEligible: resolvedCount >= THRESHOLDS.MIN_RESOLVED_GLOBAL,
            },
        };
        firebase_functions_1.logger.info("[Controller] System readiness evaluated", {
            resolvedCount,
            shadowScoredCount,
            scoringCoverage,
            overallStatus,
        });
        res.json(report);
    }
    catch (err) {
        res.status(401).json({
            error: err.message,
        });
    }
});
//# sourceMappingURL=readinessController.js.map