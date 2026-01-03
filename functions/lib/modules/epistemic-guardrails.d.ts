/**
 * EPISTEMIC GUARDRAILS + TEMPORAL PROBABILITY DECAY
 *
 * Pipeline order:
 * 1. Deep Assessment V4 (raw model output)
 * 2. Epistemic Guardrails (caps, abstain, base rates)
 * 3. Temporal Probability Decay (time-consistent forecasting)
 * 4. Final Output
 *
 * @version 4.4
 */
type PricingSignal = 'FAIR' | 'UNDERPRICED' | 'OVERPRICED' | 'NO_SIGNAL';
export type EpistemicEventClass = 'GREAT_POWER_WAR' | 'NUCLEAR_USE' | 'NATO_ARTICLE_5' | 'REGIME_COLLAPSE_NUCLEAR_STATE' | 'MAJOR_TERRITORIAL_CAPTURE' | 'CEASEFIRE_AGREEMENT' | 'LEADERSHIP_CHANGE_AUTOCRAT' | 'DEFAULT_GEOPOLITICS';
export type EpistemicGateDecision = 'ASSESS' | 'DOWNGRADE' | 'ABSTAIN';
export interface EpistemicPriors {
    baseRatePrior: number;
    softCap: number;
    hardCap: number;
    minEvidence: {
        minSources: number;
        minPackets24h: number;
    };
    facts: string[];
    terminalIndicators: string[];
}
export interface EpistemicsBlock {
    eventClass: EpistemicEventClass;
    gate: {
        decision: string;
        reason: string;
        evidenceScore: number;
        minSources: number;
        sourcesObserved: number;
        packets24hObserved: number;
    };
    projection: {
        rawProb: number;
        afterBaseRateBlend: number;
        afterPolymarketBlend: number;
        softCap: number;
        hardCap: number;
        final: number;
        capApplied: boolean;
        blendApplied: boolean;
        terminalOverride: boolean;
        conservative: boolean;
        explanation: string;
    };
    facts: string[];
}
export interface TemporalBlock {
    timeRemainingHours: number | null;
    timeFraction: number;
    decayExponent: number;
    baseProb: number;
    finalProb: number;
    nearExpiryOverride: boolean;
    reason: string;
}
export interface InternalMechanismAssessment {
    probabilityClaim: number;
    bluf: string;
    reasoning?: string;
    reasoningVersion: string;
}
export declare const EPISTEMIC_PRIORS: Record<EpistemicEventClass, EpistemicPriors>;
export declare const HIGH_IMPACT_EVENT_CLASSES: EpistemicEventClass[];
export declare const DECAY_EXPONENT_BY_CLASS: Record<string, number>;
export declare const NEAR_EXPIRY_THRESHOLD_HOURS: Record<string, number>;
export declare function classifyEventClass(question: string): EpistemicEventClass;
export declare function computeEpistemicStats(packets: Array<{
    source?: string;
    timestamp?: number;
}>): {
    packetsLast24h: number;
    uniqueSources: number;
    totalPackets: number;
    hasRecentIntel: boolean;
};
export declare function evaluateEpistemicGate(eventClass: EpistemicEventClass, stats: {
    packetsLast24h: number;
    uniqueSources: number;
    hasRecentIntel: boolean;
}, minEvidence: {
    minSources: number;
    minPackets24h: number;
}): {
    decision: EpistemicGateDecision;
    reason: string;
    evidenceScore: number;
};
export declare function hasTerminalIndicatorPresent(question: string, indicators: string[]): boolean;
interface ProjectionBreakdown {
    rawProb: number;
    afterBaseRateBlend: number;
    afterPolymarketBlend: number;
    softCap: number;
    hardCap: number;
    final: number;
    capApplied: boolean;
    blendApplied: boolean;
    terminalOverride: boolean;
    conservative: boolean;
    explanation: string;
}
export declare function projectEpistemicProbability(rawProbYes: number, polymarketProb: number | null, eventClass: EpistemicEventClass, priors: EpistemicPriors, terminalPresent: boolean, gateDecision: EpistemicGateDecision): ProjectionBreakdown;
export declare function adjustEpistemicConfidence(original: 'high' | 'medium' | 'low', gateDecision: EpistemicGateDecision, capApplied: boolean, blendApplied: boolean): 'high' | 'medium' | 'low';
export interface TemporalDecayInput {
    baseProbYes: number;
    marketStartTime: number | null;
    marketResolutionTime: number | null;
    now: number;
    eventClass: EpistemicEventClass;
    recentIndicatorCount: number;
}
export interface TemporalDecayResult {
    decayedProbYes: number;
    temporal: TemporalBlock;
    nearExpiryOverride: boolean;
}
export declare function applyTemporalDecay(input: TemporalDecayInput): TemporalDecayResult;
export interface GuardrailsInput {
    assessment: any;
    marketQuestion: string;
    marketId: string;
    polymarketProb: number | null;
    intelPackets: Array<{
        source?: string;
        timestamp?: number;
    }>;
    marketStartTime?: number | null;
    marketResolutionTime?: number | null;
}
export interface GuardrailsOutput {
    probability: number;
    confidence: 'high' | 'medium' | 'low';
    bluf: string;
    dominantOutcome: 'YES' | 'NO';
    pricing: {
        signal: PricingSignal;
        explanation: string;
        isMaterialDivergence: boolean;
    };
    epistemics: EpistemicsBlock;
    temporal?: TemporalBlock;
    _originalProbability: number;
    _guardrailsApplied: boolean;
    _temporalDecayApplied?: boolean;
    _internalMechanismAssessment?: InternalMechanismAssessment;
}
export declare function applyEpistemicGuardrails(input: GuardrailsInput): GuardrailsOutput & {
    [key: string]: any;
};
export {};
//# sourceMappingURL=epistemic-guardrails.d.ts.map