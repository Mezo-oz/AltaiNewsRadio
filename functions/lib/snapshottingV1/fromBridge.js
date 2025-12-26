"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.gateSummaryFromBridge = gateSummaryFromBridge;
function gateSummaryFromBridge(evaluation) {
    return {
        passed: evaluation.blockingReasons.length === 0,
        killSwitch: {
            passed: evaluation.gates.killSwitch.pass,
            reason: evaluation.gates.killSwitch.reason,
        },
        temporalCoverage: {
            passed: evaluation.gates.temporalCoverage.pass,
            details: evaluation.gates.temporalCoverage.reason,
        },
        canonicalCompleteness: {
            passed: evaluation.gates.canonicalCompleteness.pass,
            details: evaluation.gates.canonicalCompleteness.reason,
        },
        ingestionHealth: {
            passed: evaluation.gates.ingestionHealth.pass,
            details: evaluation.gates.ingestionHealth.reason,
        },
        duplicateEcho: {
            passed: evaluation.gates.duplicateEcho.pass,
            details: evaluation.gates.duplicateEcho.reason,
        },
    };
}
//# sourceMappingURL=fromBridge.js.map