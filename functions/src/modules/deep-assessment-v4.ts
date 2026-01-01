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

import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import * as crypto from 'crypto';
import { getDb, setCorsHeaders, sleep } from '../utils';
import {
  buildAssessmentContext,
  formatContextForBLUF,
  FormattedIntelligence,
  AssessmentContext
} from './assessment-data';
import { anchorAssessmentInternal } from './anchorAssessment';
import { requireApiKey } from "../api/auth/requireApiKey";
import { 
  loadWorldModelForPhase2, 
  formatWorldModelForPhase2Prompt,
  WorldModelForPhase2 
} from './world-model-loader';
import { 
  timestampAssessmentCommitment,
  TimestampProof 
} from './timestamps';
import { 
  classifyPricing, 
  PricingSignal, 
  PricingResult,
  PRICING_EPSILON 
} from './pricing';

// ═══════════════════════════════════════════════════════════════════════════════
// MODULE IMPORTS
// ═══════════════════════════════════════════════════════════════════════════════

import {
  applyEpistemicGuardrails,
  classifyEventClass,
  EpistemicEventClass,
  EpistemicsBlock,
  TemporalBlock,
  GuardrailsInput
} from './epistemic-guardrails';

import {
  STATE_ARCHETYPES,
  NON_STATE_ARCHETYPES,
  ACTOR_ARCHETYPE_MAP,
  StateArchetype,
  NonStateArchetype,
  ConfidenceBand,
  getActorArchetype,
  getApplicablePrior
} from './archetype-priors';

const geminiApiKey = defineSecret('GEMINI_API_KEY');
const API_KEYS_FIRESTORE_DB_ID = defineSecret("API_KEYS_FIRESTORE_DB_ID");

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

type MarketType = 
  | 'POLITICAL_LEADERSHIP' 
  | 'DIPLOMATIC' 
  | 'MILITARY_ACTION' 
  | 'ALLIANCE_MEMBERSHIP'
  | 'CEASEFIRE'
  | 'TERRITORIAL'
  | 'GENERAL';

type AssessmentType = 
  | 'STRUCTURAL_PRIOR_DOMINANT' 
  | 'EVIDENCE_DRIVEN' 
  | 'MIXED';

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

interface Phase2Result {
  bluf: string;
  baselineContext: string;
  currentIndicators: string;
  whatWouldChange: string;
  keyUncertainties: string;
  fullBrief: string;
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
    articlesUsed: { id: string; url: string; source: string; wordCount: number }[];
    totalWords: number;
    sources: string[];
  };
  // Post-processing fields (added by guardrails)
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
}

// ═══════════════════════════════════════════════════════════════════════════════
// MARKET TYPE & ACTOR DETECTION
// ═══════════════════════════════════════════════════════════════════════════════

function inferMarketType(question?: string): MarketType {
  if (!question) return 'GENERAL';
  const q = question.toLowerCase();

  if (q.includes('ceasefire') || q.includes('armistice') || q.includes('truce') || 
      q.includes('peace deal') || q.includes('peace agreement')) {
    return 'CEASEFIRE';
  }
  if (q.includes('capture') || q.includes('seize') || q.includes('annex') || 
      q.includes('invade') || q.includes('fall of') || q.includes('control of')) {
    return 'TERRITORIAL';
  }
  if (q.includes('attack') || q.includes('strike') || q.includes('military') || 
      q.includes('bomb') || q.includes('war') || q.includes('invasion')) {
    return 'MILITARY_ACTION';
  }
  if (q.includes('join nato') || q.includes('join eu') || q.includes('membership') ||
      q.includes('alliance') || q.includes('accession')) {
    return 'ALLIANCE_MEMBERSHIP';
  }
  if (q.includes('president') || q.includes('prime minister') || q.includes('leader') ||
      q.includes('power') || q.includes('election') || q.includes('resign') ||
      q.includes('removed') || q.includes('ousted') || q.includes('step down')) {
    return 'POLITICAL_LEADERSHIP';
  }
  if (q.includes('negotiate') || q.includes('agreement') || q.includes('treaty') ||
      q.includes('talks') || q.includes('diplomatic')) {
    return 'DIPLOMATIC';
  }
  return 'GENERAL';
}

function extractPrimaryActor(question: string, region?: string): string | null {
  const actorPatterns = Object.keys(ACTOR_ARCHETYPE_MAP);
  const q = question.toLowerCase();
  
  for (const actor of actorPatterns) {
    if (q.includes(actor.toLowerCase())) {
      return actor;
    }
  }
  return null;
}

