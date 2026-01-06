/**
 * Precursor Evidence Gate
 *
 * Evaluates evidence tier after pre-assessment abstention check
 * but BEFORE belief-layer LLM invocation.
 *
 * Flow:
 * 1. Temporal Validity Gate
 * 2. Pre-Assessment Abstention Gate (existing)
 * 3. Precursor Evidence Gate (this module) ← NEW
 * 4. Belief-layer LLM (if tier != NONE)
 *
 * INVARIANTS:
 * - If tier=NONE → ABSTAIN with NO_RELEVANT_SIGNALS
 * - If tier=PRECURSOR_ONLY → bounded assessment
 * - If tier=CONFIRMATORY → normal assessment
 *
 * @version 1.0
 */
import { EvidenceTier, PrecursorSignal, PrecursorSummary, EvidenceMassResult } from './types';
import { ExtractionResult } from './extract-precursor-signals';
export interface PrecursorGateInput {
    marketId: string;
    region: string;
    marketQuestion: string;
    marketClass?: string;
    marketType?: string;
    /** Market resolution time (ms since epoch) for horizon calculation */
    marketResolutionTime?: number | null;
    /** Context stats from pre-assessment gate */
    contextStats: {
        articles: number;
        words: number;
        sourcesObserved: number;
        knownSources: number;
    };
    /** Recent packets/articles for analysis */
    packets: {
        id?: string;
        source: string;
        text: string;
        url?: string;
        timestamp?: number;
        sourceType?: string;
        reliability?: number;
    }[];
    /** Whether pre-assessment gate already passed */
    preAssessmentPassed: boolean;
}
export interface PrecursorGateResult {
    /** Can proceed to assessment? */
    canProceed: boolean;
    /** Determined evidence tier */
    tier: EvidenceTier;
    /** Reason for tier determination */
    reason: string;
    /** Abstention code if tier=NONE */
    abstentionCode?: string;
    /** Extracted signals */
    signals: PrecursorSignal[];
    /** Summary of signals */
    summary?: PrecursorSummary;
    /** Extraction result for audit */
    extraction?: ExtractionResult;
    /** Evidence mass calculation result (for audit/debug) */
    evidenceMass?: EvidenceMassResult;
}
/**
 * Compute summary from signals.
 */
declare function computeSummary(signals: PrecursorSignal[]): PrecursorSummary;
/**
 * Evaluate evidence tier for a market.
 *
 * MUST run after pre-assessment abstention check.
 * If pre-assessment already failed, this should not run.
 *
 * @param input - Gate input with packets and context
 * @returns PrecursorGateResult with tier and signals
 */
export declare function evaluatePrecursorGate(input: PrecursorGateInput): PrecursorGateResult;
/**
 * Log precursor gate result for audit trail.
 */
export declare function logPrecursorGateResult(marketId: string, region: string, result: PrecursorGateResult): void;
/**
 * Check if assessment should use precursor bounds.
 */
export declare function shouldUsePrecursorBounds(tier: EvidenceTier): boolean;
/**
 * Get abstention response for NONE tier.
 */
export declare function createPrecursorAbstentionResponse(marketId: string, region: string, result: PrecursorGateResult): {
    success: false;
    status: 'ABSTAINED';
    marketId: string;
    region: string;
    abstentionCode: string;
    reason: string;
    evidenceTier: 'NONE';
    _note: string;
};
export { computeSummary };
//# sourceMappingURL=precursor-gate.d.ts.map