// functions/src/bridge/bridge.types.ts

export type Region =
  | "ukraine"
  | "russia"
  | "middle_east"
  | "china_taiwan"
  | "global";

export type GateName =
  | "ingestionHealth"
  | "temporalCoverage"
  | "canonicalCompleteness"
  | "duplicateEcho"
  | "killSwitch";

export interface GateResult {
  pass: boolean;
  reason?: string;
  details?: Record<string, any>;
}

export interface BridgeEvaluation {
  region: Region;
  enabled: boolean;               // FINAL verdict
  evaluatedAt: string;            // ISO8601
  gates: Record<GateName, GateResult>;
  blockingReasons: string[];
}

export interface BridgeConfig {
  globalLearningEnabled: boolean;
  regionOverrides: Partial<Record<Region, boolean>>;

  thresholds: {
    minPacketsPerDay: number;
    minDistinctSourcesPerDay: number;
    maxSingleSourceShare: number;   // 0–1
    maxGapHours: number;
    completenessRatio: number;      // 0–1
    maxDuplicateRatio: number;      // 0–1
  };

  windows: {
    healthDays: number;
    coverageDays: number;
    dedupeDays: number;
  };
}
