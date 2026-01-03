/**
 * Cross-Market Consistency Check
 *
 * Detects contradictions between markets and flags them for review.
 *
 * INVARIANT: AUDIT ONLY - does NOT block publishing
 * INVARIANT: Does NOT modify probabilities
 * INVARIANT: Does NOT "resolve" contradictions
 * INVARIANT: Just flag + log + show
 *
 * @version 1.0
 */
import { MarketClass } from './market-ontology';
export type ConsistencySeverity = 'low' | 'medium' | 'high' | 'critical';
export interface ConsistencyFlag {
    severity: ConsistencySeverity;
    ruleId: string;
    description: string;
    marketIds: string[];
    marketClasses: MarketClass[];
    probabilities: number[];
    regions?: string[];
    evidence?: string[];
    createdAt: number;
}
export interface MarketForConsistencyCheck {
    id: string;
    question: string;
    marketClass: MarketClass;
    probability: number;
    region?: string;
}
export interface ConsistencyCheckResult {
    flags: ConsistencyFlag[];
    marketsChecked: number;
    rulesEvaluated: number;
    timestamp: number;
}
interface ConsistencyRule {
    id: string;
    description: string;
    check: (markets: MarketForConsistencyCheck[]) => ConsistencyFlag | null;
}
declare const REGION_CLUSTERS: Record<string, string[]>;
declare const CONSISTENCY_RULES: ConsistencyRule[];
/**
 * Check for cross-market consistency issues.
 *
 * INVARIANT: AUDIT ONLY - does not block or modify
 * DEFENSIVE: Gracefully handles missing/malformed markets
 */
export declare function checkCrossMarketConsistency(markets: MarketForConsistencyCheck[]): ConsistencyCheckResult;
/**
 * Get a summary of flags by severity.
 */
export declare function summarizeFlags(flags: ConsistencyFlag[]): {
    total: number;
    bySeverity: Record<ConsistencySeverity, number>;
    topFlags: ConsistencyFlag[];
};
/**
 * Format flags for Discord notification.
 */
export declare function formatFlagsForDiscord(result: ConsistencyCheckResult): string;
/**
 * Format flags for audit storage.
 */
export declare function formatFlagsForAudit(result: ConsistencyCheckResult): {
    runId: string;
    timestamp: number;
    summary: ReturnType<typeof summarizeFlags>;
    flags: ConsistencyFlag[];
};
export { CONSISTENCY_RULES, REGION_CLUSTERS };
//# sourceMappingURL=cross-market-consistency.d.ts.map