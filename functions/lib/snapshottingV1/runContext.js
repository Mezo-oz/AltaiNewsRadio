"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildRunContextV1 = buildRunContextV1;
const crypto_1 = require("crypto");
function buildRunContextV1(params) {
    return {
        schemaVersion: 1,
        runContextId: (0, crypto_1.randomUUID)(),
        runType: params.runType,
        region: params.region,
        evaluationTime: new Date().toISOString(),
        systemVersion: params.systemVersion,
        learningMode: "OFF",
        mlMode: "OFF",
        gates: params.gates,
        host: process.env.HOSTNAME,
        processId: String(process.pid),
    };
}
//# sourceMappingURL=runContext.js.map