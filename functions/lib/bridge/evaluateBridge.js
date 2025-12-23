"use strict";
// functions/src/bridge/evaluateBridge.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.evaluateBridge = evaluateBridge;
const duplicateEcho_1 = require("./gates/duplicateEcho");
const ingestionHealth_1 = require("./gates/ingestionHealth");
const canonicalCompleteness_1 = require("./gates/canonicalCompleteness");
const temporalCoverage_1 = require("./gates/temporalCoverage");
const persistBridgeStatus_1 = require("./persistBridgeStatus");
const bridge_config_1 = require("./bridge.config");
async function evaluateBridge(region) {
    var _a, _b, _c, _d;
    const evaluatedAt = new Date().toISOString();
    const gates = {
        killSwitch: { pass: false },
        ingestionHealth: { pass: false },
        temporalCoverage: { pass: false },
        canonicalCompleteness: { pass: false },
        duplicateEcho: { pass: false },
    };
    const blockingReasons = [];
    // ============================================================
    // GATE 0: GLOBAL + REGION KILL SWITCH
    // ============================================================
    if (!bridge_config_1.BRIDGE_CONFIG.globalLearningEnabled) {
        gates.killSwitch = {
            pass: false,
            reason: "Global learning disabled",
        };
        blockingReasons.push("Global learning is disabled");
    }
    else if (bridge_config_1.BRIDGE_CONFIG.regionOverrides[region] === false) {
        gates.killSwitch = {
            pass: false,
            reason: "Region explicitly disabled",
        };
        blockingReasons.push(`Learning disabled for region: ${region}`);
    }
    else {
        gates.killSwitch = { pass: true };
    }
    // ============================================================
    // GATE: TEMPORAL COVERAGE
    // ============================================================
    const temporalCoverageResult = await (0, temporalCoverage_1.runTemporalCoverageGate)(region);
    gates.temporalCoverage = temporalCoverageResult;
    if (!temporalCoverageResult.pass) {
        blockingReasons.push((_a = temporalCoverageResult.reason) !== null && _a !== void 0 ? _a : "Temporal coverage failed");
    }
    // ============================================================
    // GATE: CANONICAL COMPLETENESS
    // ============================================================
    const completenessResult = await (0, canonicalCompleteness_1.runCanonicalCompletenessGate)(region);
    gates.canonicalCompleteness = completenessResult;
    if (!completenessResult.pass) {
        blockingReasons.push((_b = completenessResult.reason) !== null && _b !== void 0 ? _b : "Canonical completeness failed");
    }
    // ============================================================
    // GATE: INGESTION HEALTH
    // ============================================================
    const ingestionHealthResult = await (0, ingestionHealth_1.runIngestionHealthGate)(region);
    gates.ingestionHealth = ingestionHealthResult;
    if (!ingestionHealthResult.pass) {
        blockingReasons.push((_c = ingestionHealthResult.reason) !== null && _c !== void 0 ? _c : "Ingestion health failed");
    }
    // ============================================================
    // GATE: DUPLICATE / ECHO
    // ============================================================
    const duplicateEchoResult = await (0, duplicateEcho_1.runDuplicateEchoGate)(region);
    gates.duplicateEcho = duplicateEchoResult;
    if (!duplicateEchoResult.pass) {
        blockingReasons.push((_d = duplicateEchoResult.reason) !== null && _d !== void 0 ? _d : "Duplicate / echo gate failed");
    }
    // ============================================================
    // STUB: Other gates will be implemented incrementally
    // ============================================================
    const evaluation = {
        region,
        enabled: false, // 🔒 ABSOLUTE DEFAULT
        evaluatedAt,
        gates,
        blockingReasons,
    };
    await (0, persistBridgeStatus_1.persistBridgeStatus)(evaluation);
    return evaluation;
}
//# sourceMappingURL=evaluateBridge.js.map