/**
 * DEEP ASSESSMENT V4 MODULE
 *
 * Two-Phase Intelligence Architecture.
 * Phase 1: Analytical Core (probability computation)
 * Phase 2: Senior Intelligence Brief (narrative)
 *
 * @version 4.4
 */
export type { MarketType, AssessmentType, Phase1Result, Phase2Result, AssessmentProof, EpistemicsBlock, TemporalBlock, V4Assessment, V4AuditBlock, AbstentionResult, EvidenceQualityMetrics } from './types';
export { runV4Assessment } from './assessment-runner';
export { deepAssessV4, batchDeepAssessV4 } from './endpoints';
export { checkPreAssessmentAbstention, isKineticMarket, isKnownSource, countKineticIndicators, type PreAssessmentAbstentionResult, type ContextStats } from './abstention-gate';
export { generateFallbackForecast, type FallbackForecastResult, type FallbackAbstentionResult, type FallbackResult } from './fallback-generator';
export { inferMarketType, extractPrimaryActor, inferActorFromRegion, scrubNonFiniteNumbers } from './market-utils';
export { clampProbability, inferDominantOutcome, isGreatPowerConflictMarket, dampenGreatPowerConfidence, type GreatPowerConflictInfo, type DampeningResult } from './probability-processing';
export { PHASE1_SYSTEM_PROMPT, PHASE2_SYSTEM_PROMPT, buildPhase1Prompt, buildPhase2Prompt, type ArchetypeInfo } from './prompts';
export { callGemini, parsePhase1Response, parsePhase2Response, MODEL_CONFIG, type GeminiModelTier } from './gemini-client';
export { ACTOR_ARCHETYPE_MAP, STATE_ARCHETYPES, NON_STATE_ARCHETYPES, getActorArchetype, getApplicablePrior } from './archetypes';
//# sourceMappingURL=index.d.ts.map