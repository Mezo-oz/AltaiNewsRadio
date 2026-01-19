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
import { DerivedOsintSignal } from '../osint-synthesis';
export interface IswContext {
    available: boolean;
    summary: string | null;
    direction: 'escalation' | 'de-escalation' | 'stable' | 'uncertain';
    publishDate: string | null;
    ageHours: number;
    isStale: boolean;
}
export interface ReconciliationResult {
    agreement: 'confirming' | 'contradicting' | 'orthogonal' | 'insufficient';
    confidenceModifier: number;
    triggerDA: boolean;
    notes: string[];
    synthesizedContext: string;
}
/**
 * Reconcile ISW (tier-1) with derived OSINT signals (tier-2).
 *
 * Returns confidence modifier and synthesis for prompt.
 */
export declare function reconcileEvidence(isw: IswContext, signals: DerivedOsintSignal[], marketType?: 'tactical' | 'strategic'): ReconciliationResult;
/**
 * Apply confidence modifier and bound result.
 */
export declare function applyConfidenceModifier(baseConfidence: 'low' | 'medium' | 'high', modifier: number): 'low' | 'medium' | 'high';
//# sourceMappingURL=reconciliation.d.ts.map