const regionActorMap: Record<string, string> = {
  'ukraine': 'Ukraine',
  'russia': 'Russia',
  'china': 'China',
  'iran': 'Iran',
  'israel': 'Israel',
  'gaza': 'Hamas',
  'yemen': 'Houthis',
  'syria': 'Syria',
  'north-korea': 'North Korea',
  'taiwan': 'China',
  'pakistan': 'Pakistan',
  'india': 'India',
  'turkey': 'Turkey',
};

function inferActorFromRegion(region?: string): string | null {
  if (!region) return null;
  return regionActorMap[region.toLowerCase()] || null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROBABILITY CLAMPING
// ═══════════════════════════════════════════════════════════════════════════════

function clampProbability(
  rawProbability: number,
  confidenceBand: [number, number] | null,
  breakConditionsMet: string[]
): { clamped: number; wasApplied: boolean } {
  if (!confidenceBand) {
    return { clamped: rawProbability, wasApplied: false };
  }
  
  const [minBand, maxBand] = confidenceBand;
  const minPct = minBand * 100;
  const maxPct = maxBand * 100;
  
  if (breakConditionsMet.length > 0) {
    logger.info(`[V4] Break conditions met: ${breakConditionsMet.join(', ')} — bypassing confidence band`);
    return { clamped: rawProbability, wasApplied: false };
  }
  
  if (rawProbability < minPct) {
    logger.info(`[V4] Clamping probability from ${rawProbability}% to ${minPct}% (min band)`);
    return { clamped: minPct, wasApplied: true };
  }
  
  if (rawProbability > maxPct) {
    logger.info(`[V4] Clamping probability from ${rawProbability}% to ${maxPct}% (max band)`);
    return { clamped: maxPct, wasApplied: true };
  }
  
  return { clamped: rawProbability, wasApplied: false };
}

// ═══════════════════════════════════════════════════════════════════════════════
// DOMINANT OUTCOME INFERENCE
// ═══════════════════════════════════════════════════════════════════════════════

function inferDominantOutcome(
  _bluf: string,
  probability: number,
  marketQuestion: string
): 'YES' | 'NO' {
  const outcome = probability >= 50 ? 'YES' : 'NO';
  logger.info(`[V4] Dominant outcome: ${outcome} (probability=${probability}%, P(YES) interpretation)`);
  return outcome;
}

// ═══════════════════════════════════════════════════════════════════════════════
// GREAT POWER CONFLICT DAMPENING
// ═══════════════════════════════════════════════════════════════════════════════

function isGreatPowerConflictMarket(question: string): {
  isGreatPower: boolean;
  conflictType: 'nato_russia' | 'us_china' | 'nuclear' | 'general_great_power' | null;
  baseRateCap: number;
} {
  const q = question.toLowerCase();
  
  if ((q.includes('nato') && q.includes('russia')) ||
      (q.includes('nato') && q.includes('russian'))) {
    if (q.includes('military') || q.includes('clash') || q.includes('war') ||
        q.includes('attack') || q.includes('conflict') || q.includes('strike')) {
      return { isGreatPower: true, conflictType: 'nato_russia', baseRateCap: 35 };
    }
  }
  
  if ((q.includes('united states') || q.includes('u.s.') || q.includes('us ') || q.includes('america')) &&
      q.includes('china')) {
    if (q.includes('military') || q.includes('war') || q.includes('conflict') ||
        q.includes('attack') || q.includes('invasion')) {
      return { isGreatPower: true, conflictType: 'us_china', baseRateCap: 30 };
    }
  }
  
  if (q.includes('nuclear') && (q.includes('use') || q.includes('weapon') || q.includes('strike') || q.includes('attack'))) {
    return { isGreatPower: true, conflictType: 'nuclear', baseRateCap: 15 };
  }
  
  if (q.includes('world war') || q.includes('global war') ||
      (q.includes('great power') && q.includes('war'))) {
    return { isGreatPower: true, conflictType: 'general_great_power', baseRateCap: 25 };
  }
  
  return { isGreatPower: false, conflictType: null, baseRateCap: 100 };
}

function dampenGreatPowerConfidence(
  rawProbability: number,
  conflictInfo: ReturnType<typeof isGreatPowerConflictMarket>
): { dampened: number; wasApplied: boolean; explanation: string } {
  if (!conflictInfo.isGreatPower) {
    return { dampened: rawProbability, wasApplied: false, explanation: 'Not a great power conflict market' };
  }
  
  const cap = conflictInfo.baseRateCap;
  
  if (rawProbability <= cap) {
    return {
      dampened: rawProbability,
      wasApplied: false,
      explanation: `Raw probability (${rawProbability}%) within reasonable bounds for ${conflictInfo.conflictType}`
    };
  }
  
  const baseRates: Record<string, number> = {
    'nato_russia': 5,
    'us_china': 3,
    'nuclear': 1,
    'general_great_power': 5
  };
  
  const baseRate = baseRates[conflictInfo.conflictType || 'general_great_power'] || 5;
  const blendWeight = 0.3;
  let dampened = rawProbability * (1 - blendWeight) + baseRate * blendWeight;
  
  if (dampened > cap) dampened = cap;
  if (dampened > rawProbability) dampened = rawProbability;
  
  logger.info(`[V4] Great power dampening: ${rawProbability}% → ${dampened.toFixed(1)}% (${conflictInfo.conflictType}, cap: ${cap}%)`);
  
  return {
    dampened: Math.round(dampened),
    wasApplied: true,
    explanation: `Dampened from ${rawProbability}% to ${Math.round(dampened)}% due to ${conflictInfo.conflictType} base-rate constraints`
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// WORLD MODEL LOADING
// ═══════════════════════════════════════════════════════════════════════════════

function getWorldModelContext(
  archetype: string | null,
  marketType: MarketType
): string {
  const model = loadWorldModelForPhase2(archetype, marketType);
  return formatWorldModelForPhase2Prompt(model);
}

// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 1: ANALYTICAL CORE
// ═══════════════════════════════════════════════════════════════════════════════

const PHASE1_SYSTEM_PROMPT = `ROLE:
You are the Analytical Core of an intelligence assessment system. Your task is COLD, MECHANICAL analysis.

OUTPUT REQUIREMENTS:
- You MUST output ONLY valid JSON
- NO markdown, NO prose, NO explanations outside JSON
- Probability is a number from 0-100 (e.g., 35 means 35%)

JUDGMENT ANCHORING:
- START from structural priors when provided
- ONLY deviate when break conditions are credibly met
- Default to structural baseline absent strong contrary signals

CONFIDENCE LEVELS:
- "high": Strong structural prior OR multiple confirming indicators
- "medium": Moderate evidence, some uncertainty
- "low": Limited data, high uncertainty, conflicting signals

JSON SCHEMA:
{
  "assessmentType": "STRUCTURAL_PRIOR_DOMINANT" | "EVIDENCE_DRIVEN" | "MIXED",
  "rawProbability": <number 0-100>,
  "keyDrivers": [<string>, <string>, ...],
  "uncertainties": [<string>, <string>, ...],
  "breakConditionsChecked": [<string>, ...],
  "breakConditionsMet": [<string>, ...],
  "osintAdjustments": [{"signal": "<string>", "direction": "up"|"down", "magnitude": "weak"|"moderate"|"strong"}],
  "confidenceLevel": "high" | "medium" | "low"
}`;

function buildPhase1Prompt(
  marketQuestion: string,
  marketDeadline: string | null,
  region: string,
  polymarketProb: number,
  archetypeInfo: ReturnType<typeof getActorArchetype>,
  prior: number | null,
  confidenceBand: [number, number] | null,
  conflictInfo: ReturnType<typeof isGreatPowerConflictMarket>,
  intelligenceText: string
): string {
  const archetypeSection = archetypeInfo.found 
    ? `ARCHETYPE: ${archetypeInfo.archetype} (${archetypeInfo.source})
PRIOR: ${prior ? (prior * 100).toFixed(0) + '%' : 'none'}
BREAK CONDITIONS: ${archetypeInfo.data?.breakConditions?.join(', ') || 'none specified'}`
    : `ARCHETYPE: Unknown (no structural prior available)`;

  const bandSection = confidenceBand
    ? `CONFIDENCE BAND: [${(confidenceBand[0] * 100).toFixed(0)}%, ${(confidenceBand[1] * 100).toFixed(0)}%]
Your probability MUST stay within this band UNLESS a break condition is credibly met.`
    : `CONFIDENCE BAND: None (wide uncertainty allowed)`;

  const conflictSection = conflictInfo.isGreatPower
    ? `⚠️ GREAT POWER CONFLICT CONSTRAINT:
This is a ${conflictInfo.conflictType} market. Historical base rates strongly constrain probability.
Maximum reasonable probability: ${conflictInfo.baseRateCap}%
Apply extreme scrutiny to any evidence suggesting higher probability.`
    : '';

  return `MARKET QUESTION: ${marketQuestion}
${marketDeadline ? `DEADLINE: ${marketDeadline}` : ''}
REGION: ${region}
POLYMARKET PROBABILITY: ${polymarketProb}%

${archetypeSection}

${bandSection}

${conflictSection}

═══════════════════════════════════════════════════════════════
INTELLIGENCE CONTEXT
═══════════════════════════════════════════════════════════════
${intelligenceText}

Analyze this information and output your assessment as JSON.`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 2: SENIOR INTELLIGENCE BRIEF
// ═══════════════════════════════════════════════════════════════════════════════

const PHASE2_SYSTEM_PROMPT = `ROLE:
You are a Senior Intelligence Analyst writing a brief for policymakers.

STYLE:
- Calm, professional, confident
- No hedging or excessive caveats
- Lead with the bottom line
- Explain the judgment, don't justify it

STRUCTURE:
1. BLUF (Bottom Line Up Front): 1-2 sentences with the core assessment
2. Key factors driving the assessment
3. What would change this assessment
4. Confidence level explanation

OUTPUT:
Write a brief in plain prose (NOT JSON). Maximum 400 words.`;

function buildPhase2Prompt(
  marketQuestion: string,
  phase1: Phase1Result,
  intelligence: FormattedIntelligence,
  worldModelContext: string
): string {
  return `MARKET QUESTION: ${marketQuestion}

LOCKED PROBABILITY: ${phase1.clampedProbability}%
DOMINANT OUTCOME: ${phase1.clampedProbability >= 50 ? 'YES' : 'NO'}
CONFIDENCE: ${phase1.confidenceLevel}
ASSESSMENT TYPE: ${phase1.assessmentType}

KEY DRIVERS:
${phase1.keyDrivers.map(d => `• ${d}`).join('\n')}

KEY UNCERTAINTIES:
${phase1.uncertainties.map(u => `• ${u}`).join('\n')}

${worldModelContext}

Write a senior intelligence brief that EXPLAINS (not justifies) why the probability is ${phase1.clampedProbability}%.`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// GEMINI API CALL
// ═══════════════════════════════════════════════════════════════════════════════

async function callGemini(
  systemPrompt: string,
  userPrompt: string,
  apiKey: string
): Promise<string> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          { role: 'user', parts: [{ text: systemPrompt + '\n\n' + userPrompt }] }
        ],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 2048
        }
      })
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Gemini API error: ${error}`);
  }

  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN V4 ASSESSMENT FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

async function runV4Assessment(
  marketId: string,
  marketQuestion: string,
  marketDeadline: string | null,
  region: string,
  polymarketProb: number,
  context: AssessmentContext,
  intelligence: FormattedIntelligence
): Promise<V4Assessment> {
  const apiKey = geminiApiKey.value();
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
  
  logger.info(`[V4 Phase1] Actor: ${primaryActor || 'unknown'}, Archetype: ${archetypeInfo.archetype || 'none'}`);
  logger.info(`[V4 Phase1] Prior: ${prior ? (prior * 100).toFixed(0) + '%' : 'none'}, Band: ${confidenceBand ? `[${(confidenceBand[0]*100).toFixed(0)}%, ${(confidenceBand[1]*100).toFixed(0)}%]` : 'none'}`);
  
  // ═══════════════════════════════════════════════════════════════════════════
  // PHASE 1: Analytical Core
  // ═══════════════════════════════════════════════════════════════════════════
  
  const phase1Prompt = buildPhase1Prompt(
    marketQuestion, marketDeadline, region, polymarketProb,
    archetypeInfo, prior, confidenceBand, conflictInfo, intelligence.promptText
  );
  
  const phase1Raw = await callGemini(PHASE1_SYSTEM_PROMPT, phase1Prompt, apiKey);
  
  // Parse Phase 1 JSON
  let parsed: any;
  try {
    const jsonMatch = phase1Raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('No JSON found in response');
    parsed = JSON.parse(jsonMatch[0]);
  } catch (e) {
    logger.warn(`[V4] Phase 1 parse error, using defaults: ${e}`);
    parsed = {
      assessmentType: 'EVIDENCE_DRIVEN',
      rawProbability: prior ? prior * 100 : 50,
      keyDrivers: ['Unable to parse model response'],
      uncertainties: ['Model response parsing failed'],
      breakConditionsChecked: [],
      breakConditionsMet: [],
      osintAdjustments: [],
      confidenceLevel: 'low'
    };
  }
  
  // Extract and validate probability
  let rawProbability = parsed.rawProbability;
  if (typeof rawProbability !== 'number' || rawProbability < 0 || rawProbability > 100) {
    rawProbability = prior ? prior * 100 : 50;
  }
  
  // Apply great power dampening
  const originalRawProbability = rawProbability;
  const dampeningResult = dampenGreatPowerConfidence(rawProbability, conflictInfo);
  
  if (dampeningResult.wasApplied) {
    logger.info(`[V4 Phase1] GREAT POWER DAMPENING: ${rawProbability}% → ${dampeningResult.dampened}%`);
    rawProbability = dampeningResult.dampened;
  }
  
  // Apply confidence band clamping
  const breakConditionsMet = parsed.breakConditionsMet || [];
  const { clamped, wasApplied } = clampProbability(rawProbability, confidenceBand, breakConditionsMet);
  
  if (wasApplied) {
    logger.info(`[V4 Phase1] CLAMPING APPLIED: ${rawProbability}% → ${clamped}%`);
  }
  
  const phase1: Phase1Result = {
    marketQuestion,
    assessmentType: parsed.assessmentType || 'EVIDENCE_DRIVEN',
    actorArchetype: archetypeInfo.archetype,
    archetypeSource: archetypeInfo.source === 'state' ? 'STATE' : 
                     archetypeInfo.source === 'non_state' ? 'NON_STATE' : 
                     archetypeInfo.found ? 'INFERRED' : null,
    priorUsed: prior,
    confidenceBand,
    breakConditionsChecked: parsed.breakConditionsChecked || [],
    breakConditionsMet,
    osintAdjustments: parsed.osintAdjustments || [],
    rawProbability,
    clampedProbability: clamped,
    clampApplied: wasApplied,
    keyDrivers: parsed.keyDrivers || [],
    uncertainties: parsed.uncertainties || [],
    confidenceLevel: parsed.confidenceLevel || 'medium'
  };
  
  // ═══════════════════════════════════════════════════════════════════════════
  // PHASE 2: Senior Intelligence Brief
  // ═══════════════════════════════════════════════════════════════════════════
  
  const worldModelContext = getWorldModelContext(archetypeInfo.archetype, marketType);
  const phase2Prompt = buildPhase2Prompt(marketQuestion, phase1, intelligence, worldModelContext);
  
  const phase2Raw = await callGemini(PHASE2_SYSTEM_PROMPT, phase2Prompt, apiKey);
  const phase2Timestamp = Date.now();
  
  // Extract BLUF from phase 2
  const blufMatch = phase2Raw.match(/(?:BLUF|Bottom Line)[:\s]*([^\n]+(?:\n[^\n]+)?)/i);
  const bluf = blufMatch 
    ? blufMatch[1].trim()
    : `Assessment: ${phase1.clampedProbability}% probability. ${phase1.keyDrivers[0] || 'See detailed analysis.'}`;
  
  const phase2: Phase2Result = {
    bluf,
    baselineContext: '',
    currentIndicators: '',
    whatWouldChange: '',
    keyUncertainties: '',
    fullBrief: phase2Raw
  };
  
  // ═══════════════════════════════════════════════════════════════════════════
  // CREATE ASSESSMENT PROOF
  // ═══════════════════════════════════════════════════════════════════════════
  
  const proofPayload = JSON.stringify({
    marketId,
    probability: phase1.clampedProbability,
    dominantOutcome: phase1.clampedProbability >= 50 ? 'YES' : 'NO',
    bluf,
    timestamp: assessmentTimestamp
  });
  const phase1Hash = crypto.createHash('sha256').update(proofPayload).digest('hex');
  
  let timestampProof: TimestampProof | null = null;
  try {
    timestampProof = await timestampAssessmentCommitment(
      marketId,
      region,
      marketDeadline,
      {
        clampedProbability: phase1.clampedProbability,
        assessmentType: phase1.assessmentType,
        actorArchetype: phase1.actorArchetype,
        confidenceBand: phase1.confidenceBand,
        breakConditionsMet: phase1.breakConditionsMet,
      },
      phase1Hash
    );
  } catch (e) {
    logger.warn(`[V4] Timestamp proof failed: ${e}`);
  }
  
  const assessmentProof: AssessmentProof = timestampProof ? {
    hash: timestampProof.commitmentHash,
    method: 'sha256-opentimestamps',
    status: timestampProof.opentimestamps.status === 'pending' ? 'pending' : 
            timestampProof.opentimestamps.status === 'stamped' ? 'verified' : 'failed',
    createdAt: assessmentTimestamp,
    otsProofRef: timestampProof.opentimestamps.proofBase64 ? 
      `assessmentProofs/${region}/${marketId}` : undefined,
  } : {
    hash: phase1Hash,
    method: 'sha256',
    status: 'failed',
    createdAt: assessmentTimestamp,
  };
  
  // ═══════════════════════════════════════════════════════════════════════════
  // BUILD FINAL ASSESSMENT
  // ═══════════════════════════════════════════════════════════════════════════
  
  const dominantOutcome = inferDominantOutcome(phase2.bluf, phase1.clampedProbability, marketQuestion);
  const pricingResult = classifyPricing(phase1.clampedProbability, polymarketProb / 100);
  
  const finalAssessment: V4Assessment = {
    probability: phase1.clampedProbability,
    dominantOutcome,
    confidence: phase1.confidenceLevel,
    bluf: phase2.bluf,
    reasoning: phase2.fullBrief,
    keyDrivers: phase1.keyDrivers,
    keyRisks: phase1.uncertainties,
    signposts: phase1.breakConditionsChecked.slice(0, 3),
    timestamp: assessmentTimestamp,
    pricing: {
      signal: pricingResult.signal,
      explanation: pricingResult.explanation,
      isMaterialDivergence: pricingResult.isMaterialDivergence
    },
    _polymarketProb: polymarketProb,
    _delta: pricingResult.deltaPP,
    _model: 'gemini-2.0-flash',
    _version: 'v4.4-with-tpd',
    assessmentProof,
    _v4Audit: {
      phase1,
      phase2Timestamp,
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
  
  logger.info(`[V4] Assessment complete: ${phase1.clampedProbability}% (raw: ${phase1.rawProbability}%, delta from market: ${finalAssessment._delta})`);
  
  return finalAssessment;
}

// ═══════════════════════════════════════════════════════════════════════════════
// HTTP ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════════

export const deepAssessV4 = onRequest({
  cors: true,
  memory: '1GiB',
  timeoutSeconds: 180,
  secrets: [geminiApiKey, API_KEYS_FIRESTORE_DB_ID]
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }

  const db = getDb();

  const { scopes } = await requireApiKey(req);
  if (!scopes.assessments) {
    res.status(403).json({ error: "Missing scope: assessments" });
    return;
  }

  try {
    const { region, marketId } = req.body || req.query;
    
    if (!region || !marketId) {
      res.status(400).json({ error: 'Missing region or marketId' });
      return;
    }

    const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
    const market = marketSnap.val();
    
    if (!market) {
      res.status(404).json({ error: 'Market not found' });
      return;
    }

    const marketQuestion = market.question || market.title;
    const normalizedQuestion = typeof marketQuestion === 'string' ? marketQuestion : '';
    const normalizedRegion = typeof region === 'string' ? region.toLowerCase().trim() : undefined;
    
    const marketType = inferMarketType(normalizedQuestion);
    const actorFromQuestion = extractPrimaryActor(normalizedQuestion, normalizedRegion);
    const primaryActor = actorFromQuestion ?? inferActorFromRegion(normalizedRegion);

    const marketDeadline = market.deadline || market.endDate || null;
    const polymarketProb = market.outcomes?.[0]?.price 
      ? Math.round(market.outcomes[0].price * 100) 
      : 50;

    // Parse market times for temporal decay
    const marketStartTime = market.createdAt || market.startDate || null;
    const marketResolutionTime = market.endDate || market.deadline 
      ? new Date(market.endDate || market.deadline).getTime() 
      : null;

    logger.info(`[V4] Assessing: "${normalizedQuestion}" (deadline: ${marketDeadline})`);
    logger.info(`[V4] Type: ${marketType}, Actor: ${primaryActor || 'unknown'}`);

    const context = await buildAssessmentContext(region, normalizedQuestion);
    const intelligence = formatContextForBLUF(context);
    
    logger.info(`[V4] Context: ${context.totalArticles} articles, ${context.totalWords} words`);

    // Run V4 two-phase assessment
    const rawAssessment = await runV4Assessment(
      marketId,
      normalizedQuestion,
      marketDeadline,
      region,
      polymarketProb,
      context,
      intelligence
    );

    // Apply epistemic guardrails + temporal decay (post-processor)
    const allArticles = [
      ...(context.tier1Articles || []),
      ...(context.tier2Articles || []),
      ...(context.tier3Articles || [])
    ];
    
    const guardrailsInput: GuardrailsInput = {
      assessment: rawAssessment,
      marketQuestion: normalizedQuestion,
      marketId,
      polymarketProb: polymarketProb / 100,
      intelPackets: allArticles.map(a => ({ source: a.source, timestamp: a.publishedAt })),
      marketStartTime,
      marketResolutionTime
    };
    
    const assessment = applyEpistemicGuardrails(guardrailsInput);

    // Recalculate pricing with guardrail-adjusted probability
    const finalPricing = classifyPricing(assessment.probability, polymarketProb / 100);
    assessment.pricing = {
      signal: finalPricing.signal,
      explanation: finalPricing.explanation,
      isMaterialDivergence: finalPricing.isMaterialDivergence
    };
    assessment._delta = finalPricing.deltaPP;

    // Save to Firebase
    await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(assessment);

    // Anchor with OpenTimestamps
    const assessmentId = `${region}_${marketId}`;
    anchorAssessmentInternal(assessmentId, {
      region,
      marketId,
      probability: assessment.probability,
      bluf: assessment.bluf,
      keyDrivers: assessment.keyDrivers,
      keyRisks: assessment.keyRisks,
      sourcesUsed: assessment._v4Audit.articlesUsed,
      modelVersion: assessment._version,
      createdAt: assessment.timestamp
    }).catch(err => {
      logger.warn(`[V4] Anchor error: ${err.message}`);
    });

    res.json({
      success: true,
      marketId,
      region,
      assessment: {
        probability: assessment.probability,
        dominantOutcome: assessment.dominantOutcome,
        confidence: assessment.confidence,
        bluf: assessment.bluf,
        delta: assessment._delta,
        version: assessment._version
      },
      pricing: {
        signal: assessment.pricing.signal,
        explanation: assessment.pricing.explanation,
        isMaterialDivergence: assessment.pricing.isMaterialDivergence,
        polymarketProbability: polymarketProb,
        aieProbability: assessment.probability
      },
      epistemics: assessment.epistemics,
      temporal: assessment.temporal,
      _originalProbability: assessment._originalProbability,
      _guardrailsApplied: assessment._guardrailsApplied,
      _temporalDecayApplied: assessment._temporalDecayApplied,
      ...(assessment._internalMechanismAssessment && {
        _internalMechanismAssessment: assessment._internalMechanismAssessment
      }),
      audit: {
        assessmentType: assessment._v4Audit.phase1.assessmentType,
        archetypeUsed: assessment._v4Audit.archetypePriors.archetype,
        priorApplied: assessment._v4Audit.archetypePriors.prior,
        clampingApplied: assessment._v4Audit.clampingApplied,
        rawVsClampedDelta: assessment._v4Audit.rawVsClampedDelta,
        breakConditionsMet: assessment._v4Audit.breakConditions.met,
        marketType,
        primaryActor
      },
      contextStats: {
        articles: context.totalArticles,
        words: context.totalWords,
        sources: context.sourcesCovered
      }
    });

  } catch (error: any) {
    logger.error('[V4] Error:', error);
    res.status(500).json({ error: error.message });
  }
});

export const batchDeepAssessV4 = onRequest({
  cors: true,
  memory: '2GiB',
  timeoutSeconds: 540,
  secrets: [geminiApiKey, API_KEYS_FIRESTORE_DB_ID]
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }

  const db = getDb();

  const { scopes } = await requireApiKey(req);
  if (!scopes.assessments) {
    res.status(403).json({ error: "Missing scope: assessments" });
    return;
  }

  try {
    const { region, marketIds, delayMs = 2000 } = req.body || {};
    
    if (!region || !marketIds || !Array.isArray(marketIds)) {
      res.status(400).json({ error: 'Missing region or marketIds array' });
      return;
    }

    logger.info(`[V4 Batch] Starting batch assessment for ${marketIds.length} markets in ${region}`);

    const regionContext = await buildAssessmentContext(region, '');
    const regionIntel = formatContextForBLUF(regionContext);

    const results: any[] = [];

    for (const marketId of marketIds) {
      try {
        const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
        const market = marketSnap.val();
        
        if (!market) {
          results.push({ marketId, status: 'skipped', reason: 'not_found' });
          continue;
        }

        const marketQuestion = market.question || market.title;
        const normalizedQuestion = typeof marketQuestion === 'string' ? marketQuestion : '';
        
        if (!normalizedQuestion) {
          logger.warn(`[V4 Batch] Skipping ${marketId}: no valid question`);
          results.push({ marketId, status: 'skipped', reason: 'no_question' });
          continue;
        }
        
        const marketDeadline = market.deadline || market.endDate || null;
        const polymarketProb = market.outcomes?.[0]?.price 
          ? Math.round(market.outcomes[0].price * 100) 
          : 50;

        const marketStartTime = market.createdAt || market.startDate || null;
        const marketResolutionTime = market.endDate || market.deadline 
          ? new Date(market.endDate || market.deadline).getTime() 
          : null;

        const marketType = inferMarketType(normalizedQuestion);
        const actorFromQuestion = extractPrimaryActor(normalizedQuestion, region);
        const primaryActor = actorFromQuestion ?? inferActorFromRegion(region);

        logger.info(`[V4 Batch] ${marketId}: type=${marketType}, actor=${primaryActor || 'unknown'}`);

        const rawAssessment = await runV4Assessment(
          marketId,
          normalizedQuestion,
          marketDeadline,
          region,
          polymarketProb,
          regionContext,
          regionIntel
        );

        // Apply epistemic guardrails + temporal decay
        const allArticles = [
          ...(regionContext.tier1Articles || []),
          ...(regionContext.tier2Articles || []),
          ...(regionContext.tier3Articles || [])
        ];
        
        const guardrailsInput: GuardrailsInput = {
          assessment: rawAssessment,
          marketQuestion: normalizedQuestion,
          marketId,
          polymarketProb: polymarketProb / 100,
          intelPackets: allArticles.map(a => ({ source: a.source, timestamp: a.publishedAt })),
          marketStartTime,
          marketResolutionTime
        };
        
        const assessment = applyEpistemicGuardrails(guardrailsInput);

        // Recalculate pricing
        const finalPricing = classifyPricing(assessment.probability, polymarketProb / 100);
        assessment.pricing = {
          signal: finalPricing.signal,
          explanation: finalPricing.explanation,
          isMaterialDivergence: finalPricing.isMaterialDivergence
        };
        assessment._delta = finalPricing.deltaPP;

        await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(assessment);

        const assessmentId = `${region}_${marketId}`;
        anchorAssessmentInternal(assessmentId, {
          region,
          marketId,
          probability: assessment.probability,
          bluf: assessment.bluf,
          keyDrivers: assessment.keyDrivers,
          keyRisks: assessment.keyRisks,
          sourcesUsed: assessment._v4Audit.articlesUsed,
          modelVersion: assessment._version,
          createdAt: assessment.timestamp
        }).catch(err => {
          logger.warn(`[V4 Batch] Anchor error for ${assessmentId}: ${err.message}`);
        });

        results.push({
          marketId,
          status: 'success',
          probability: assessment.probability,
          dominantOutcome: assessment.dominantOutcome,
          rawProbability: assessment._originalProbability,
          guardrailsApplied: assessment._guardrailsApplied,
          temporalDecayApplied: assessment._temporalDecayApplied,
          delta: assessment._delta,
          pricing: assessment.pricing.signal,
          epistemics: {
            eventClass: assessment.epistemics?.eventClass,
            gateDecision: assessment.epistemics?.gate.decision,
            capApplied: assessment.epistemics?.projection.capApplied
          },
          marketType,
          primaryActor
        });

        logger.info(`[V4 Batch] ${marketId}: ${assessment.probability}% (original: ${assessment._originalProbability}%, guardrails=${assessment._guardrailsApplied})`);
        
        await sleep(delayMs);

      } catch (error: any) {
        logger.error(`[V4 Batch] Error on ${marketId}:`, error.message);
        results.push({ marketId, status: 'error', error: error.message });
      }
    }

    res.json({
      success: true,
      region,
      total: marketIds.length,
      successful: results.filter(r => r.status === 'success').length,
      skipped: results.filter(r => r.status === 'skipped').length,
      guardrailsStats: {
        applied: results.filter(r => r.guardrailsApplied).length,
        temporalDecay: results.filter(r => r.temporalDecayApplied).length
      },
      contextStats: {
        articles: regionContext.totalArticles,
        words: regionContext.totalWords,
        sources: regionContext.sourcesCovered
      },
      results
    });

  } catch (error: any) {
    logger.error('[V4 Batch] Error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

export {
  runV4Assessment,
  inferMarketType,
  extractPrimaryActor,
  inferActorFromRegion,
  inferDominantOutcome,
  clampProbability,
  STATE_ARCHETYPES,
  NON_STATE_ARCHETYPES,
  ACTOR_ARCHETYPE_MAP
};
