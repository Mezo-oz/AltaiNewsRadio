/**
 * V4 ASSESSMENT RUNNER - Two-phase intelligence pipeline.
 * Phase 1: Analytical Core (probability). Phase 2: Senior Brief (narrative).
 * @version 4.4
 */

import { logger } from 'firebase-functions';
import * as crypto from 'crypto';

import type { 
  V4Assessment, 
  Phase1Result, 
  Phase2Result, 
  AssessmentProof 
} from './types';
import type { AssessmentContext, FormattedIntelligence } from '../assessment-data';

import { inferMarketType, extractPrimaryActor, inferActorFromRegion } from './market-utils';
import { 
  clampProbability, 
  inferDominantOutcome, 
  isGreatPowerConflictMarket, 
  dampenGreatPowerConfidence 
} from './probability-processing';
import { 
  PHASE1_SYSTEM_PROMPT, 
  PHASE2_SYSTEM_PROMPT, 
  buildPhase1Prompt, 
  buildPhase2Prompt 
} from './prompts';
import { callGemini, MODEL_CONFIG } from './gemini-client';
import { getActorArchetype, getApplicablePrior } from './archetypes';
import { 
  loadWorldModelForPhase2, 
  formatWorldModelForPhase2Prompt 
} from '../world-model-loader';
import { timestampAssessmentCommitment } from '../timestamps';
import { classifyPricing } from '../pricing';
import { requireBeliefLayerModel } from '../belief-layer-model-enforcement';

// World model helper

