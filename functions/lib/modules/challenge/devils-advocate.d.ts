/**
 * DEVIL'S ADVOCATE — V1.1 Post-Phase1 Challenge Layer
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * Triggers ONLY when model significantly disagrees with market.
 *
 * Constraints:
 *   - CANNOT output a probability
 *   - CANNOT invent sources
 *   - CANNOT override abstention
 *   - Runs AFTER Phase 1, BEFORE Phase 2
 * ═══════════════════════════════════════════════════════════════════════════════
 */
import { DerivedOsintSignal } from '../osint-synthesis';
export interface DevilsAdvocateInput {
    marketId: string;
    marketQuestion: string;
    timeHorizon: string;
    modelProbability: number;
    marketProbability: number;
    iswSummary: string | null;
    derivedSignals: DerivedOsintSignal[];
    currentConfidence: 'low' | 'medium' | 'high';
    marketLiquidity?: number;
}
export interface DevilsAdvocateOutput {
    triggered: boolean;
    deviation: number;
    deviationDirection: 'model_higher' | 'model_lower';
    counterArguments: CounterArgument[];
    historicalComparisons: HistoricalComparison[];
    assumptionsToChallenge: Assumption[];
    marketRationaleHypotheses: string[];
    confidenceAdjustmentSuggested: 'lower' | 'none';
    synthesizedChallenge: string;
}
export interface CounterArgument {
    argument: string;
    strength: 'weak' | 'moderate' | 'strong';
}
export interface HistoricalComparison {
    event: string;
    similarity: string;
    outcome: string;
    lesson: string;
}
export interface Assumption {
    assumption: string;
    vulnerability: string;
}
export interface DAConfig {
    deviationThresholdPp: number;
    minMarketLiquidity: number;
}
/**
 * Run Devil's Advocate challenge.
 *
 * Called AFTER Phase 1 generates initial probability.
 * Output is advisory — does NOT change probability.
 */
export declare function runDevilsAdvocate(input: DevilsAdvocateInput, config?: Partial<DAConfig>): DevilsAdvocateOutput;
/**
 * Format DA output for injection into Phase 2 prompt.
 */
export declare function formatDAForPrompt(da: DevilsAdvocateOutput): string;
//# sourceMappingURL=devils-advocate.d.ts.map