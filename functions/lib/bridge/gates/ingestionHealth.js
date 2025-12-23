"use strict";
// functions/src/bridge/gates/ingestionHealth.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.runIngestionHealthGate = runIngestionHealthGate;
const database_1 = require("firebase-admin/database");
const bridge_config_1 = require("../bridge.config");
async function runIngestionHealthGate(region) {
    const db = (0, database_1.getDatabase)();
    const ref = db.ref(`intelligence/${region}`);
    const snapshot = await ref.get();
    if (!snapshot.exists()) {
        return { pass: false, reason: "no_packets" };
    }
    const dayStats = {};
    snapshot.forEach((dateSnap) => {
        const date = dateSnap.key;
        dayStats[date] = { total: 0, sources: {} };
        dateSnap.forEach((packetSnap) => {
            var _a, _b, _c;
            const packet = packetSnap.val();
            dayStats[date].total++;
            const sourceId = (_b = (_a = packet === null || packet === void 0 ? void 0 : packet.source) === null || _a === void 0 ? void 0 : _a.id) !== null && _b !== void 0 ? _b : "unknown";
            dayStats[date].sources[sourceId] =
                ((_c = dayStats[date].sources[sourceId]) !== null && _c !== void 0 ? _c : 0) + 1;
        });
    });
    const failingDays = [];
    for (const [date, stats] of Object.entries(dayStats)) {
        if (stats.total < bridge_config_1.BRIDGE_CONFIG.thresholds.minPacketsPerDay) {
            failingDays.push(`${date}:low_volume`);
            continue;
        }
        const distinctSources = Object.keys(stats.sources).length;
        if (distinctSources <
            bridge_config_1.BRIDGE_CONFIG.thresholds.minDistinctSourcesPerDay) {
            failingDays.push(`${date}:low_diversity`);
            continue;
        }
        const maxShare = Math.max(...Object.values(stats.sources)) / stats.total;
        if (maxShare > bridge_config_1.BRIDGE_CONFIG.thresholds.maxSingleSourceShare) {
            failingDays.push(`${date}:source_dominance`);
            continue;
        }
    }
    if (failingDays.length > 0) {
        return {
            pass: false,
            reason: "unhealthy_days_detected",
            details: {
                failingDays,
            },
        };
    }
    return { pass: true };
}
//# sourceMappingURL=ingestionHealth.js.map