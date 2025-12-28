export type Region = "ukraine" | "russia" | "middle_east" | "china_taiwan" | "global";
export type GateName = "ingestionHealth" | "temporalCoverage" | "canonicalCompleteness" | "duplicateEcho" | "killSwitch";
export interface GateResult {
    pass: boolean;
    reason?: string;
    details?: Record<string, any>;
}
export interface BridgeEvaluation {
    region: Region;
    enabled: boolean;
    evaluatedAt: string;
    gates: Record<GateName, GateResult>;
    blockingReasons: string[];
}
export interface BridgeConfig {
    globalLearningEnabled: boolean;
    regionOverrides: Partial<Record<Region, boolean>>;
    thresholds: {
        minPacketsPerDay: number;
        minDistinctSourcesPerDay: number;
        maxSingleSourceShare: number;
        maxGapHours: number;
        completenessRatio: number;
        maxDuplicateRatio: number;
    };
    windows: {
        healthDays: number;
        coverageDays: number;
        dedupeDays: number;
    };
}
//# sourceMappingURL=bridge.types.d.ts.map