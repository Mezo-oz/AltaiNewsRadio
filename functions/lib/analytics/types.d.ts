/**
 * Advanced Analytics Types (Scaffold Only)
 */
export interface AnalyticsQuery {
    metric: "brier" | "calibration" | "coverage";
    region?: string;
}
export interface AnalyticsResult {
    available: false;
    reason: string;
}
//# sourceMappingURL=types.d.ts.map