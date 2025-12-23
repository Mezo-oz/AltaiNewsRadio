"use strict";
// functions/src/bridge/gates/temporalCoverage.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.runTemporalCoverageGate = runTemporalCoverageGate;
const database_1 = require("firebase-admin/database");
const bridge_config_1 = require("../bridge.config");
async function runTemporalCoverageGate(region) {
    const db = (0, database_1.getDatabase)();
    const now = Date.now();
    const windowMs = bridge_config_1.BRIDGE_CONFIG.windows.coverageDays * 24 * 60 * 60 * 1000;
    const cutoff = now - windowMs;
    const ref = db.ref(`intelligence/${region}`);
    const snapshot = await ref.get();
    if (!snapshot.exists()) {
        return {
            pass: false,
            reason: "no_packets_in_window",
        };
    }
    const timestamps = [];
    snapshot.forEach((dateSnap) => {
        dateSnap.forEach((packetSnap) => {
            const packet = packetSnap.val();
            if (typeof (packet === null || packet === void 0 ? void 0 : packet.timestamp) === "string") {
                const ts = Date.parse(packet.timestamp);
                if (!Number.isNaN(ts) && ts >= cutoff) {
                    timestamps.push(ts);
                }
            }
        });
    });
    if (timestamps.length === 0) {
        return {
            pass: false,
            reason: "no_packets_in_window",
        };
    }
    timestamps.sort((a, b) => a - b);
    let maxGapMs = 0;
    for (let i = 1; i < timestamps.length; i++) {
        const gap = timestamps[i] - timestamps[i - 1];
        if (gap > maxGapMs) {
            maxGapMs = gap;
        }
    }
    const maxGapHours = maxGapMs / (1000 * 60 * 60);
    if (maxGapHours > bridge_config_1.BRIDGE_CONFIG.thresholds.maxGapHours) {
        return {
            pass: false,
            reason: "gap_detected",
            details: {
                maxGapHours: Number(maxGapHours.toFixed(2)),
            },
        };
    }
    return {
        pass: true,
    };
}
//# sourceMappingURL=temporalCoverage.js.map