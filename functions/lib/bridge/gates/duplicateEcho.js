"use strict";
// functions/src/bridge/gates/duplicateEcho.ts
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runDuplicateEchoGate = runDuplicateEchoGate;
const database_1 = require("firebase-admin/database");
const bridge_config_1 = require("../bridge.config");
const crypto_1 = __importDefault(require("crypto"));
function hashText(text) {
    return crypto_1.default
        .createHash("sha256")
        .update(text.trim().toLowerCase())
        .digest("hex");
}
async function runDuplicateEchoGate(region) {
    const db = (0, database_1.getDatabase)();
    const ref = db.ref(`intelligence/${region}`);
    const snapshot = await ref.get();
    if (!snapshot.exists()) {
        return { pass: false, reason: "no_packets" };
    }
    const hashCounts = {};
    let totalPackets = 0;
    snapshot.forEach((dateSnap) => {
        dateSnap.forEach((packetSnap) => {
            var _a, _b;
            const packet = packetSnap.val();
            const text = (_a = packet === null || packet === void 0 ? void 0 : packet.content) === null || _a === void 0 ? void 0 : _a.text;
            if (typeof text !== "string" || text.trim().length === 0) {
                return;
            }
            totalPackets++;
            const hash = hashText(text);
            hashCounts[hash] = ((_b = hashCounts[hash]) !== null && _b !== void 0 ? _b : 0) + 1;
        });
    });
    if (totalPackets === 0) {
        return { pass: false, reason: "no_packets" };
    }
    const duplicatePackets = Object.values(hashCounts)
        .filter((count) => count > 1)
        .reduce((sum, count) => sum + (count - 1), 0);
    const duplicateRatio = duplicatePackets / totalPackets;
    if (duplicateRatio > bridge_config_1.BRIDGE_CONFIG.thresholds.maxDuplicateRatio) {
        return {
            pass: false,
            reason: "duplicate_ratio_exceeded",
            details: {
                duplicateRatio: Number(duplicateRatio.toFixed(3)),
                threshold: bridge_config_1.BRIDGE_CONFIG.thresholds.maxDuplicateRatio,
                duplicatePackets,
                totalPackets,
            },
        };
    }
    return {
        pass: true,
        details: {
            duplicateRatio: Number(duplicateRatio.toFixed(3)),
            duplicatePackets,
            totalPackets,
        },
    };
}
//# sourceMappingURL=duplicateEcho.js.map