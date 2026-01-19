/**
 * ISW + OSINT RECONCILIATION — V1.1 Evidence Synthesis
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * Determines how tier-1 (ISW) and tier-2 (derived OSINT) evidence interact.
 * 
 * Rules:
 *   - ISW does NOT auto-override OSINT
 *   - Agreement → confidence may increase
 *   - Contradiction → confidence decreases + trigger DA
 *   - Stale ISW + fresh OSINT → OSINT may lead cautiously
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import { DerivedOsintSignal, SignalDirection } from '../osint-synthesis';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface IswContext {
  available: boolean;
  summary: string | null;
  direction: 'escalation' | 'de-escalation' | 'stable' | 'uncertain';
  publishDate: string | null;
  ageHours: number;
  isStale: boolean;  // Tactical: >72h, Strategic: >7d
}

export interface ReconciliationResult {
  agreement: 'confirming' | 'contradicting' | 'orthogonal' | 'insufficient';
  confidenceModifier: number;  // -0.3 to +0.2
  triggerDA: boolean;
  notes: string[];
  synthesizedContext: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN EXPORT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Reconcile ISW (tier-1) with derived OSINT signals (tier-2).
 * 
 * Returns confidence modifier and synthesis for prompt.
 */
export function reconcileEvidence(
  isw: IswContext,
  signals: DerivedOsintSignal[],
  marketType: 'tactical' | 'strategic' = 'tactical'
): ReconciliationResult {
  const notes: string[] = [];
  
  // ═══════════════════════════════════════════════════════════════════════════
  // CASE 1: Neither ISW nor OSINT available
  // ═══════════════════════════════════════════════════════════════════════════
  if (!isw.available && signals.length === 0) {
    return {
      agreement: 'insufficient',
      confidenceModifier: -0.3,
      triggerDA: false,
      notes: ['No tier-1 or convergent OSINT evidence available'],
      synthesizedContext: 'Assessment based on limited evidence. No recent tier-1 analysis or convergent OSINT signals.'
    };
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // CASE 2: OSINT only (no ISW)
  // ═══════════════════════════════════════════════════════════════════════════
  if (!isw.available && signals.length > 0) {
    notes.push('No tier-1 analysis available; relying on OSINT signals');
    return {
      agreement: 'orthogonal',
      confidenceModifier: -0.1,
      triggerDA: false,
      notes,
      synthesizedContext: formatOsintOnly(signals)
    };
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // CASE 3: ISW only (no OSINT)
  // ═══════════════════════════════════════════════════════════════════════════
  if (isw.available && signals.length === 0) {
    if (isw.isStale) {
      notes.push(`ISW analysis is stale (${Math.round(isw.ageHours)}h old)`);
      return {
        agreement: 'orthogonal',
        confidenceModifier: -0.15,
        triggerDA: false,
        notes,
        synthesizedContext: formatIswOnly(isw, true)
      };
    }
    
    return {
      agreement: 'orthogonal',
      confidenceModifier: 0,
      triggerDA: false,
      notes: ['Assessment based on tier-1 analysis only'],
      synthesizedContext: formatIswOnly(isw, false)
    };
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // CASE 4: Both ISW and OSINT available — check agreement
  // ═══════════════════════════════════════════════════════════════════════════
  const osintDirection = getOsintConsensus(signals);
  const agreementType = checkAgreement(isw.direction, osintDirection);
  
  // CASE 4a: CONFIRMING
  if (agreementType === 'confirming') {
    notes.push('Tier-1 (ISW) and OSINT signals are directionally aligned');
    return {
      agreement: 'confirming',
      confidenceModifier: +0.2,
      triggerDA: false,
      notes,
      synthesizedContext: formatConfirming(isw, signals)
    };
  }
  
  // CASE 4b: CONTRADICTING
  if (agreementType === 'contradicting') {
    notes.push('Tier-1 (ISW) and OSINT signals point in opposite directions');
    notes.push('Confidence reduced; Devil\'s Advocate triggered');
    return {
      agreement: 'contradicting',
      confidenceModifier: -0.25,
      triggerDA: true,
      notes,
      synthesizedContext: formatContradicting(isw, signals)
    };
  }
  
  // CASE 4c: ORTHOGONAL (stale ISW + fresh OSINT)
  if (isw.isStale) {
    notes.push('ISW is stale; fresh OSINT may lead cautiously');
    return {
      agreement: 'orthogonal',
      confidenceModifier: -0.1,
      triggerDA: true,
      notes,
      synthesizedContext: formatStaleWithOsint(isw, signals)
    };
  }
  
  // CASE 4d: ORTHOGONAL (different aspects)
  return {
    agreement: 'orthogonal',
    confidenceModifier: 0,
    triggerDA: false,
    notes: ['Evidence streams cover different aspects'],
    synthesizedContext: formatOrthogonal(isw, signals)
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

function getOsintConsensus(signals: DerivedOsintSignal[]): SignalDirection {
  if (signals.length === 0) return 'uncertainty';
  
  // Weight by confidence
  const weights: Record<SignalDirection, number> = {
    'escalation': 0, 'de-escalation': 0, 'negotiation_prep': 0,
    'mobilization': 0, 'stalemate': 0, 'uncertainty': 0
  };
  
  for (const s of signals) {
    weights[s.direction] += s.confidence === 'medium' ? 2 : 1;
  }
  
  let max = 0;
  let result: SignalDirection = 'uncertainty';
  for (const [dir, w] of Object.entries(weights)) {
    if (w > max) { max = w; result = dir as SignalDirection; }
  }
  
  return result;
}

function checkAgreement(
  iswDir: string,
  osintDir: SignalDirection
): 'confirming' | 'contradicting' | 'orthogonal' {
  if (osintDir === 'uncertainty' || osintDir === 'stalemate') return 'orthogonal';
  if (iswDir === 'uncertain' || iswDir === 'stable') return 'orthogonal';
  
  const iswUp = iswDir === 'escalation';
  const iswDown = iswDir === 'de-escalation';
  
  const osintUp = osintDir === 'escalation' || osintDir === 'mobilization';
  const osintDown = osintDir === 'de-escalation' || osintDir === 'negotiation_prep';
  
  if ((iswUp && osintUp) || (iswDown && osintDown)) return 'confirming';
  if ((iswUp && osintDown) || (iswDown && osintUp)) return 'contradicting';
  
  return 'orthogonal';
}

// ═══════════════════════════════════════════════════════════════════════════════
// FORMATTERS
// ═══════════════════════════════════════════════════════════════════════════════

function formatOsintOnly(signals: DerivedOsintSignal[]): string {
  const primary = signals[0];
  return `No recent tier-1 analysis. Derived OSINT: ${primary.implication} (${primary.confidence} confidence). ` +
         `Caution: ISW confirmation unavailable.`;
}

function formatIswOnly(isw: IswContext, stale: boolean): string {
  const staleNote = stale ? ` [STALE: ${Math.round(isw.ageHours)}h]` : '';
  return `ISW${staleNote}: ${isw.summary || 'Analysis available'}. No convergent OSINT signals detected.`;
}

function formatConfirming(isw: IswContext, signals: DerivedOsintSignal[]): string {
  return `ISW and OSINT aligned: Both indicate ${signals[0].direction}. ` +
         `Confidence increased due to tier-1/tier-2 convergence.`;
}

function formatContradicting(isw: IswContext, signals: DerivedOsintSignal[]): string {
  return `Evidence conflict: ISW indicates ${isw.direction}, OSINT suggests ${signals[0].direction}. ` +
         `Uncertainty increased.`;
}

function formatStaleWithOsint(isw: IswContext, signals: DerivedOsintSignal[]): string {
  return `ISW is ${Math.round(isw.ageHours)}h old. Fresh OSINT: ${signals[0].implication}. ` +
         `Situation may have evolved since last tier-1 assessment.`;
}

function formatOrthogonal(isw: IswContext, signals: DerivedOsintSignal[]): string {
  return `ISW: ${isw.summary || isw.direction}. OSINT: ${signals[0].implication}`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIDENCE LOGIC
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Apply confidence modifier and bound result.
 */
export function applyConfidenceModifier(
  baseConfidence: 'low' | 'medium' | 'high',
  modifier: number
): 'low' | 'medium' | 'high' {
  const values = { low: 0, medium: 1, high: 2 };
  const labels: ('low' | 'medium' | 'high')[] = ['low', 'medium', 'high'];
  
  const baseValue = values[baseConfidence];
  const newValue = Math.max(0, Math.min(2, Math.round(baseValue + modifier * 2)));
  
  return labels[newValue];
}
