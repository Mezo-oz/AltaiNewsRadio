/**
 * PRE-ASSESSMENT ABSTENTION GATE
 *
 * CRITICAL: This runs BEFORE any LLM invocation, archetype logic, or probability.
 * If this returns decision: "ABSTAIN", the assessment MUST NOT proceed.
 *
 * @version 4.4
 */
import type { AssessmentContext } from '../assessment-data';
export declare function isKineticMarket(question: string): boolean;
export declare function isKnownSource(source: string): boolean;
export declare function countKineticIndicators(text: string): number;
export interface ContextStats {
    articles: number;
    words: number;
    sourcesObserved: number;
    knownSources: number;
    credibleSources: number;
    packets24h: number;
    packets7d: number;
    kineticIndicators: number;
    isKineticMarket: boolean;
}
export interface PreAssessmentAbstentionResult {
    decision: 'ASSESS' | 'ABSTAIN';
    abstentionCode?: string;
    reason?: string;
    negativeIndicators?: string[];
    contextStats?: ContextStats;
}
export declare function checkPreAssessmentAbstention(marketId: string, region: string, marketQuestion: string, context: AssessmentContext, hoursUntilResolution: number | null): PreAssessmentAbstentionResult;
//# sourceMappingURL=abstention-gate.d.ts.map