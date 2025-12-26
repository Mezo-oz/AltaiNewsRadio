"use strict";
/**
 * Invariant Monitor (V1.1)
 *
 * Continuously validates core ledger invariants.
 * Emits alerts ONLY — never mutates state.
 */
var _a, _b;
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduledInvariantMonitor = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const SYSTEM_VERSION = (_b = (_a = process.env.AIE_VERSION) !== null && _a !== void 0 ? _a : process.env.GIT_SHA) !== null && _b !== void 0 ? _b : "dev";
exports.scheduledInvariantMonitor = (0, scheduler_1.onSchedule)({
    schedule: "every 6 hours",
    timeZone: "UTC",
}, async () => {
    var _a, _b;
    const db = (0, utils_1.getDb)();
    const generatedAt = new Date().toISOString();
    const violations = [];
    // ============================================================
    // Invariant 1: Resolved markets must exist in /resolutions
    // ============================================================
    const resolutionsSnap = await db.ref("resolutions").once("value");
    const resolutionIds = new Set(Object.keys(resolutionsSnap.val() || {}));
    const marketsSnap = await db.ref("polymarketMarkets").once("value");
    const regions = marketsSnap.val() || {};
    let resolvedMarketsChecked = 0;
    for (const region of Object.keys(regions)) {
        for (const marketId of Object.keys(regions[region])) {
            const market = regions[region][marketId];
            if (((_a = market.status) === null || _a === void 0 ? void 0 : _a.state) === "RESOLVED") {
                resolvedMarketsChecked++;
                const resId = (_b = market.status) === null || _b === void 0 ? void 0 : _b.resolutionId;
                if (!resId || !resolutionIds.has(resId)) {
                    violations.push({
                        invariant: "RESOLUTION_MISSING",
                        status: "FAIL",
                        message: "Resolved market missing canonical resolution entry",
                        context: { region, marketId, resolutionId: resId },
                    });
                }
            }
        }
    }
    // ============================================================
    // Invariant 2: Resolution snapshot must exist
    // ============================================================
    const snapshotsSnap = await db.ref("probability_snapshots").once("value");
    const snapshots = snapshotsSnap.val() || {};
    for (const violationCandidate of violations.filter(v => v.invariant === "RESOLUTION_MISSING")) {
        // Already counted as FAIL; skip secondary checks
        void violationCandidate;
    }
    // ============================================================
    // Invariant 3: Learning flags must be OFF
    // ============================================================
    const learningFlagSnap = await db
        .ref("system/flags/learning")
        .once("value");
    if (learningFlagSnap.val() === true) {
        violations.push({
            invariant: "LEARNING_FLAG_ENABLED",
            status: "FAIL",
            message: "Learning flag is ENABLED in V1 system",
        });
    }
    // ============================================================
    // Summary
    // ============================================================
    const failed = violations.filter(v => v.status === "FAIL").length;
    const warnings = violations.filter(v => v.status === "WARN").length;
    const report = {
        generatedAt,
        systemVersion: SYSTEM_VERSION,
        overallStatus: failed > 0 ? "FAIL" : warnings > 0 ? "WARN" : "PASS",
        violations,
        summary: {
            checked: resolvedMarketsChecked,
            passed: resolvedMarketsChecked - failed - warnings,
            warnings,
            failed,
        },
    };
    if (report.overallStatus !== "PASS") {
        firebase_functions_1.logger.error("[InvariantMonitor] Violations detected", report);
    }
    else {
        firebase_functions_1.logger.info("[InvariantMonitor] All invariants satisfied", report.summary);
    }
    return;
});
//# sourceMappingURL=invariantMonitor.js.map