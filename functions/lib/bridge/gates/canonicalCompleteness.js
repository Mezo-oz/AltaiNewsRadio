"use strict";
// functions/src/bridge/gates/canonicalCompleteness.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.runCanonicalCompletenessGate = runCanonicalCompletenessGate;
const database_1 = require("firebase-admin/database");
const bridge_config_1 = require("../bridge.config");
async function runCanonicalCompletenessGate(region) {
    const db = (0, database_1.getDatabase)();
    const ref = db.ref(`intelligence/${region}`);
    const snapshot = await ref.get();
    if (!snapshot.exists()) {
        return {
            pass: false,
            reason: "no_packets",
        };
    }
    let totalPackets = 0;
    let validPackets = 0;
    snapshot.forEach((dateSnap) => {
        dateSnap.forEach((packetSnap) => {
            var _a, _b;
            totalPackets++;
            const packet = packetSnap.val();
            if (typeof (packet === null || packet === void 0 ? void 0 : packet.timestamp) !== "string" ||
                !(packet === null || packet === void 0 ? void 0 : packet.region) ||
                !((_a = packet === null || packet === void 0 ? void 0 : packet.source) === null || _a === void 0 ? void 0 : _a.id) ||
                typeof ((_b = packet === null || packet === void 0 ? void 0 : packet.content) === null || _b === void 0 ? void 0 : _b.text) !== "string" ||
                packet.content.text.trim().length === 0) {
                return;
            }
            validPackets++;
        });
    });
    if (totalPackets === 0) {
        return {
            pass: false,
            reason: "no_packets",
        };
    }
    const completenessRatio = validPackets / totalPackets;
    if (completenessRatio < bridge_config_1.BRIDGE_CONFIG.thresholds.completenessRatio) {
        return {
            pass: false,
            reason: "below_threshold",
            details: {
                completenessRatio: Number(completenessRatio.toFixed(3)),
                required: bridge_config_1.BRIDGE_CONFIG.thresholds.completenessRatio,
                validPackets,
                totalPackets,
            },
        };
    }
    return {
        pass: true,
        details: {
            completenessRatio: Number(completenessRatio.toFixed(3)),
            validPackets,
            totalPackets,
        },
    };
}
//# sourceMappingURL=canonicalCompleteness.js.map