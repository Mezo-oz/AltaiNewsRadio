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

import {
  checkTemporalValidity,
  createPastDatedMarketResponse,
  TemporalGuardResult
} from './temporal-validity-guard';

import {
  requireBeliefLayerModel,
  logBeliefLayerUsage
} from './belief-layer-model-enforcement';

import {
  HARD_ABSTENTION_THRESHOLDS,
  checkHardAbstention,
  logHardAbstention
} from './hardening/assessment-outcome';
import type { EvidenceStats, HardAbstentionResult } from './hardening/assessment-outcome';

import {
  evaluatePrecursorGate,
  logPrecursorGateResult,
  createPrecursorAbstentionResponse,
  getPrecursorBounds,
  enforcePrecursorConstraints,
  validatePrecursorConstraints,
  // Shadow statistics (observational only)
  SHADOW_STATS_ENABLED,
  writePrecursorSnapshot,
  buildPrecursorSnapshot
} from './precursor';
import type {
  EvidenceTier,
  PrecursorGateResult,
  PrecursorSignal,
  PrecursorSummary,
  PrecursorBounds,
  PrecursorBlock
} from './precursor';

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
  // Evidence tier fields (added by precursor gate)
  evidenceTier?: EvidenceTier;
  precursor?: PrecursorBlock;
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
// FIREBASE-SAFE SCRUBBING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Recursively scrub an object to replace non-finite numbers (Infinity, NaN) with null.
 * Firebase rejects writes containing Infinity or NaN.
 * 
 * CRITICAL: Call this before any Firebase .set() operation on assessment objects.
 */
function scrubNonFiniteNumbers<T>(obj: T): T {
  if (obj === null || obj === undefined) return obj;
  
  if (typeof obj === 'number') {
    return (Number.isFinite(obj) ? obj : null) as T;
  }
  
  if (Array.isArray(obj)) {
    return obj.map(item => scrubNonFiniteNumbers(item)) as T;
  }
  
  if (typeof obj === 'object') {
    const scrubbed: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      scrubbed[key] = scrubNonFiniteNumbers(value);
    }
    return scrubbed as T;
  }
  
  return obj;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PRE-ASSESSMENT ABSTENTION GATE
// CRITICAL: This runs BEFORE any LLM invocation, archetype logic, or probability
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Keywords that identify kinetic/military event markets.
 * These markets have STRICTER evidence requirements.
 */
const KINETIC_MARKET_KEYWORDS = [
  'invasion', 'invade', 'invaded',
  'attack', 'attacked', 'attacking',
  'military', 'troops', 'soldiers',
  'strike', 'strikes', 'struck',
  'war', 'warfare',
  'offensive', 'assault',
  'bomb', 'bombing', 'bombardment',
  'deploy', 'deployment',
  'mobilize', 'mobilization'
];

/**
 * Check if a market is kinetic/military based on question text.
 */
function isKineticMarket(question: string): boolean {
  if (!question) return false;
  const q = question.toLowerCase();
  return KINETIC_MARKET_KEYWORDS.some(kw => q.includes(kw));
}

/**
 * Known/credible source patterns.
 * Sources NOT matching these are considered "unknown".
 */
const KNOWN_SOURCE_PATTERNS = [
  // Wire services
  'reuters', 'associated press', 'afp', 'ap news',
  // Major newspapers
  'new york times', 'washington post', 'wall street journal', 'guardian',
  'bbc', 'cnn', 'nbc', 'abc', 'cbs', 'fox news',
  // Quality international
  'al jazeera', 'france 24', 'dw', 'the economist', 'financial times',
  // Regional quality
  'kyiv independent', 'ukraine pravda', 'meduza', 'novaya gazeta',
  // Defense/intel
  'institute for the study of war', 'isw', 'csis', 'rand', 'iiss',
  'janes', 'defense one', 'war on the rocks',
  // Government sources
  'pentagon', 'state department', 'ministry of defence', 'mod',
  'white house', 'kremlin', 'nato'
];

/**
 * Check if a source is known/credible.
 */
function isKnownSource(source: string): boolean {
  if (!source) return false;
  const s = source.toLowerCase();
  return KNOWN_SOURCE_PATTERNS.some(pattern => s.includes(pattern));
}

/**
 * Kinetic indicator patterns in text.
 */
