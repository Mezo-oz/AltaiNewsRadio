"use strict";
// functions/src/bridge/bridge.config.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.BRIDGE_CONFIG = void 0;
exports.BRIDGE_CONFIG = {
    globalLearningEnabled: false, // 🔒 ABSOLUTE DEFAULT
    regionOverrides: {
    // ukraine: false,
    // russia: false,
    },
    thresholds: {
        minPacketsPerDay: 10,
        minDistinctSourcesPerDay: 3,
        maxSingleSourceShare: 0.7,
        maxGapHours: 36,
        completenessRatio: 0.95,
        maxDuplicateRatio: 0.25,
    },
    windows: {
        healthDays: 3,
        coverageDays: 14,
        dedupeDays: 3,
    },
};
//# sourceMappingURL=bridge.config.js.map