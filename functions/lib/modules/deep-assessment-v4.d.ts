/**
 * DEEP ASSESSMENT V4 — Two-Phase Intelligence Architecture
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * ARCHITECTURE OVERVIEW
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * PHASE 1: Analytical Core (NOT user-facing)
 * - Cold, mechanical, strict
 * - Anchors to structural priors
 * - Applies confidence band clamping
 * - Outputs structured JSON
 * - Probability is LOCKED after this phase
 *
 * PHASE 2: Senior Intelligence Brief (User-facing)
 * - Calm, professional, confident prose
 * - CANNOT modify probability
 * - Explains the judgment
 * - Uses world models for context
 *
 * POST-PROCESSING PIPELINE:
 * 1. Deep Assessment V4 (raw model output)
 * 2. Epistemic Guardrails (caps, abstain, base rates)
 * 3. Temporal Probability Decay (time-consistent forecasting)
 * 4. Final Output
 *
 * @version 4.4
 * @author Altai Intelligence Engine
 */
import { FormattedIntelligence, AssessmentContext } from './assessment-data';
import { PricingSignal } from './pricing';
import type { EvidenceTier, PrecursorBlock } from './precursor';
import { EpistemicsBlock, TemporalBlock } from './epistemic-guardrails';
import { STATE_ARCHETYPES, NON_STATE_ARCHETYPES, ACTOR_ARCHETYPE_MAP } from './archetype-priors';
type MarketType = 'POLITICAL_LEADERSHIP' | 'DIPLOMATIC' | 'MILITARY_ACTION' | 'ALLIANCE_MEMBERSHIP' | 'CEASEFIRE' | 'TERRITORIAL' | 'GENERAL';
type AssessmentType = 'STRUCTURAL_PRIOR_DOMINANT' | 'EVIDENCE_DRIVEN' | 'MIXED';
interface Phase1Result {
    marketQuestion: string;
    assessmentType: AssessmentType;
    actorArchetype: string | null;
    archetypeSource: 'STATE' | 'NON_STATE' | 'INFERRED' | null;
    priorUsed: number | null;
    confidenceBand: [number, number] | null;
    breakConditionsChecked: string[];
    breakConditionsMet: string[];
    osintAdjustments: {
        signal: string;
        direction: 'up' | 'down';
        magnitude: 'weak' | 'moderate' | 'strong';
    }[];
    rawProbability: number;
    clampedProbability: number;
    clampApplied: boolean;
    keyDrivers: string[];
    uncertainties: string[];
    confidenceLevel: 'high' | 'medium' | 'low';
}
interface AssessmentProof {
    hash: string;
    method: 'sha256' | 'sha256-opentimestamps';
    status: 'pending' | 'verified' | 'failed';
    createdAt: number;
    otsProofRef?: string;
}
interface V4Assessment {
    probability: number;
    dominantOutcome: 'YES' | 'NO';
    confidence: 'high' | 'medium' | 'low';
    pricing: {
        signal: PricingSignal;
        explanation: string;
        isMaterialDivergence: boolean;
    };
    bluf: string;
    reasoning: string;
    keyDrivers: string[];
    keyRisks: string[];
    signposts: string[];
    timestamp: number;
    _polymarketProb: number;
    _delta: number;
    _model: string;
    _version: string;
    assessmentProof: AssessmentProof;
    _v4Audit: {
        phase1: Phase1Result;
        phase2Timestamp: number;
        archetypePriors: {
            archetype: string | null;
            source: 'STATE' | 'NON_STATE' | 'INFERRED' | null;
            prior: number | null;
            confidenceBand: [number, number] | null;
        };
        clampingApplied: boolean;
        rawVsClampedDelta: number;
        breakConditions: {
            checked: string[];
            met: string[];
        };
        worldModelUsed: string | null;
        articlesUsed: {
            id: string;
            url: string;
            source: string;
            wordCount: number;
        }[];
        totalWords: number;
        sources: string[];
    };
    epistemics?: EpistemicsBlock;
    temporal?: TemporalBlock;
    _originalProbability?: number;
    _guardrailsApplied?: boolean;
    _temporalDecayApplied?: boolean;
    _internalMechanismAssessment?: {
        probabilityClaim: number;
        bluf: string;
        reasoning?: string;
        reasoningVersion: string;
    };
    evidenceTier?: EvidenceTier;
    precursor?: PrecursorBlock;
    fallbackUsed?: boolean;
    fallbackReason?: string;
}
declare function inferMarketType(question?: string): MarketType;
declare function extractPrimaryActor(question: string, region?: string): string | null;
declare function inferActorFromRegion(region?: string): string | null;
declare function clampProbability(rawProbability: number, confidenceBand: [number, number] | null, breakConditionsMet: string[]): {
    clamped: number;
    wasApplied: boolean;
};
declare function inferDominantOutcome(_bluf: string, probability: number, marketQuestion: string): 'YES' | 'NO';
declare function runV4Assessment(marketId: string, marketQuestion: string, marketDeadline: string | null, region: string, polymarketProb: number, context: AssessmentContext, intelligence: FormattedIntelligence): Promise<V4Assessment>;
export declare const deepAssessV4: import("firebase-functions/v2/https").HttpsFunction;
export declare const batchDeepAssessV4: import("firebase-functions/v2/https").HttpsFunction;
export { runV4Assessment, inferMarketType, extractPrimaryActor, inferActorFromRegion, inferDominantOutcome, clampProbability, STATE_ARCHETYPES, NON_STATE_ARCHETYPES, ACTOR_ARCHETYPE_MAP };
//# sourceMappingURL=deep-assessment-v4.d.ts.map