const KINETIC_INDICATOR_PATTERNS = [
  'troop movement', 'troop buildup', 'troop concentration',
  'mobilization', 'mobilizing', 'mobilized',
  'deployed', 'deploying', 'deployment',
  'military exercises', 'war games',
  'strike preparation', 'offensive preparation',
  'artillery', 'tanks', 'armored vehicles',
  'air strikes', 'bombing runs', 'sorties',
  'invasion force', 'amphibious', 'landing craft'
];

/**
 * Count kinetic indicators in text.
 */
function countKineticIndicators(text: string): number {
  if (!text) return 0;
  const t = text.toLowerCase();
  return KINETIC_INDICATOR_PATTERNS.filter(pattern => t.includes(pattern)).length;
}

/**
 * Pre-assessment abstention result.
 */
interface PreAssessmentAbstentionResult {
  decision: 'ASSESS' | 'ABSTAIN';
  abstentionCode?: string;
  reason?: string;
  negativeIndicators?: string[];
  contextStats?: {
    articles: number;
    words: number;
    sourcesObserved: number;
    knownSources: number;
    credibleSources: number;
    packets24h: number;
    packets7d: number;
    kineticIndicators: number;
    isKineticMarket: boolean;
  };
}

/**
 * Pre-assessment abstention gate.
 * 
 * CRITICAL: This function MUST run BEFORE:
 * - runV4Assessment()
 * - callGemini()
 * - Any archetype/prior logic
 * - Any probability computation
 * 
 * If this returns decision: "ABSTAIN", the assessment MUST NOT proceed.
 * 
 * @param marketId - Market identifier
 * @param region - Region code
 * @param marketQuestion - Market question text
 * @param context - Built assessment context
 * @param hoursUntilResolution - Hours until market resolves (null if unknown)
 * @returns PreAssessmentAbstentionResult
 */
