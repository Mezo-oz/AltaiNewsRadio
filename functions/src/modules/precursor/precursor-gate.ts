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

import { logger } from 'firebase-functions';
import {
  EvidenceTier,
  EvidenceTierResult,
  PrecursorSignal,
  PrecursorSummary,
  PrecursorSignalType,
  SignalDirection,
  SignalStrength,
  CONTEXTUAL_AGGREGATION_RULES,
  calculateEvidenceMass,
  EvidenceMassResult,
  EVIDENCE_MASS_RULES
} from './types';
import { extractPrecursorSignals, ExtractionResult } from './extract-precursor-signals';
import { getPrecursorBounds } from './precursor-bounds';

// ============================================================
// GATE INPUT
// ============================================================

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

// ============================================================
// GATE RESULT
// ============================================================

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

// ============================================================
// SIGNAL AGGREGATION
// ============================================================

/**
 * Compute summary from signals.
 */
function computeSummary(signals: PrecursorSignal[]): PrecursorSummary {
  if (signals.length === 0) {
    return {
      netDirection: 'NEUTRAL',
      netStrength: 'NONE',
      confidence: 'low',
      signalCount: 0,
      countByType: {},
      avgCredibility: 0
    };
  }
  
  // Count by type
  const countByType: Partial<Record<string, number>> = {};
  for (const signal of signals) {
    countByType[signal.type] = (countByType[signal.type] || 0) + 1;
  }
  
  // Calculate direction score (UP = +1, DOWN = -1, weighted by strength)
  const strengthWeight: Record<SignalStrength, number> = {
    STRONG: 3,
    MODERATE: 2,
    WEAK: 1
  };
  
  let directionScore = 0;
  let totalWeight = 0;
  let totalCredibility = 0;
  
  for (const signal of signals) {
    const weight = strengthWeight[signal.strength] * signal.credibility;
    const dirValue = signal.direction === 'UP' ? 1 : -1;
    directionScore += dirValue * weight;
    totalWeight += weight;
    totalCredibility += signal.credibility;
  }
  
  // Determine net direction
  let netDirection: SignalDirection | 'NEUTRAL';
  if (Math.abs(directionScore) < 0.5) {
    netDirection = 'NEUTRAL';
  } else {
    netDirection = directionScore > 0 ? 'UP' : 'DOWN';
  }
  
  // Determine net strength based on total weight
  let netStrength: SignalStrength | 'NONE';
  if (totalWeight >= 5) {
    netStrength = 'STRONG';
  } else if (totalWeight >= 2) {
    netStrength = 'MODERATE';
  } else if (totalWeight > 0) {
    netStrength = 'WEAK';
  } else {
    netStrength = 'NONE';
  }
  
  return {
    netDirection,
    netStrength,
    confidence: 'low', // INVARIANT: Always low for precursor
    signalCount: signals.length,
    countByType,
    avgCredibility: totalCredibility / signals.length
  };
}

// ============================================================
// MAIN GATE FUNCTION
// ============================================================

/**
 * Evaluate evidence tier for a market.
 * 
 * MUST run after pre-assessment abstention check.
 * If pre-assessment already failed, this should not run.
 * 
 * @param input - Gate input with packets and context
 * @returns PrecursorGateResult with tier and signals
 */
