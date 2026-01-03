/**
 * Narrative ↔ Probability Consistency Checker
 *
 * Post-assessment sanity check that detects inconsistencies between
 * narrative language and numerical probability.
 *
 * INVARIANT: Does NOT auto-fix - only flags and logs
 * INVARIANT: Fails closed on detected inconsistency
 * INVARIANT: All inconsistencies are logged with full context
 *
 * @version 1.0
 */
export type ConsistencyStatus = 'CONSISTENT' | 'INCONSISTENT' | 'UNCERTAIN';
export interface LanguageSignal {
    pattern: string;
    matchedText: string;
    impliedProbabilityRange: [number, number];
    confidence: number;
}
export interface ConsistencyCheckResult {
    status: ConsistencyStatus;
    probability: number;
    narrativeLanguage: LanguageSignal[];
    impliedProbabilityRange: [number, number] | null;
    inconsistencies: string[];
    severity: 'low' | 'medium' | 'high' | 'critical';
    shouldBlock: boolean;
    timestamp: number;
    auditLog: string[];
}
/**
 * Check consistency between narrative language and probability.
 *
 * INVARIANT: Does NOT auto-fix
 * INVARIANT: Fails closed on critical inconsistency
 */
export declare function checkNarrativeProbabilityConsistency(narrative: string, probability: number, options?: {
    blockOnInconsistency?: boolean;
    minSeverityToBlock?: 'low' | 'medium' | 'high' | 'critical';
}): ConsistencyCheckResult;
/**
 * Require consistency - throws if inconsistent and severe.
 *
 * INVARIANT: Does NOT auto-fix
 * INVARIANT: Throws to fail closed
 */
export declare function requireNarrativeProbabilityConsistency(narrative: string, probability: number): ConsistencyCheckResult;
/**
 * Get a human-readable summary of the consistency check.
 */
export declare function formatConsistencyCheckSummary(result: ConsistencyCheckResult): string;
//# sourceMappingURL=narrative-consistency.d.ts.map