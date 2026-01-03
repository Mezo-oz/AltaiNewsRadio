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

import { logger } from 'firebase-functions';

// Type import only - matches ./pricing.ts
type PricingSignal = 'FAIR' | 'UNDERPRICED' | 'OVERPRICED' | 'NO_SIGNAL';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export type EpistemicEventClass =
  | 'GREAT_POWER_WAR'
  | 'NUCLEAR_USE'
  | 'NATO_ARTICLE_5'
  | 'REGIME_COLLAPSE_NUCLEAR_STATE'
  | 'MAJOR_TERRITORIAL_CAPTURE'
  | 'CEASEFIRE_AGREEMENT'
  | 'LEADERSHIP_CHANGE_AUTOCRAT'
  | 'DEFAULT_GEOPOLITICS';

export type EpistemicGateDecision = 'ASSESS' | 'DOWNGRADE' | 'ABSTAIN';

export interface EpistemicPriors {
  baseRatePrior: number;
  softCap: number;
  hardCap: number;
  minEvidence: { minSources: number; minPackets24h: number };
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
  timeRemainingHours: number | null;  // null when no resolution time specified; NEVER Infinity/NaN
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

// ═══════════════════════════════════════════════════════════════════════════════
// PRIORS CONFIGURATION
// ═══════════════════════════════════════════════════════════════════════════════

export const EPISTEMIC_PRIORS: Record<EpistemicEventClass, EpistemicPriors> = {
  GREAT_POWER_WAR: {
    baseRatePrior: 0.08, softCap: 0.35, hardCap: 0.55,
    minEvidence: { minSources: 3, minPackets24h: 15 },
    facts: [
      "Direct wars between nuclear-armed great powers are historically rare.",
      "Nuclear deterrence and alliance risk aversion strongly constrain escalation.",
      "Most crises terminate without direct interstate war."
    ],
    terminalIndicators: [
      "Direct kinetic engagement between NATO and Russian forces",
      "Formal declaration of war OR Article 5 invocation"
    ]
  },
  NUCLEAR_USE: {
    baseRatePrior: 0.02, softCap: 0.15, hardCap: 0.30,
    minEvidence: { minSources: 5, minPackets24h: 20 },
    facts: [
      "Nuclear weapons have not been used in conflict since 1945.",
      "Taboo against nuclear use is deeply institutionalized."
    ],
    terminalIndicators: [
      "Confirmed nuclear detonation in conflict zone",
      "Verified launch of nuclear-armed delivery system"
    ]
  },
  NATO_ARTICLE_5: {
    baseRatePrior: 0.05, softCap: 0.25, hardCap: 0.45,
    minEvidence: { minSources: 3, minPackets24h: 10 },
    facts: ["Article 5 has been invoked only once in NATO history (9/11)."],
    terminalIndicators: ["Official NATO statement invoking Article 5"]
  },
  REGIME_COLLAPSE_NUCLEAR_STATE: {
    baseRatePrior: 0.03, softCap: 0.20, hardCap: 0.40,
    minEvidence: { minSources: 4, minPackets24h: 12 },
    facts: ["Nuclear-armed regimes have strong survival incentives and resources."],
    terminalIndicators: ["Military forces actively fighting government forces in capital", "Top leadership confirmed fled or captured"]
  },
  MAJOR_TERRITORIAL_CAPTURE: {
    baseRatePrior: 0.15, softCap: 0.50, hardCap: 0.75,
    minEvidence: { minSources: 2, minPackets24h: 8 },
    facts: ["Major territorial changes require sustained military capability."],
    terminalIndicators: ["Confirmed military control of target city/region"]
  },
  CEASEFIRE_AGREEMENT: {
    baseRatePrior: 0.25, softCap: 0.70, hardCap: 0.85,
    minEvidence: { minSources: 2, minPackets24h: 5 },
    facts: ["Ceasefires require both parties to see benefit in pausing."],
    terminalIndicators: ["Official announcement of ceasefire by both parties"]
  },
  LEADERSHIP_CHANGE_AUTOCRAT: {
    baseRatePrior: 0.05, softCap: 0.25, hardCap: 0.45,
    minEvidence: { minSources: 3, minPackets24h: 10 },
    facts: ["Personalist autocrats typically have 95%+ annual survival rates."],
    terminalIndicators: ["Confirmed death or incapacitation of leader", "Military forces publicly breaking with leader"]
  },
  DEFAULT_GEOPOLITICS: {
    baseRatePrior: 0.30, softCap: 0.80, hardCap: 0.95,
    minEvidence: { minSources: 1, minPackets24h: 3 },
    facts: ["Geopolitical events have wide variance in probability."],
    terminalIndicators: []
  }
};

export const HIGH_IMPACT_EVENT_CLASSES: EpistemicEventClass[] = [
  'GREAT_POWER_WAR', 'NUCLEAR_USE', 'NATO_ARTICLE_5', 'REGIME_COLLAPSE_NUCLEAR_STATE'
];

// ═══════════════════════════════════════════════════════════════════════════════
// TEMPORAL DECAY CONFIGURATION
// ═══════════════════════════════════════════════════════════════════════════════

export const DECAY_EXPONENT_BY_CLASS: Record<string, number> = {
  CEASEFIRE_AGREEMENT: 2.0,
  MAJOR_TERRITORIAL_CAPTURE: 1.5,
  REGIME_COLLAPSE_NUCLEAR_STATE: 1.8,
  LEADERSHIP_CHANGE_AUTOCRAT: 1.8,
  GREAT_POWER_WAR: 1.2,
  NUCLEAR_USE: 1.3,
  NATO_ARTICLE_5: 1.3,
  DEFAULT_GEOPOLITICS: 1.0
};

// Near-expiry hard override thresholds (hours)
export const NEAR_EXPIRY_THRESHOLD_HOURS: Record<string, number> = {
  CEASEFIRE_AGREEMENT: 48,
  MAJOR_TERRITORIAL_CAPTURE: 24,
  REGIME_COLLAPSE_NUCLEAR_STATE: 24,
  LEADERSHIP_CHANGE_AUTOCRAT: 24,
  GREAT_POWER_WAR: 12,
  NUCLEAR_USE: 12,
  NATO_ARTICLE_5: 12,
  DEFAULT_GEOPOLITICS: 6
};

// Late indicator recovery
const INDICATOR_THRESHOLD = 3;
const INDICATOR_FLOOR = 0.15;

// ═══════════════════════════════════════════════════════════════════════════════
// EVENT CLASSIFICATION
// ═══════════════════════════════════════════════════════════════════════════════

export function classifyEventClass(question: string): EpistemicEventClass {
  const q = question.toLowerCase();

  if ((q.includes('nuclear') && (q.includes('use') || q.includes('weapon') || q.includes('strike') || q.includes('attack'))) &&
      !q.includes('nuclear deal') && !q.includes('nuclear agreement') && !q.includes('nuclear program')) {
    return 'NUCLEAR_USE';
  }
  if (q.includes('article 5') || q.includes('article five') || (q.includes('nato') && q.includes('invoke'))) {
    return 'NATO_ARTICLE_5';
  }
  if ((q.includes('nato') && (q.includes('russia') || q.includes('russian')) &&
      (q.includes('war') || q.includes('conflict') || q.includes('clash') || q.includes('military'))) ||
      (q.includes('world war')) ||
      ((q.includes('us ') || q.includes('united states') || q.includes('america')) && q.includes('china') &&
       (q.includes('war') || q.includes('military conflict')))) {
    return 'GREAT_POWER_WAR';
  }
  if ((q.includes('putin') || q.includes('xi jinping') || q.includes('kim jong') || q.includes('khamenei')) &&
      (q.includes('power') || q.includes('ousted') || q.includes('removed') || q.includes('overthrow') || q.includes('coup'))) {
    return 'REGIME_COLLAPSE_NUCLEAR_STATE';
  }
  if (q.includes('coup') || q.includes('overthrow') ||
      ((q.includes('leader') || q.includes('president') || q.includes('dictator')) &&
       (q.includes('removed') || q.includes('ousted') || q.includes('fall')))) {
    return 'LEADERSHIP_CHANGE_AUTOCRAT';
  }
  if (q.includes('capture') || q.includes('fall of') || q.includes('seize') || q.includes('annex') ||
      (q.includes('taiwan') && q.includes('invade'))) {
    return 'MAJOR_TERRITORIAL_CAPTURE';
  }
  if (q.includes('ceasefire') || q.includes('cease-fire') || q.includes('truce') || 
      q.includes('armistice') || q.includes('peace deal') || q.includes('peace agreement')) {
    return 'CEASEFIRE_AGREEMENT';
  }
  return 'DEFAULT_GEOPOLITICS';
}

// ═══════════════════════════════════════════════════════════════════════════════
// EVIDENCE GATING
// ═══════════════════════════════════════════════════════════════════════════════

export function computeEpistemicStats(packets: Array<{ source?: string; timestamp?: number }>): {
  packetsLast24h: number; uniqueSources: number; totalPackets: number; hasRecentIntel: boolean;
} {
  const now = Date.now();
  const oneDayAgo = now - 24 * 60 * 60 * 1000;
  const sixHoursAgo = now - 6 * 60 * 60 * 1000;
  const sources = new Set<string>();
  let packetsLast24h = 0;
  let hasRecentIntel = false;

  for (const p of packets) {
    if (p.source) sources.add(p.source.toLowerCase());
    if (p.timestamp && p.timestamp > oneDayAgo) packetsLast24h++;
    if (p.timestamp && p.timestamp > sixHoursAgo) hasRecentIntel = true;
  }
  return { packetsLast24h, uniqueSources: sources.size, totalPackets: packets.length, hasRecentIntel };
}

export function evaluateEpistemicGate(
  eventClass: EpistemicEventClass,
  stats: { packetsLast24h: number; uniqueSources: number; hasRecentIntel: boolean },
  minEvidence: { minSources: number; minPackets24h: number }
): { decision: EpistemicGateDecision; reason: string; evidenceScore: number } {
  const isHighImpact = HIGH_IMPACT_EVENT_CLASSES.includes(eventClass);
  const sourceScore = Math.min(100, (stats.uniqueSources / minEvidence.minSources) * 100);
  const packetScore = Math.min(100, (stats.packetsLast24h / minEvidence.minPackets24h) * 100);
  const evidenceScore = Math.min(100, (sourceScore + packetScore) / 2 + (stats.hasRecentIntel ? 10 : 0));

  if (isHighImpact) {
    if (evidenceScore >= 80) return { decision: 'ASSESS', reason: `Sufficient evidence (score: ${evidenceScore.toFixed(0)})`, evidenceScore };
    if (evidenceScore >= 50) return { decision: 'DOWNGRADE', reason: `Borderline evidence (score: ${evidenceScore.toFixed(0)})`, evidenceScore };
    return { decision: 'ABSTAIN', reason: `Insufficient evidence for ${eventClass} (score: ${evidenceScore.toFixed(0)})`, evidenceScore };
  } else {
    if (evidenceScore >= 50) return { decision: 'ASSESS', reason: `Sufficient evidence (score: ${evidenceScore.toFixed(0)})`, evidenceScore };
    if (evidenceScore >= 25) return { decision: 'DOWNGRADE', reason: `Limited evidence (score: ${evidenceScore.toFixed(0)})`, evidenceScore };
    return { decision: 'ABSTAIN', reason: `Very limited evidence (score: ${evidenceScore.toFixed(0)})`, evidenceScore };
  }
}

export function hasTerminalIndicatorPresent(question: string, indicators: string[]): boolean {
  const q = question.toLowerCase();
  for (const indicator of indicators) {
    const words = indicator.toLowerCase().split(' ').filter(w => w.length > 3);
    const matchCount = words.filter(word => q.includes(word)).length;
    if (matchCount >= Math.ceil(words.length / 2)) return true;
  }
  return false;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROBABILITY PROJECTION
// ═══════════════════════════════════════════════════════════════════════════════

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

export function projectEpistemicProbability(
  rawProbYes: number,
  polymarketProb: number | null,
  eventClass: EpistemicEventClass,
  priors: EpistemicPriors,
  terminalPresent: boolean,
  gateDecision: EpistemicGateDecision
): ProjectionBreakdown {
  
  const breakdown: ProjectionBreakdown = {
    rawProb: rawProbYes,
    afterBaseRateBlend: rawProbYes,
    afterPolymarketBlend: rawProbYes,
    softCap: priors.softCap,
    hardCap: priors.hardCap,
    final: rawProbYes,
    capApplied: false,
    blendApplied: false,
    terminalOverride: terminalPresent,
    conservative: false,
    explanation: ''
  };
  
  if (gateDecision === 'ABSTAIN') {
    breakdown.explanation = `ABSTAIN: Insufficient evidence for ${eventClass}`;
    return breakdown;
  }

  const isHighImpact = HIGH_IMPACT_EVENT_CLASSES.includes(eventClass);
  let prob = rawProbYes;
  const parts: string[] = [];

  // STEP 1: Base-rate blending for high-impact events
  if (isHighImpact && !terminalPresent) {
    const blended = prob * 0.75 + priors.baseRatePrior * 0.25;
    if (Math.abs(blended - prob) > 0.01) {
      parts.push(`Base-rate blend: ${(prob * 100).toFixed(0)}% → ${(blended * 100).toFixed(0)}%`);
      prob = blended;
      breakdown.blendApplied = true;
    }
  }
  breakdown.afterBaseRateBlend = prob;

  // STEP 2: Polymarket anchor
  if (polymarketProb !== null && polymarketProb > 0) {
    const divergence = Math.abs(prob - polymarketProb);
    if (divergence > 0.30 && prob > polymarketProb) {
      const anchored = prob * 0.85 + polymarketProb * 0.15;
      parts.push(`Polymarket anchor: ${(prob * 100).toFixed(0)}% → ${(anchored * 100).toFixed(0)}%`);
      prob = anchored;
      breakdown.blendApplied = true;
    }
  }
  breakdown.afterPolymarketBlend = prob;

  // STEP 3: AUTHORITATIVE CAP ENFORCEMENT
  const effectiveCap = terminalPresent === true ? priors.hardCap : priors.softCap;
  
  if (prob > effectiveCap) {
    parts.push(`Cap applied: ${(prob * 100).toFixed(0)}% → ${(effectiveCap * 100).toFixed(0)}% (${terminalPresent ? 'hard' : 'soft'}Cap)`);
    prob = effectiveCap;
    breakdown.capApplied = true;
    breakdown.conservative = true;
  }
  
  // INVARIANT CHECK
  if (!terminalPresent && prob > priors.softCap) {
    logger.error(`[EpistemicGuardrails] INVARIANT VIOLATION: prob=${prob} > softCap=${priors.softCap}`);
    prob = priors.softCap;
    breakdown.capApplied = true;
    breakdown.conservative = true;
  }

  breakdown.final = prob;
  breakdown.explanation = parts.length > 0 ? parts.join('. ') : 'No adjustments applied';
  
  return breakdown;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIDENCE ADJUSTMENT
// ═══════════════════════════════════════════════════════════════════════════════

export function adjustEpistemicConfidence(
  original: 'high' | 'medium' | 'low',
  gateDecision: EpistemicGateDecision,
  capApplied: boolean,
  blendApplied: boolean
): 'high' | 'medium' | 'low' {
  const needsDowngrade = gateDecision === 'DOWNGRADE' || capApplied || blendApplied;
  
  if (needsDowngrade) {
    if (original === 'high') return 'medium';
    return 'low';
  }
  
  return original;
}

// ═══════════════════════════════════════════════════════════════════════════════
// TEMPORAL PROBABILITY DECAY
// ═══════════════════════════════════════════════════════════════════════════════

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

export function applyTemporalDecay(input: TemporalDecayInput): TemporalDecayResult {
  const { baseProbYes, marketStartTime, marketResolutionTime, now, eventClass, recentIndicatorCount } = input;
  
  // If no resolution time, no decay - use null for timeRemainingHours (NEVER Infinity)
  if (!marketResolutionTime) {
    return {
      decayedProbYes: baseProbYes,
      temporal: {
        timeRemainingHours: null,  // Firebase-safe: null instead of Infinity
        timeFraction: 1.0,
        decayExponent: 1.0,
        baseProb: baseProbYes,
        finalProb: baseProbYes,
        nearExpiryOverride: false,
        reason: 'No market resolution time specified'
      },
      nearExpiryOverride: false
    };
  }
  
  // Compute time fraction with defensive guards
  const startTime = marketStartTime || (marketResolutionTime - 30 * 24 * 60 * 60 * 1000); // Default 30 days
  const t_total = marketResolutionTime - startTime;
  const t_remaining = Math.max(marketResolutionTime - now, 0);
  const timeFrac = Math.min(t_remaining / t_total, 1);
  
  // DEFENSIVE: Compute timeRemainingHours safely (NEVER Infinity/NaN)
  let timeRemainingHours: number | null = null;
  if (Number.isFinite(t_remaining)) {
    const hours = t_remaining / (1000 * 60 * 60);
    if (Number.isFinite(hours)) {
      timeRemainingHours = Math.max(0, hours);
    }
  }
  
  // Get decay exponent for this event class
  const decayExponent = DECAY_EXPONENT_BY_CLASS[eventClass] || DECAY_EXPONENT_BY_CLASS.DEFAULT_GEOPOLITICS;
  
  // Check near-expiry hard override (only if we have a valid timeRemainingHours)
  const nearExpiryThreshold = NEAR_EXPIRY_THRESHOLD_HOURS[eventClass] || 6;
  const nearExpiryOverride = timeRemainingHours !== null && 
                             timeRemainingHours < nearExpiryThreshold && 
                             baseProbYes < 0.85;
  
  if (nearExpiryOverride) {
    logger.warn(
      `[TemporalDecay] NEAR_EXPIRY_OVERRIDE: eventClass=${eventClass} timeRemaining=${timeRemainingHours!.toFixed(1)}h < ${nearExpiryThreshold}h`
    );
    
    return {
      decayedProbYes: 0,
      temporal: {
        timeRemainingHours,
        timeFraction: timeFrac,
        decayExponent,
        baseProb: baseProbYes,
        finalProb: 0,
        nearExpiryOverride: true,
        reason: `Near-expiry override: ${timeRemainingHours!.toFixed(1)}h remaining < ${nearExpiryThreshold}h threshold`
      },
      nearExpiryOverride: true
    };
  }
  
  // Apply monotonic decay: prob * timeFrac^exponent
  let decayedProbYes = baseProbYes * Math.pow(timeFrac, decayExponent);
  
  // Late indicator floor (safe recovery)
  if (recentIndicatorCount >= INDICATOR_THRESHOLD) {
    decayedProbYes = Math.max(decayedProbYes, INDICATOR_FLOOR);
  }
  
  // Never increase probability
  decayedProbYes = Math.min(decayedProbYes, baseProbYes);
  
  const reason = timeFrac < 1.0 
    ? `Probability decayed due to time passage (${(timeFrac * 100).toFixed(1)}% time remaining)`
    : 'No decay applied (full time remaining)';
  
  return {
    decayedProbYes,
    temporal: {
      timeRemainingHours,
      timeFraction: timeFrac,
      decayExponent,
      baseProb: baseProbYes,
      finalProb: decayedProbYes,
      nearExpiryOverride: false,
      reason
    },
    nearExpiryOverride: false
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN GUARDRAILS WRAPPER
// ═══════════════════════════════════════════════════════════════════════════════

export interface GuardrailsInput {
  assessment: any; // V4Assessment
  marketQuestion: string;
  marketId: string;
  polymarketProb: number | null;
  intelPackets: Array<{ source?: string; timestamp?: number }>;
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

export function applyEpistemicGuardrails(input: GuardrailsInput): GuardrailsOutput & { [key: string]: any } {
  const { 
    assessment, 
    marketQuestion, 
    marketId, 
    polymarketProb, 
    intelPackets,
    marketStartTime,
    marketResolutionTime
  } = input;

  // 1. Classify event
  const eventClass = classifyEventClass(marketQuestion);
  const priors = EPISTEMIC_PRIORS[eventClass];
  
  // 2. Check terminal indicators
  const terminalPresent = hasTerminalIndicatorPresent(marketQuestion, priors.terminalIndicators);
  
  // 3. Evaluate evidence gate
  const stats = computeEpistemicStats(intelPackets);
  const gate = evaluateEpistemicGate(eventClass, stats, priors.minEvidence);

  // 4. Project probability
  const rawProbYes = assessment.probability / 100;
  const projection = projectEpistemicProbability(rawProbYes, polymarketProb, eventClass, priors, terminalPresent, gate.decision);

  // ═══════════════════════════════════════════════════════════════════════════
  // HANDLE ABSTAIN
  // ═══════════════════════════════════════════════════════════════════════════
  if (gate.decision === 'ABSTAIN') {
    logger.warn(
      `[EpistemicGuardrails FINAL] marketId=${marketId} class=${eventClass} raw=${Math.round(rawProbYes*100)} final=ABSTAIN softCap=${Math.round(priors.softCap*100)} terminal=${terminalPresent} decision=ABSTAIN`
    );
    
    const abstainBluf = `[ABSTAIN] Insufficient evidence to issue a reliable forecast for this high-impact event at this time.`;
    
    return {
      ...assessment,
      probability: 0,
      confidence: 'low',
      bluf: abstainBluf,
      dominantOutcome: 'NO',
      pricing: {
        signal: 'NO_SIGNAL' as PricingSignal,
        explanation: 'Assessment abstained due to insufficient evidence',
        isMaterialDivergence: false
      },
      epistemics: {
        eventClass,
        gate: { 
          decision: gate.decision, 
          reason: gate.reason, 
          evidenceScore: gate.evidenceScore,
          minSources: priors.minEvidence.minSources,
          sourcesObserved: stats.uniqueSources,
          packets24hObserved: stats.packetsLast24h
        },
        projection: {
          rawProb: projection.rawProb,
          afterBaseRateBlend: projection.afterBaseRateBlend,
          afterPolymarketBlend: projection.afterPolymarketBlend,
          softCap: projection.softCap,
          hardCap: projection.hardCap,
          final: 0,
          capApplied: false,
          blendApplied: false,
          terminalOverride: false,
          conservative: true,
          explanation: 'ABSTAIN: Forecast suppressed due to insufficient evidence'
        },
        facts: priors.facts
      },
      _originalProbability: assessment.probability,
      _guardrailsApplied: true,
      _internalMechanismAssessment: {
        probabilityClaim: Math.round(rawProbYes * 100),
        bluf: assessment.bluf,
        reasoning: assessment.reasoning,
        reasoningVersion: 'v4-two-phase'
      }
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // APPLY TEMPORAL DECAY (runs after epistemic guardrails)
  // ═══════════════════════════════════════════════════════════════════════════
  const temporalInput: TemporalDecayInput = {
    baseProbYes: projection.final,
    marketStartTime: marketStartTime || null,
    marketResolutionTime: marketResolutionTime || null,
    now: Date.now(),
    eventClass,
    recentIndicatorCount: stats.packetsLast24h >= 5 ? stats.packetsLast24h : 0
  };
  
  const temporalResult = applyTemporalDecay(temporalInput);
  const temporalDecayApplied = temporalResult.decayedProbYes !== projection.final;

  // ═══════════════════════════════════════════════════════════════════════════
  // FINAL AUTHORITATIVE VALUES
  // ═══════════════════════════════════════════════════════════════════════════
  const finalProbability = Math.round(temporalResult.decayedProbYes * 100);
  const finalConfidence = temporalResult.nearExpiryOverride 
    ? 'high' 
    : adjustEpistemicConfidence(assessment.confidence, gate.decision, projection.capApplied, projection.blendApplied);
  const finalDominantOutcome: 'YES' | 'NO' = finalProbability >= 50 ? 'YES' : 'NO';

  // BLUF prefix
  let finalBluf = assessment.bluf;
  if (temporalResult.nearExpiryOverride) {
    finalBluf = `[NEAR-EXPIRY] Market resolution imminent with no confirming indicators. ` + assessment.bluf;
  } else if (projection.capApplied || projection.blendApplied) {
    finalBluf = `[Probability capped based on ${eventClass} historical base-rate constraints] ` + assessment.bluf;
  }

  const guardrailsApplied = projection.capApplied || projection.blendApplied || gate.decision !== 'ASSESS' || temporalDecayApplied;

  // MANDATORY PROOF LOG
  logger.warn(
    `[EpistemicGuardrails FINAL] marketId=${marketId} class=${eventClass} raw=${Math.round(rawProbYes*100)} final=${finalProbability} softCap=${Math.round(priors.softCap*100)} terminal=${terminalPresent} decision=${projection.capApplied ? 'CAP_APPLIED' : projection.blendApplied ? 'BLEND_APPLIED' : gate.decision}`
  );

  if (temporalDecayApplied) {
    logger.warn(
      `[TemporalDecay] marketId=${marketId} class=${eventClass} base=${Math.round(projection.final*100)} final=${finalProbability} timeFrac=${temporalResult.temporal.timeFraction.toFixed(4)}`
    );
  }

  return {
    ...assessment,
    probability: finalProbability,
    confidence: finalConfidence,
    bluf: finalBluf,
    dominantOutcome: finalDominantOutcome,
    epistemics: {
      eventClass,
      gate: { 
        decision: gate.decision, 
        reason: gate.reason, 
        evidenceScore: gate.evidenceScore,
        minSources: priors.minEvidence.minSources,
        sourcesObserved: stats.uniqueSources,
        packets24hObserved: stats.packetsLast24h
      },
      projection: {
        rawProb: projection.rawProb,
        afterBaseRateBlend: projection.afterBaseRateBlend,
        afterPolymarketBlend: projection.afterPolymarketBlend,
        softCap: projection.softCap,
        hardCap: projection.hardCap,
        final: projection.final,
        capApplied: projection.capApplied,
        blendApplied: projection.blendApplied,
        terminalOverride: projection.terminalOverride,
        conservative: projection.conservative,
        explanation: projection.explanation
      },
      facts: priors.facts
    },
    temporal: temporalResult.temporal,
    _originalProbability: assessment.probability,
    _guardrailsApplied: guardrailsApplied,
    _temporalDecayApplied: temporalDecayApplied
  };
}
