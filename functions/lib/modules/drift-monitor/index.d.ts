/**
 * Drift Monitor - Tracks divergence between AIE assessments and Polymarket
 *
 * Key metrics:
 * - Current divergence (AIE prob - Polymarket prob)
 * - Historical divergence trend
 * - Anomaly detection (when divergence exceeds threshold)
 * - "Alpha" detection (when AIE was right and market was wrong)
 */
interface DriftRecord {
    marketId: string;
    marketQuestion: string;
    timestamp: number;
    aieProb: number;
    polymarketProb: number;
    divergence: number;
    absDivergence: number;
    severity: "normal" | "warning" | "alert" | "critical";
    aieSource: "deep" | "shallow" | "manual";
    region?: string;
}
interface DriftSummary {
    totalMarkets: number;
    avgDivergence: number;
    maxDivergence: number;
    criticalCount: number;
    alertCount: number;
    warningCount: number;
    normalCount: number;
    topDivergent: DriftRecord[];
    timestamp: number;
}
/**
 * Calculate drift for all markets
 */
export declare function calculateDrift(): Promise<DriftRecord[]>;
/**
 * Generate drift summary
 */
export declare function summarizeDrift(records: DriftRecord[]): DriftSummary;
/**
 * Check for alpha opportunities (significant divergence that might indicate AIE edge)
 */
export declare function detectAlphaOpportunities(records: DriftRecord[]): DriftRecord[];
/**
 * Scheduled drift check - runs every 6 hours
 */
export declare const scheduledDriftCheck: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Manual drift check endpoint
 */
export declare const checkAIEPolymarketDrift: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get drift history
 */
export declare const getDriftHistory: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get current drift state (for dashboard)
 */
export declare const getCurrentDrift: import("firebase-functions/v2/https").HttpsFunction;
export {};
//# sourceMappingURL=index.d.ts.map