function getWorldModelContext(
  archetype: string | null,
  marketType: ReturnType<typeof inferMarketType>
): string {
  const model = loadWorldModelForPhase2(archetype, marketType);
  return formatWorldModelForPhase2Prompt(model);
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN ASSESSMENT FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

export async function runV4Assessment(
  marketId: string,
  marketQuestion: string,
  marketDeadline: string | null,
  region: string,
  polymarketProb: number,
  context: AssessmentContext,
  intelligence: FormattedIntelligence,
  apiKey: string
): Promise<V4Assessment> {
  const assessmentTimestamp = Date.now();
  
  // Detect market type and actor
  const marketType = inferMarketType(marketQuestion);
  const actorFromQuestion = extractPrimaryActor(marketQuestion, region);
  const primaryActor = actorFromQuestion ?? inferActorFromRegion(region);
  
  // Get archetype info
  const archetypeInfo = getActorArchetype(primaryActor);
  const prior = getApplicablePrior(archetypeInfo.data, marketType);
  const confidenceBand = archetypeInfo.data?.confidenceBand?.baseline || null;
  
  // Check for great power conflict
  const conflictInfo = isGreatPowerConflictMarket(marketQuestion);
  
  logger.info(`[V4] Actor: ${primaryActor || 'unknown'}, Prior: ${prior ? (prior * 100).toFixed(0) + '%' : 'none'}`);
  
  // Run Phase 1
  const phase1 = await runPhase1(
    marketId, marketQuestion, marketDeadline, region, polymarketProb,
    archetypeInfo, prior, confidenceBand, conflictInfo,
    intelligence.promptText, apiKey
  );
  
  // Run Phase 2
  const phase2 = await runPhase2(
    marketQuestion, phase1, intelligence, archetypeInfo.archetype, marketType, apiKey
  );
  
  // Create proof
  const assessmentProof = await createAssessmentProof(
    marketId, region, marketDeadline, phase1, assessmentTimestamp
  );
  
  // Build final assessment
  return buildFinalAssessment(
    marketId, phase1, phase2, polymarketProb, assessmentTimestamp, 
    assessmentProof, context, intelligence
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 1: ANALYTICAL CORE
// ═══════════════════════════════════════════════════════════════════════════════

async function runPhase1(
  marketId: string,
  marketQuestion: string,
  marketDeadline: string | null,
  region: string,
  polymarketProb: number,
  archetypeInfo: ReturnType<typeof getActorArchetype>,
  prior: number | null,
  confidenceBand: [number, number] | null,
  conflictInfo: ReturnType<typeof isGreatPowerConflictMarket>,
  intelligenceText: string,
  apiKey: string
): Promise<Phase1Result> {
  
  const prompt = buildPhase1Prompt(
    marketQuestion, marketDeadline, region, polymarketProb,
    archetypeInfo, prior, confidenceBand, conflictInfo, intelligenceText
  );
  
  requireBeliefLayerModel(MODEL_CONFIG.BELIEF_LAYER, 'deep_assessment_v4_phase1');
  
  const response = await callGemini(PHASE1_SYSTEM_PROMPT, prompt, apiKey, 'BELIEF_LAYER');
  
  // Parse response
  const parsed = parsePhase1Response(response, prior);
  
  // Apply dampening and clamping
  let rawProbability = parsed.rawProbability;
  const dampeningResult = dampenGreatPowerConfidence(rawProbability, conflictInfo);
  if (dampeningResult.wasApplied) {
    rawProbability = dampeningResult.dampened;
  }
  
  const { clamped, wasApplied } = clampProbability(
    rawProbability, confidenceBand, parsed.breakConditionsMet || []
  );
  
  return {
    marketQuestion,
    assessmentType: parsed.assessmentType || 'EVIDENCE_DRIVEN',
    actorArchetype: archetypeInfo.archetype,
    archetypeSource: mapArchetypeSource(archetypeInfo),
    priorUsed: prior,
    confidenceBand,
    breakConditionsChecked: parsed.breakConditionsChecked || [],
    breakConditionsMet: parsed.breakConditionsMet || [],
    osintAdjustments: parsed.osintAdjustments || [],
    rawProbability,
    clampedProbability: clamped,
    clampApplied: wasApplied,
    keyDrivers: parsed.keyDrivers || [],
    uncertainties: parsed.uncertainties || [],
    confidenceLevel: parsed.confidenceLevel || 'medium'
  };
}

function parsePhase1Response(response: string, defaultPrior: number | null): any {
  try {
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('No JSON found');
    return JSON.parse(jsonMatch[0]);
  } catch (e) {
    logger.warn(`[V4] Phase 1 parse error: ${e}`);
    return {
      assessmentType: 'EVIDENCE_DRIVEN',
      rawProbability: defaultPrior ? defaultPrior * 100 : 50,
      keyDrivers: ['Unable to parse model response'],
      uncertainties: ['Model response parsing failed'],
      breakConditionsChecked: [],
      breakConditionsMet: [],
      osintAdjustments: [],
      confidenceLevel: 'low'
    };
  }
}

function mapArchetypeSource(info: ReturnType<typeof getActorArchetype>): Phase1Result['archetypeSource'] {
  if (!info.found) return null;
  if (info.source === 'state') return 'STATE';
  if (info.source === 'non_state') return 'NON_STATE';
  return 'INFERRED';
}

// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 2: SENIOR INTELLIGENCE BRIEF
// ═══════════════════════════════════════════════════════════════════════════════

async function runPhase2(
  marketQuestion: string,
  phase1: Phase1Result,
  intelligence: FormattedIntelligence,
  archetype: string | null,
  marketType: ReturnType<typeof inferMarketType>,
  apiKey: string
): Promise<Phase2Result> {
  
  const worldModelContext = getWorldModelContext(archetype, marketType);
  const prompt = buildPhase2Prompt(marketQuestion, phase1, intelligence, worldModelContext);
  
  const response = await callGemini(PHASE2_SYSTEM_PROMPT, prompt, apiKey, 'SYNTHESIS_LAYER');
  
  const blufMatch = response.match(/(?:BLUF|Bottom Line)[:\s]*([^\n]+(?:\n[^\n]+)?)/i);
  const bluf = blufMatch?.[1]?.trim() || 
    `Assessment: ${phase1.clampedProbability}% probability. ${phase1.keyDrivers[0] || ''}`;
  
  return {
    bluf,
    baselineContext: '',
    currentIndicators: '',
    whatWouldChange: '',
    keyUncertainties: '',
    fullBrief: response
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROOF CREATION
// ═══════════════════════════════════════════════════════════════════════════════

async function createAssessmentProof(
  marketId: string,
  region: string,
  marketDeadline: string | null,
  phase1: Phase1Result,
  timestamp: number
): Promise<AssessmentProof> {
  const proofPayload = JSON.stringify({
    marketId,
    probability: phase1.clampedProbability,
    dominantOutcome: phase1.clampedProbability >= 50 ? 'YES' : 'NO',
    bluf: phase1.keyDrivers[0] || '',
    timestamp
  });
  const hash = crypto.createHash('sha256').update(proofPayload).digest('hex');
  
  try {
    const timestampProof = await timestampAssessmentCommitment(
      marketId, region, marketDeadline,
      {
        clampedProbability: phase1.clampedProbability,
        assessmentType: phase1.assessmentType,
        actorArchetype: phase1.actorArchetype,
        confidenceBand: phase1.confidenceBand,
        breakConditionsMet: phase1.breakConditionsMet,
      },
      hash
    );
    
    return {
      hash: timestampProof.commitmentHash,
      method: 'sha256-opentimestamps',
      status: timestampProof.opentimestamps.status === 'pending' ? 'pending' : 
              timestampProof.opentimestamps.status === 'stamped' ? 'verified' : 'failed',
      createdAt: timestamp,
      otsProofRef: timestampProof.opentimestamps.proofBase64 ? 
        `assessmentProofs/${region}/${marketId}` : undefined,
    };
  } catch (e) {
    logger.warn(`[V4] Timestamp proof failed: ${e}`);
    return { hash, method: 'sha256', status: 'failed', createdAt: timestamp };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// FINAL ASSEMBLY
// ═══════════════════════════════════════════════════════════════════════════════

function buildFinalAssessment(
  marketId: string,
  phase1: Phase1Result,
  phase2: Phase2Result,
  polymarketProb: number,
  timestamp: number,
  proof: AssessmentProof,
  context: AssessmentContext,
  intelligence: FormattedIntelligence
): V4Assessment {
  const dominantOutcome = inferDominantOutcome(phase2.bluf, phase1.clampedProbability, phase1.marketQuestion);
  const pricingResult = classifyPricing(phase1.clampedProbability, polymarketProb / 100);
  
  logger.info(`[V4] Complete: ${phase1.clampedProbability}% (delta: ${pricingResult.deltaPP})`);
  
  return {
    probability: phase1.clampedProbability,
    dominantOutcome,
    confidence: phase1.confidenceLevel,
    bluf: phase2.bluf,
    reasoning: phase2.fullBrief,
    keyDrivers: phase1.keyDrivers,
    keyRisks: phase1.uncertainties,
    signposts: phase1.breakConditionsChecked.slice(0, 3),
    timestamp,
    pricing: {
      signal: pricingResult.signal,
      explanation: pricingResult.explanation,
      isMaterialDivergence: pricingResult.isMaterialDivergence
    },
    _polymarketProb: polymarketProb,
    _delta: pricingResult.deltaPP,
    _model: MODEL_CONFIG.BELIEF_LAYER,
    _version: 'v4.4-with-tpd',
    assessmentProof: proof,
    _v4Audit: {
      phase1,
      phase2Timestamp: timestamp,
      archetypePriors: {
        archetype: phase1.actorArchetype,
        source: phase1.archetypeSource,
        prior: phase1.priorUsed,
        confidenceBand: phase1.confidenceBand,
      },
      clampingApplied: phase1.clampApplied,
      rawVsClampedDelta: phase1.rawProbability - phase1.clampedProbability,
      breakConditions: {
        checked: phase1.breakConditionsChecked,
        met: phase1.breakConditionsMet,
      },
      worldModelUsed: phase1.actorArchetype || null,
      articlesUsed: intelligence.articlesIncluded,
      totalWords: context.totalWords,
      sources: context.sourcesCovered,
    }
  };
}
