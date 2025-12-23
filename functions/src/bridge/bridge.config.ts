// functions/src/bridge/bridge.config.ts

import { BridgeConfig } from "./bridge.types";

export const BRIDGE_CONFIG: BridgeConfig = {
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