export function evaluatePrecursorGate(input: PrecursorGateInput): PrecursorGateResult {
  const {
    marketId,
    region,
    marketQuestion,
    marketClass,
    marketType,
    marketResolutionTime,
    contextStats,
    packets,
    preAssessmentPassed
  } = input;
  
  logger.info('[PrecursorGate] Evaluating evidence tier', {
    marketId,
    region,
    marketClass,
    packetCount: packets.length,
    preAssessmentPassed
  });
  
  // If pre-assessment failed, don't run this gate
  if (!preAssessmentPassed) {
    logger.warn('[PrecursorGate] Skipping - pre-assessment not passed');
    return {
      canProceed: false,
      tier: 'NONE',
      reason: 'Pre-assessment abstention check failed',
      abstentionCode: 'PRE_ASSESSMENT_FAILED',
      signals: []
    };
  }
  
  // If no packets, tier is NONE
  if (!packets || packets.length === 0) {
    logger.warn('[PrecursorGate] NONE - no packets to analyze', { marketId });
    return {
      canProceed: false,
      tier: 'NONE',
      reason: 'No packets available for evidence tier analysis',
      abstentionCode: 'NO_PACKETS',
      signals: []
    };
  }
  
  // Extract precursor signals
  const extraction = extractPrecursorSignals({
    region,
    marketId,
    marketQuestion,
    marketClass,
    marketType,
    packets
  });
  
  let { signals, evidenceTierCandidate, confirmatoryMatches } = extraction;
  
  // ═══════════════════════════════════════════════════════════════════════════
  // CONTEXTUAL PRECURSOR AGGREGATION (CPA)
  // For long-horizon structural markets, aggregate weak contextual signals
  // into a single STRUCTURAL_DIPLOMATIC_CONTEXT derived signal.
  // 
  // This does NOT predict peace. It acknowledges that peace is being attempted.
  // ═══════════════════════════════════════════════════════════════════════════
  
  const hasConfirmatoryEvidence = confirmatoryMatches.length > 0;
  
  const cpaResult = attemptContextualAggregation(
    signals,
    marketClass || inferMarketClassFromQuestion(marketQuestion),
    marketResolutionTime,
    hasConfirmatoryEvidence
  );
  
  if (cpaResult.derivedSignal) {
    // Add derived signal to signals array
    signals = [...signals, cpaResult.derivedSignal];
    
    // If we were NONE and CPA produced a signal, upgrade to PRECURSOR_ONLY candidate
    // But ONLY if CPA is not the only signal (CPA cannot exist alone)
    if (evidenceTierCandidate === 'NONE' && signals.length > 1) {
      evidenceTierCandidate = 'PRECURSOR_ONLY';
      
      logger.info('[PrecursorGate] CPA upgraded tier candidate', {
        marketId,
        contributingTypes: cpaResult.derivedSignal.contributingTypes,
        totalSignals: signals.length
      });
    }
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // EVIDENCE MASS GATING (Replaces signal-count based gating)
  // Quality-weighted evaluation: EvidenceMass = Σ(weight × reliability × strength × recency × diversity)
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Calculate evidence mass for all signals
  const evidenceMass = calculateEvidenceMass(signals, true); // baseRateExists=true for now
  
  logger.info('[PrecursorGate] Evidence mass calculated', {
    marketId,
    totalMass: evidenceMass.totalMass.toFixed(3),
    threshold: evidenceMass.threshold,
    meetsThreshold: evidenceMass.meetsThreshold,
    upMass: evidenceMass.upMass.toFixed(3),
    downMass: evidenceMass.downMass.toFixed(3),
    netDirection: evidenceMass.netDirection,
    distinctSources: evidenceMass.distinctSources,
    assessmentMode: evidenceMass.assessmentMode
  });
  
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Determine final tier using evidence mass
  let tier: EvidenceTier;
  let reason: string;
  let canProceed: boolean;
  let abstentionCode: string | undefined;
  
  switch (evidenceTierCandidate) {
    case 'CONFIRMATORY':
      // Confirmatory evidence always proceeds (overrides precursor constraints)
      tier = 'CONFIRMATORY';
      reason = `Confirmatory evidence found: ${confirmatoryMatches.slice(0, 3).join(', ')}`;
      canProceed = true;
      logger.info('[PrecursorGate] CONFIRMATORY tier', {
        marketId,
        confirmatoryMatches: confirmatoryMatches.length,
        evidenceMass: evidenceMass.totalMass.toFixed(3)
      });
      break;
      
    case 'PRECURSOR_ONLY':
      // ════════════════════════════════════════════════════════════════════════
      // EVIDENCE MASS GATING: Replace simple signal count with quality weighting
      // If evidence mass meets threshold → proceed to deep assessment
      // If below threshold → fallback (handled by caller)
      // ════════════════════════════════════════════════════════════════════════
      if (evidenceMass.meetsThreshold) {
        tier = 'PRECURSOR_ONLY';
        reason = `Evidence mass ${evidenceMass.totalMass.toFixed(2)} meets threshold ${evidenceMass.threshold}`;
        canProceed = true;
        
        logger.info('[PrecursorGate] PRECURSOR_ONLY tier (evidence mass OK)', {
          marketId,
          evidenceMass: evidenceMass.totalMass.toFixed(3),
          threshold: evidenceMass.threshold,
          signalCount: signals.length,
          distinctSources: evidenceMass.distinctSources,
          topSignalTypes: signals.slice(0, 3).map(s => s.type),
          hasDerivedSignal: signals.some(s => s.derived)
        });
      } else {
        // Below threshold - caller will handle fallback
        tier = 'NONE';
        reason = `Evidence mass ${evidenceMass.totalMass.toFixed(2)} below threshold ${evidenceMass.threshold}`;
        canProceed = false;
        abstentionCode = 'INSUFFICIENT_EVIDENCE_MASS';
        
        logger.info('[PrecursorGate] Evidence mass below threshold - fallback candidate', {
          marketId,
          evidenceMass: evidenceMass.totalMass.toFixed(3),
          threshold: evidenceMass.threshold,
          signalCount: signals.length,
          assessmentMode: evidenceMass.assessmentMode
        });
      }
      break;
      
    case 'NONE':
    default:
      tier = 'NONE';
      reason = 'No relevant precursor or confirmatory signals found';
      canProceed = false;
      abstentionCode = 'NO_RELEVANT_SIGNALS';
      
      logger.warn('[PrecursorGate] NONE tier - no signals', { 
        marketId,
        evidenceMass: evidenceMass.totalMass.toFixed(3)
      });
      break;
  }
  
  // Compute summary if we have signals
  const summary = signals.length > 0 ? computeSummary(signals) : undefined;
  
  return {
    canProceed,
    tier,
    reason,
    abstentionCode,
    signals,
    summary,
    extraction,
    evidenceMass  // Include for audit/debug
  };
}

// ============================================================
// CONTEXTUAL PRECURSOR AGGREGATION (CPA)
// ============================================================

interface CPAResult {
  eligible: boolean;
  reason: string;
  derivedSignal?: PrecursorSignal;
}

/**
 * Attempt to create a STRUCTURAL_DIPLOMATIC_CONTEXT derived signal.
 * 
 * INVARIANTS:
 * - Strength is ALWAYS WEAK
 * - Cannot exist alone
 * - Cannot be the deciding signal for tier upgrade (checked by caller)
 * - Cannot override explicit precursor signals
 * - Only applies to long-horizon structural markets
 * - MUST NOT fire if confirmatory evidence exists
 */
function attemptContextualAggregation(
  existingSignals: PrecursorSignal[],
  marketClass: string,
  marketResolutionTime?: number | null,
  hasConfirmatoryEvidence?: boolean
): CPAResult {
  const CPA = CONTEXTUAL_AGGREGATION_RULES;
  
  // ════════════════════════════════════════════════════════════════════════
  // EXPLICIT BLOCK: If confirmatory evidence exists, CPA must not fire
  // This avoids double-counting and keeps tiers clean
  // ════════════════════════════════════════════════════════════════════════
  if (hasConfirmatoryEvidence) {
    return {
      eligible: false,
      reason: 'CPA blocked: confirmatory evidence exists'
    };
  }
  
  // Check market class eligibility
  if (!CPA.ELIGIBLE_MARKET_CLASSES.includes(marketClass as any)) {
    return {
      eligible: false,
      reason: `Market class ${marketClass} not eligible for CPA`
    };
  }
  
  // ════════════════════════════════════════════════════════════════════════
  // EXPLICIT HORIZON CHECK: Must be ≥6 months (180 days = 4320 hours)
  // Deterministic calculation prevents ambiguity for "long-ish" markets
  // ════════════════════════════════════════════════════════════════════════
  const MIN_HORIZON_HOURS = CPA.MIN_HORIZON_MONTHS * 30 * 24; // 4320 hours for 6 months
  
  if (marketResolutionTime) {
    const now = Date.now();
    const hoursUntilResolution = (marketResolutionTime - now) / (1000 * 60 * 60);
    const isLongHorizon = hoursUntilResolution >= MIN_HORIZON_HOURS;
    
    if (!isLongHorizon) {
      return {
        eligible: false,
        reason: `Market horizon ${(hoursUntilResolution / 24 / 30).toFixed(1)} months < ${CPA.MIN_HORIZON_MONTHS} month minimum (${hoursUntilResolution.toFixed(0)}h < ${MIN_HORIZON_HOURS}h)`
      };
    }
  }
  
  // Find signals within recency window that can contribute to CPA
  const now = Date.now();
  const recencyCutoff = now - CPA.RECENCY_WINDOW_HOURS * 60 * 60 * 1000;
  
  const contributingSignals = existingSignals.filter(s => {
    // Must be a contributing signal type
    if (!CPA.CONTRIBUTING_SIGNAL_TYPES.includes(s.type as any)) {
      return false;
    }
    // Must be within recency window
    if (s.timestamp && s.timestamp < recencyCutoff) {
      return false;
    }
    return true;
  });
  
  // Check minimum distinct contributing types
  const distinctTypes = new Set(contributingSignals.map(s => s.type));
  if (distinctTypes.size < CPA.MIN_DISTINCT_TYPES) {
    return {
      eligible: false,
      reason: `Only ${distinctTypes.size} distinct contributing types (need ${CPA.MIN_DISTINCT_TYPES})`
    };
  }
  
  // Check minimum distinct sources
  const allSources = new Set<string>();
  for (const signal of contributingSignals) {
    for (const sourceId of signal.sourceIds) {
      allSources.add(sourceId);
    }
  }
  
  if (allSources.size < CPA.MIN_DISTINCT_SOURCES) {
    return {
      eligible: false,
      reason: `Only ${allSources.size} distinct sources (need ${CPA.MIN_DISTINCT_SOURCES})`
    };
  }
  
  // Determine direction based on contributing signals
  let upCount = 0;
  let downCount = 0;
  for (const signal of contributingSignals) {
    if (signal.direction === 'UP') upCount++;
    else downCount++;
  }
  
  // UP if aggregation implies negotiation viability
  // DOWN if aggregation implies negotiation exhaustion
  const direction: SignalDirection = upCount >= downCount ? 'UP' : 'DOWN';
  
  // Create derived signal
  const derivedSignal: PrecursorSignal = {
    type: 'STRUCTURAL_DIPLOMATIC_CONTEXT',
    direction,
    strength: CPA.FIXED_STRENGTH,  // ALWAYS WEAK
    credibility: CPA.DERIVED_CREDIBILITY,
    timestamp: now,
    sourceIds: Array.from(allSources),
    excerpt: `Derived from ${distinctTypes.size} contributing signal types across ${allSources.size} sources`,
    tags: ['derived', 'contextual_aggregation'],
    derived: true,
    derivation: 'contextual_aggregation',
    contributingTypes: Array.from(distinctTypes) as PrecursorSignalType[]
  };
  
  logger.info('[PrecursorGate] CPA signal created', {
    direction,
    contributingTypes: Array.from(distinctTypes),
    sourceCount: allSources.size,
    strength: CPA.FIXED_STRENGTH
  });
  
  return {
    eligible: true,
    reason: 'Contextual aggregation criteria met',
    derivedSignal
  };
}

/**
 * Infer market class from question text (fallback).
 */
function inferMarketClassFromQuestion(question: string): string {
  const q = question.toLowerCase();
  
  if (q.includes('ceasefire') || q.includes('peace') || q.includes('truce') ||
      q.includes('armistice')) {
    return 'ceasefire';
  }
  
  if (q.includes('negotiate') || q.includes('talks') || q.includes('agreement')) {
    return 'peace_process';
  }
  
  return 'other';
}

// ============================================================
// AUDIT LOGGING
// ============================================================

/**
 * Log precursor gate result for audit trail.
 */
export function logPrecursorGateResult(
  marketId: string,
  region: string,
  result: PrecursorGateResult
): void {
  logger.info('[PrecursorGate] AUDIT LOG', {
    marketId,
    region,
    tier: result.tier,
    canProceed: result.canProceed,
    reason: result.reason,
    abstentionCode: result.abstentionCode,
    signalCount: result.signals.length,
    summary: result.summary,
    topSignals: result.signals.slice(0, 3).map(s => ({
      type: s.type,
      direction: s.direction,
      strength: s.strength,
      credibility: s.credibility
    }))
  });
}

// ============================================================
// INTEGRATION HELPERS
// ============================================================

/**
 * Check if assessment should use precursor bounds.
 */
export function shouldUsePrecursorBounds(tier: EvidenceTier): boolean {
  return tier === 'PRECURSOR_ONLY';
}

/**
 * Get abstention response for NONE tier.
 */
export function createPrecursorAbstentionResponse(
  marketId: string,
  region: string,
  result: PrecursorGateResult
): {
  success: false;
  status: 'ABSTAINED';
  marketId: string;
  region: string;
  abstentionCode: string;
  reason: string;
  evidenceTier: 'NONE';
  _note: string;
} {
  return {
    success: false,
    status: 'ABSTAINED',
    marketId,
    region,
    abstentionCode: result.abstentionCode || 'NO_RELEVANT_SIGNALS',
    reason: result.reason,
    evidenceTier: 'NONE',
    _note: 'Assessment blocked at precursor gate due to insufficient evidence signals'
  };
}

// ============================================================
// EXPORTS
// ============================================================

export { computeSummary };
