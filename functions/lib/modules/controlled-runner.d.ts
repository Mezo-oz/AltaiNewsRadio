/**
 * PHASE 4: CONTROLLED ASSESSMENT RUNNER
 *
 * Executes probe → full assessment pipeline with hard limits and ranking.
 *
 * HARD LIMITS (NON-NEGOTIABLE):
 * - MAX_MARKETS_PER_RUN = 5
 * - MAX_FULL_ASSESSMENTS = 2
 * - PROBE_EVIDENCE_CAP = 5
 *
 * EXECUTION ORDER:
 * 1. Select ≤5 markets (single region preferred)
 * 2. Run Probe Mode only for all
 * 3. Rank by: largeDeviation > marketDisagreement > (confidence + delta)
 * 4. Select top ≤2 with shouldRunFullAssessment === true
 * 5. Run full assessments ONLY for those
 * 6. Log probe/full comparison for Phase 5
 *
 * @version 1.0
 */
import { type ProbeOutput, type ProbeDecision } from './probe-mode';
import type { AssessmentContext, FormattedIntelligence } from './assessment-data';
interface MarketInput {
    marketId: string;
    question: string;
    deadline: string | null;
    region: string;
    polymarketProb: number;
}
interface ProbeResult {
    market: MarketInput;
    probe: ProbeOutput;
    decision: ProbeDecision;
    rankScore: number;
}
interface FullAssessmentResult {
    market: MarketInput;
    probe: ProbeOutput;
    decision: ProbeDecision;
    fullProbability: number;
    fullConfidence: 'low' | 'medium' | 'high';
    probeDifference: number;
    fullBluf: string;
}
interface ControlledRunResult {
    timestamp: number;
    marketsConsidered: number;
    probesRun: number;
    fullAssessmentsRun: number;
    skippedMarkets: number;
    probeResults: ProbeResult[];
    fullResults: FullAssessmentResult[];
    costEstimate: {
        probes: number;
        fullAssessments: number;
        total: number;
    };
}
export declare function runControlledAssessment(markets: MarketInput[], contextProvider: (marketId: string) => Promise<{
    context: AssessmentContext;
    intelligence: FormattedIntelligence;
}>, apiKey: string): Promise<ControlledRunResult>;
export declare function logProbeFullComparison(result: ControlledRunResult): void;
export {};
//# sourceMappingURL=controlled-runner.d.ts.map