function checkPreAssessmentAbstention(
  marketId: string,
  region: string,
  marketQuestion: string,
  context: AssessmentContext,
  hoursUntilResolution: number | null
): PreAssessmentAbstentionResult {
  const T = HARD_ABSTENTION_THRESHOLDS;
  const negativeIndicators: string[] = [];
  
  // ────────────────────────────────────────────────────────────
  // COMPUTE EVIDENCE STATS FROM CONTEXT
  // ────────────────────────────────────────────────────────────
  
  // Collect all articles
  const allArticles = [
    ...(context.tier1Articles || []),
    ...(context.tier2Articles || []),
    ...(context.tier3Articles || [])
  ];
  
  const totalArticles = allArticles.length;
  const totalWords = context.totalWords || 0;
  
  // Count distinct sources
  const sourceSet = new Set<string>();
  let knownSources = 0;
  let credibleSources = 0;
  
  for (const article of allArticles) {
    const source = article.source || 'unknown';
    sourceSet.add(source.toLowerCase());
    
    if (isKnownSource(source)) {
      knownSources++;
      credibleSources++;  // Known sources are credible
    }
  }
  
  const sourcesObserved = sourceSet.size;
  const allSourcesUnknown = knownSources === 0 && sourcesObserved > 0;
  
  // Calculate average reliability (estimate based on known sources ratio)
  const avgSourceReliability = totalArticles > 0 
    ? (knownSources / totalArticles) * 0.8 + 0.2  // Base 0.2, bonus for known sources
    : 0;
  
  // Count packets in last 24h (estimate from article timestamps)
  const now = Date.now();
  const oneDayAgo = now - 24 * 60 * 60 * 1000;
  const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
  let packets24h = 0;
  let packets7d = 0;
  
  for (const article of allArticles) {
    const publishedAt = article.publishedAt || 0;
    if (publishedAt > oneDayAgo) {
      packets24h++;
    }
    if (publishedAt > sevenDaysAgo) {
      packets7d++;
    }
  }
  
  // Count kinetic indicators in all article content
  const allContent = allArticles.map(a => a.fullText || a.title || '').join(' ');
  const kineticIndicators = countKineticIndicators(allContent);
  
  // Check if this is a kinetic market
  const isKinetic = isKineticMarket(marketQuestion);
  
  const contextStats = {
    articles: totalArticles,
    words: totalWords,
    sourcesObserved,
    knownSources,
    credibleSources,
    packets24h,
    packets7d,
    kineticIndicators,
    isKineticMarket: isKinetic
  };
  
  logger.info('[PreAssessmentGate] Context stats computed', {
    marketId,
    ...contextStats
  });
  
  // ────────────────────────────────────────────────────────────
  // GLOBAL EVIDENCE THRESHOLDS
  // ────────────────────────────────────────────────────────────
  
  // 1. Total articles
  if (totalArticles < T.MIN_ARTICLES) {
    negativeIndicators.push(`Only ${totalArticles} articles available (minimum ${T.MIN_ARTICLES} required)`);
    
    logger.warn('[PreAssessmentGate] ABSTAIN: Insufficient articles', {
      marketId, region, required: T.MIN_ARTICLES, actual: totalArticles,
      phase: 'PRE_ASSESSMENT'
    });
    
    return {
      decision: 'ABSTAIN',
      abstentionCode: 'INSUFFICIENT_ARTICLES',
      reason: `Only ${totalArticles} articles available; minimum ${T.MIN_ARTICLES} required for assessment.`,
      negativeIndicators,
      contextStats
    };
  }
  
  // 2. Total words
  if (totalWords < T.MIN_WORDS) {
    negativeIndicators.push(`Only ${totalWords} words of evidence (minimum ${T.MIN_WORDS} required)`);
    
    logger.warn('[PreAssessmentGate] ABSTAIN: Insufficient word count', {
      marketId, region, required: T.MIN_WORDS, actual: totalWords,
      phase: 'PRE_ASSESSMENT'
    });
    
    return {
      decision: 'ABSTAIN',
      abstentionCode: 'INSUFFICIENT_WORDS',
      reason: `Only ${totalWords} words of evidence; minimum ${T.MIN_WORDS} required for assessment.`,
      negativeIndicators,
      contextStats
    };
  }
  
  // 3. Sources observed
  if (sourcesObserved < T.MIN_SOURCES_OBSERVED) {
    negativeIndicators.push(`Only ${sourcesObserved} source(s) observed (minimum ${T.MIN_SOURCES_OBSERVED} required)`);
    
    logger.warn('[PreAssessmentGate] ABSTAIN: Insufficient sources', {
      marketId, region, required: T.MIN_SOURCES_OBSERVED, actual: sourcesObserved,
      phase: 'PRE_ASSESSMENT'
    });
    
    return {
      decision: 'ABSTAIN',
      abstentionCode: 'INSUFFICIENT_SOURCES',
      reason: `Only ${sourcesObserved} source(s) observed; minimum ${T.MIN_SOURCES_OBSERVED} required for assessment.`,
      negativeIndicators,
      contextStats
    };
  }
  
  // 4. Known sources
  if (knownSources < T.MIN_KNOWN_SOURCES) {
    negativeIndicators.push(`No known/credible sources (minimum ${T.MIN_KNOWN_SOURCES} required)`);
    
    logger.warn('[PreAssessmentGate] ABSTAIN: No known sources', {
      marketId, region, required: T.MIN_KNOWN_SOURCES, actual: knownSources,
      phase: 'PRE_ASSESSMENT'
    });
    
    return {
      decision: 'ABSTAIN',
      abstentionCode: 'NO_KNOWN_SOURCES',
      reason: `No known sources available; minimum ${T.MIN_KNOWN_SOURCES} required for assessment.`,
      negativeIndicators,
      contextStats
    };
  }
  
  // 5. All sources unknown
  if (allSourcesUnknown) {
    negativeIndicators.push('All sources are marked as "unknown" - no credible attribution');
    
    logger.warn('[PreAssessmentGate] ABSTAIN: All sources unknown', {
      marketId, region, sourcesObserved, knownSources,
      phase: 'PRE_ASSESSMENT'
    });
    
    return {
      decision: 'ABSTAIN',
      abstentionCode: 'ALL_SOURCES_UNKNOWN',
      reason: 'All sources are unknown; cannot assess without at least one credible source.',
      negativeIndicators,
      contextStats
    };
  }
  
  // 6. Average source reliability
  if (avgSourceReliability < T.MIN_AVG_RELIABILITY) {
    negativeIndicators.push(`Average source reliability ${(avgSourceReliability * 100).toFixed(0)}% (minimum ${T.MIN_AVG_RELIABILITY * 100}% required)`);
    
    logger.warn('[PreAssessmentGate] ABSTAIN: Source reliability too low', {
      marketId, region, required: T.MIN_AVG_RELIABILITY, actual: avgSourceReliability,
      phase: 'PRE_ASSESSMENT'
    });
    
    return {
      decision: 'ABSTAIN',
      abstentionCode: 'SOURCE_QUALITY_TOO_LOW',
      reason: `Average source reliability ${(avgSourceReliability * 100).toFixed(0)}%; minimum ${T.MIN_AVG_RELIABILITY * 100}% required.`,
      negativeIndicators,
      contextStats
    };
  }
  
  // ────────────────────────────────────────────────────────────
  // RECENCY CHECK (with precursor-aware bypass)
  // ────────────────────────────────────────────────────────────
  
  const isNearResolution = hoursUntilResolution !== null && 
                           hoursUntilResolution < T.NEAR_RESOLUTION_HOURS;
  
  const hasRecentPackets = packets24h > 0;
  
  // Precursor baseline eligibility (deterministic, cheap checks only)
  // Allows 7-day window for precursor assessments while keeping
  // confirmatory assessments on 24h requirement
  const precursorBaselineEligible =
    packets7d >= 2 &&
    totalArticles >= T.MIN_ARTICLES &&
    (
      sourcesObserved >= 2 ||
      credibleSources >= 1
    );
  
  // HARD ABSTAIN only if:
  // - no recent packets (24h)
  // - AND no precursor baseline eligibility (7d window)
  // - AND not near resolution
  if (!hasRecentPackets && !precursorBaselineEligible && !isNearResolution) {
    negativeIndicators.push('No intelligence packets received in last 24 hours');
    negativeIndicators.push('Insufficient 7-day evidence for precursor assessment');
    
    logger.warn('[PreAssessmentGate] ABSTAIN: No recent packets and no precursor baseline', {
      marketId, region, packets24h, packets7d, precursorBaselineEligible,
      isNearResolution, hoursUntilResolution,
      phase: 'PRE_ASSESSMENT'
    });
    
    return {
      decision: 'ABSTAIN',
      abstentionCode: 'NO_RECENT_PACKETS',
      reason: 'No recent packets and insufficient precursor evidence; cannot support assessment.',
      negativeIndicators,
      contextStats
    };
  }
  
  // Log if precursor bypass was used (for debugging)
  if (!hasRecentPackets && precursorBaselineEligible) {
    logger.info('[PreAssessmentGate] Precursor bypass active - allowing 7-day window', {
      marketId, region, packets24h, packets7d,
      sourcesObserved, credibleSources, totalArticles,
      phase: 'PRE_ASSESSMENT'
    });
  }
  
  // ────────────────────────────────────────────────────────────
  // KINETIC / MILITARY MARKET STRICTER THRESHOLDS
  // ────────────────────────────────────────────────────────────
  
  if (isKinetic) {
    logger.info('[PreAssessmentGate] Kinetic market detected, applying stricter thresholds', {
      marketId, marketQuestion: marketQuestion.substring(0, 100)
    });
    
    // Kinetic markets require credible sources
    if (credibleSources < T.KINETIC_MIN_CREDIBLE_SOURCES) {
      negativeIndicators.push(`Kinetic event requires ${T.KINETIC_MIN_CREDIBLE_SOURCES} credible sources; only ${credibleSources} available`);
      negativeIndicators.push('No credible reporting of military action planning');
      
      logger.warn('[PreAssessmentGate] ABSTAIN: Kinetic - insufficient credible sources', {
        marketId, region, required: T.KINETIC_MIN_CREDIBLE_SOURCES, actual: credibleSources,
        phase: 'PRE_ASSESSMENT'
      });
      
      return {
        decision: 'ABSTAIN',
        abstentionCode: 'KINETIC_EVIDENCE_INSUFFICIENT',
        reason: `Kinetic event market requires ${T.KINETIC_MIN_CREDIBLE_SOURCES} credible sources; only ${credibleSources} available.`,
        negativeIndicators,
        contextStats
      };
    }
    
    // Kinetic markets require kinetic indicators
    if (kineticIndicators < T.KINETIC_MIN_INDICATORS) {
      negativeIndicators.push('No troop mobilization indicators');
      negativeIndicators.push('No strike preparation signals');
      negativeIndicators.push('No official posture change announced');
      
      logger.warn('[PreAssessmentGate] ABSTAIN: Kinetic - no kinetic indicators', {
        marketId, region, required: T.KINETIC_MIN_INDICATORS, actual: kineticIndicators,
        phase: 'PRE_ASSESSMENT'
      });
      
      return {
        decision: 'ABSTAIN',
        abstentionCode: 'KINETIC_EVIDENCE_INSUFFICIENT',
        reason: `Kinetic event market requires at least ${T.KINETIC_MIN_INDICATORS} kinetic indicator(s); none detected.`,
        negativeIndicators,
        contextStats
      };
    }
    
    // Kinetic markets require more words
    if (totalWords < T.KINETIC_MIN_WORDS) {
      negativeIndicators.push(`Kinetic event requires ${T.KINETIC_MIN_WORDS} words of evidence; only ${totalWords} available`);
      
      logger.warn('[PreAssessmentGate] ABSTAIN: Kinetic - insufficient words', {
        marketId, region, required: T.KINETIC_MIN_WORDS, actual: totalWords,
        phase: 'PRE_ASSESSMENT'
      });
      
      return {
        decision: 'ABSTAIN',
        abstentionCode: 'KINETIC_EVIDENCE_INSUFFICIENT',
        reason: `Kinetic event market requires ${T.KINETIC_MIN_WORDS} words of evidence; only ${totalWords} available.`,
        negativeIndicators,
        contextStats
      };
    }
  }
  
  // ────────────────────────────────────────────────────────────
  // ALL CHECKS PASSED - PROCEED TO ASSESSMENT
  // ────────────────────────────────────────────────────────────
  
  logger.info('[PreAssessmentGate] All checks passed, proceeding to assessment', {
    marketId, region, ...contextStats,
    phase: 'PRE_ASSESSMENT'
  });
  
  return {
    decision: 'ASSESS',
    contextStats
  };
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
// GEMINI API CALL - With Model Enforcement
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * MODEL TIER ENFORCEMENT:
 * - BELIEF_LAYER (probability computation): gemini-2.0-pro-exp, gemini-2.5-pro, gemini-pro
 * - SYNTHESIS_LAYER (narrative only): gemini-2.0-flash, gemini-2.5-flash, gemini-flash
 * 
 * Phase 1 (Analytical Core) MUST use BELIEF_LAYER model
 * Phase 2 (Intelligence Brief) MAY use SYNTHESIS_LAYER model
 */
type GeminiModelTier = 'BELIEF_LAYER' | 'SYNTHESIS_LAYER';

const MODEL_CONFIG = {
  BELIEF_LAYER: 'gemini-2.5-pro',      // For probability computation
  SYNTHESIS_LAYER: 'gemini-2.5-flash'      // For narrative synthesis
} as const;

async function callGemini(
  systemPrompt: string,
  userPrompt: string,
  apiKey: string,
  tier: GeminiModelTier = 'SYNTHESIS_LAYER'
): Promise<string> {
  const modelId = MODEL_CONFIG[tier];
  
  // Log model usage for audit
  logger.info(`[Gemini] Invoking ${modelId} (tier: ${tier})`);
  
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${apiKey}`,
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
    throw new Error(`Gemini API error (${modelId}): ${error}`);
  }

  const data = await response.json();
  
  // Log completion for audit trail
  logBeliefLayerUsage(modelId, tier === 'BELIEF_LAYER' ? 'probability_computation' : 'narrative_synthesis', {
    success: true,
    probability: undefined // Will be set by caller if applicable
  });
  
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
  
  // TEMP: Phase 4.2A controlled misroute test — REMOVE AFTER
  const beliefModelId = marketId === 'putin-out-before-2027'
    ? 'gemini-2.5-flash'  // INVALID for belief layer (SYNTHESIS_LAYER model)
    : MODEL_CONFIG.BELIEF_LAYER;

  requireBeliefLayerModel(beliefModelId, 'deep_assessment_v4_phase1');


  // PHASE 1 uses BELIEF_LAYER model - this computes the probability
  const phase1Raw = await callGemini(PHASE1_SYSTEM_PROMPT, phase1Prompt, apiKey, 'BELIEF_LAYER');
  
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
  
  // PHASE 2 uses SYNTHESIS_LAYER model - this writes the narrative (no probability changes)
  const phase2Raw = await callGemini(PHASE2_SYSTEM_PROMPT, phase2Prompt, apiKey, 'SYNTHESIS_LAYER');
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
    _model: MODEL_CONFIG.BELIEF_LAYER,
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

    // ═══════════════════════════════════════════════════════════════════════════
    // TEMPORAL VALIDITY GUARD - MUST RUN BEFORE ANY LLM INVOCATION
    // ═══════════════════════════════════════════════════════════════════════════
    const temporalCheck = checkTemporalValidity({
      question: market.question || market.title,
      endDate: market.endDate,
      id: marketId,
      slug: market.slug
    });

    if (!temporalCheck.canProceed) {
      logger.warn(`[V4] Market ${marketId} failed temporal validity: ${temporalCheck.status}`);
      res.status(400).json(createPastDatedMarketResponse(temporalCheck, {
        id: marketId,
        slug: market.slug,
        question: market.question
      }));
      return;
    }
    // ═══════════════════════════════════════════════════════════════════════════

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

    // ═══════════════════════════════════════════════════════════════════════════
    // PRE-ASSESSMENT ABSTENTION GATE - MUST RUN BEFORE ANY LLM INVOCATION
    // CRITICAL: If this triggers, NO probability computation occurs
    // ═══════════════════════════════════════════════════════════════════════════
    const hoursUntilResolution = marketResolutionTime 
      ? (marketResolutionTime - Date.now()) / (1000 * 60 * 60)
      : null;
    
    const abstentionCheck = checkPreAssessmentAbstention(
      marketId,
      region,
      normalizedQuestion,
      context,
      hoursUntilResolution
    );
    
    if (abstentionCheck.decision === 'ABSTAIN') {
      logger.warn('[V4] PRE-ASSESSMENT ABSTENTION TRIGGERED', {
        marketId,
        region,
        abstentionCode: abstentionCheck.abstentionCode,
        reason: abstentionCheck.reason
      });
      
      // Return ABSTAINED response - NO probability computed
      res.json({
        success: false,
        status: 'ABSTAINED',
        marketId,
        region,
        abstentionCode: abstentionCheck.abstentionCode,
        reason: abstentionCheck.reason,
        negativeIndicators: abstentionCheck.negativeIndicators,
        contextStats: abstentionCheck.contextStats,
        _note: 'Assessment blocked before LLM invocation due to insufficient evidence'
      });
      return;
    }
    // ═══════════════════════════════════════════════════════════════════════════

    // ═══════════════════════════════════════════════════════════════════════════
    // PRECURSOR EVIDENCE GATE - Determines evidence tier
    // Flow: NONE → ABSTAIN, PRECURSOR_ONLY → bounded, CONFIRMATORY → normal
    // ═══════════════════════════════════════════════════════════════════════════
    const allArticlesForPrecursor = [
      ...(context.tier1Articles || []),
      ...(context.tier2Articles || []),
      ...(context.tier3Articles || [])
    ];
    
    const precursorGateResult = evaluatePrecursorGate({
      marketId,
      region,
      marketQuestion: normalizedQuestion,
      marketClass: marketType, // Use marketType as proxy for class
      marketType,
      marketResolutionTime, // For CPA horizon check
      contextStats: abstentionCheck.contextStats!,
      packets: allArticlesForPrecursor.map(a => ({
        id: a.id,
        source: a.source,
        text: a.fullText || a.title,
        url: a.url,
        timestamp: a.publishedAt || undefined,
        sourceType: a.sourceType,
        reliability: a.reliability
      })),
      preAssessmentPassed: true
    });
    
    // Log for audit
    logPrecursorGateResult(marketId, region, precursorGateResult);
    
    // If tier=NONE, abstain
    if (!precursorGateResult.canProceed) {
      logger.warn('[V4] PRECURSOR GATE ABSTENTION', {
        marketId,
        region,
        tier: precursorGateResult.tier,
        reason: precursorGateResult.reason
      });
      
      res.json(createPrecursorAbstentionResponse(marketId, region, precursorGateResult));
      return;
    }
    
    // Get bounds if precursor-only
    const precursorBounds = precursorGateResult.tier === 'PRECURSOR_ONLY'
      ? getPrecursorBounds(marketType)
      : undefined;
    // ═══════════════════════════════════════════════════════════════════════════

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

    // ═══════════════════════════════════════════════════════════════════════════
    // APPLY PRECURSOR CONSTRAINTS IF PRECURSOR_ONLY TIER
    // ═══════════════════════════════════════════════════════════════════════════
    if (precursorGateResult.tier === 'PRECURSOR_ONLY' && precursorBounds) {
      logger.info('[V4] Applying precursor-only constraints', {
        marketId,
        originalProbability: assessment.probability,
        bounds: precursorBounds
      });
      
      // Enforce bounds and constraints
      const constrainedAssessment = enforcePrecursorConstraints(
        assessment,
        precursorGateResult.tier,
        precursorBounds,
        precursorGateResult.signals,
        precursorGateResult.summary!,
        marketType  // Pass marketClass for deterministic templates
      );
      
      // Copy constrained values back
      assessment.probability = constrainedAssessment.probability;
      assessment.confidence = constrainedAssessment.confidence;
      assessment.evidenceTier = constrainedAssessment.evidenceTier;
      assessment.precursor = constrainedAssessment.precursor;
      if (constrainedAssessment.pricing) {
        assessment.pricing = constrainedAssessment.pricing;
      }
      
      // Validate constraints
      const validation = validatePrecursorConstraints(assessment);
      if (!validation.valid) {
        logger.error('[V4] Precursor constraint validation failed', {
          marketId,
          errors: validation.errors
        });
      }
    } else {
      // Add evidence tier for confirmatory assessments
      assessment.evidenceTier = precursorGateResult.tier;
    }
    // ═══════════════════════════════════════════════════════════════════════════

    // Recalculate pricing ONLY for non-precursor assessments
    // INVARIANT: T1 assessments must keep SPECULATIVE pricing
    if (assessment.evidenceTier !== 'PRECURSOR_ONLY') {
      const finalPricing = classifyPricing(assessment.probability, polymarketProb / 100);
      assessment.pricing = {
        signal: finalPricing.signal,
        explanation: finalPricing.explanation,
        isMaterialDivergence: finalPricing.isMaterialDivergence
      };
    }
    assessment._delta = (assessment.probability - polymarketProb);

    // Save to Firebase (scrub non-finite numbers to prevent Firebase rejection)
    const scrubbedAssessment = scrubNonFiniteNumbers(assessment);
    await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(scrubbedAssessment);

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

    // ═══════════════════════════════════════════════════════════════════════════
    // SHADOW STATISTICS (OBSERVATIONAL ONLY)
    // Shadow statistics are observational only. Any code that reads from shadow
    // namespaces during assessment execution is a critical bug.
    // ═══════════════════════════════════════════════════════════════════════════
    if (SHADOW_STATS_ENABLED) {
      const shadowSnapshot = buildPrecursorSnapshot(
        marketId,
        region,
        precursorGateResult.tier,
        marketType,
        precursorGateResult.signals,
        precursorBounds,
        {
          probability: assessment.probability,
          confidence: assessment.confidence,
          pricingSignal: assessment.pricing.signal
        },
        precursorGateResult.extraction?.scoring,
        assessment.precursor?.flags
      );
      
      // Add bound pressure if available
      if (shadowSnapshot.bounds && assessment.precursor?.boundPressure) {
        shadowSnapshot.bounds.boundPressure = assessment.precursor.boundPressure;
      }
      
      // Fire-and-forget - shadow stats failure must not affect response
      writePrecursorSnapshot(shadowSnapshot).catch(err => {
        logger.warn('[V4] Shadow stats write failed', { error: err.message });
      });
    }
    // ═══════════════════════════════════════════════════════════════════════════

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
      evidenceTier: assessment.evidenceTier,
      ...(assessment.precursor && { precursor: assessment.precursor }),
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

        // ═══════════════════════════════════════════════════════════════════
        // TEMPORAL VALIDITY GUARD - Skip past-dated markets
        // ═══════════════════════════════════════════════════════════════════
        const temporalCheck = checkTemporalValidity({
          question: market.question || market.title,
          endDate: market.endDate,
          id: marketId,
          slug: market.slug
        });

        if (!temporalCheck.canProceed) {
          logger.warn(`[V4 Batch] Skipping ${marketId}: ${temporalCheck.status}`);
          results.push({ 
            marketId, 
            status: 'skipped', 
            reason: 'temporal_expired',
            temporalStatus: temporalCheck.status 
          });
          continue;
        }
        // ═══════════════════════════════════════════════════════════════════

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

        // ═══════════════════════════════════════════════════════════════════
        // PRE-ASSESSMENT ABSTENTION GATE - MUST RUN BEFORE ANY LLM INVOCATION
        // ═══════════════════════════════════════════════════════════════════
        const hoursUntilResolution = marketResolutionTime 
          ? (marketResolutionTime - Date.now()) / (1000 * 60 * 60)
          : null;
        
        const abstentionCheck = checkPreAssessmentAbstention(
          marketId,
          region,
          normalizedQuestion,
          regionContext,
          hoursUntilResolution
        );
        
        if (abstentionCheck.decision === 'ABSTAIN') {
          logger.warn('[V4 Batch] PRE-ASSESSMENT ABSTENTION TRIGGERED', {
            marketId,
            region,
            abstentionCode: abstentionCheck.abstentionCode,
            reason: abstentionCheck.reason
          });
          
          results.push({
            marketId,
            status: 'abstained',
            abstentionCode: abstentionCheck.abstentionCode,
            reason: abstentionCheck.reason,
            contextStats: abstentionCheck.contextStats
          });
          continue;
        }
        // ═══════════════════════════════════════════════════════════════════

        // ═══════════════════════════════════════════════════════════════════
        // PRECURSOR EVIDENCE GATE
        // ═══════════════════════════════════════════════════════════════════
        const allArticlesForPrecursor = [
          ...(regionContext.tier1Articles || []),
          ...(regionContext.tier2Articles || []),
          ...(regionContext.tier3Articles || [])
        ];
        
        const precursorGateResult = evaluatePrecursorGate({
          marketId,
          region,
          marketQuestion: normalizedQuestion,
          marketClass: marketType,
          marketType,
          marketResolutionTime, // For CPA horizon check
          contextStats: abstentionCheck.contextStats!,
          packets: allArticlesForPrecursor.map(a => ({
            id: a.id,
            source: a.source,
            text: a.fullText || a.title,
            url: a.url,
            timestamp: a.publishedAt || undefined,
            sourceType: a.sourceType,
            reliability: a.reliability
          })),
          preAssessmentPassed: true
        });
        
        logPrecursorGateResult(marketId, region, precursorGateResult);
        
        if (!precursorGateResult.canProceed) {
          results.push({
            marketId,
            status: 'abstained',
            abstentionCode: precursorGateResult.abstentionCode,
            reason: precursorGateResult.reason,
            evidenceTier: 'NONE'
          });
          continue;
        }
        
        const precursorBounds = precursorGateResult.tier === 'PRECURSOR_ONLY'
          ? getPrecursorBounds(marketType)
          : undefined;
        // ═══════════════════════════════════════════════════════════════════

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

        // Apply precursor constraints if PRECURSOR_ONLY tier
        if (precursorGateResult.tier === 'PRECURSOR_ONLY' && precursorBounds) {
          const constrainedAssessment = enforcePrecursorConstraints(
            assessment,
            precursorGateResult.tier,
            precursorBounds,
            precursorGateResult.signals,
            precursorGateResult.summary!,
            marketType  // Pass marketClass for deterministic templates
          );
          
          assessment.probability = constrainedAssessment.probability;
          assessment.confidence = constrainedAssessment.confidence;
          assessment.evidenceTier = constrainedAssessment.evidenceTier;
          assessment.precursor = constrainedAssessment.precursor;
          // CRITICAL: Keep SPECULATIVE pricing for T1, don't overwrite
          if (constrainedAssessment.pricing) {
            assessment.pricing = constrainedAssessment.pricing;
          }
        } else {
          assessment.evidenceTier = precursorGateResult.tier;
        }

        // Recalculate pricing ONLY for non-precursor assessments
        // INVARIANT: T1 assessments must keep SPECULATIVE pricing
        if (assessment.evidenceTier !== 'PRECURSOR_ONLY') {
          const finalPricing = classifyPricing(assessment.probability, polymarketProb / 100);
          assessment.pricing = {
            signal: finalPricing.signal,
            explanation: finalPricing.explanation,
            isMaterialDivergence: finalPricing.isMaterialDivergence
          };
        }
        assessment._delta = (assessment.probability - polymarketProb);

        // Save to Firebase (scrub non-finite numbers to prevent Firebase rejection)
        const scrubbedAssessment = scrubNonFiniteNumbers(assessment);
        await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(scrubbedAssessment);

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

        // Shadow statistics (observational only)
        if (SHADOW_STATS_ENABLED) {
          const shadowSnapshot = buildPrecursorSnapshot(
            marketId,
            region,
            precursorGateResult.tier,
            marketType,
            precursorGateResult.signals,
            precursorBounds,
            {
              probability: assessment.probability,
              confidence: assessment.confidence,
              pricingSignal: assessment.pricing.signal
            },
            precursorGateResult.extraction?.scoring,
            assessment.precursor?.flags
          );
          
          if (shadowSnapshot.bounds && assessment.precursor?.boundPressure) {
            shadowSnapshot.bounds.boundPressure = assessment.precursor.boundPressure;
          }
          
          writePrecursorSnapshot(shadowSnapshot).catch(err => {
            logger.warn('[V4 Batch] Shadow stats write failed', { error: err.message });
          });
        }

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
          evidenceTier: assessment.evidenceTier,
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
