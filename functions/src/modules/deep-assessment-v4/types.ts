/**
 * DEEP ASSESSMENT V4 - TYPES
 * 
 * Type definitions for the two-phase intelligence architecture.
 * 
 * @version 4.4
 */

import type { PricingSignal } from '../pricing';
import type { EvidenceTier, PrecursorBlock } from '../precursor';

// ═══════════════════════════════════════════════════════════════════════════════
// MARKET & ASSESSMENT TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export type MarketType = 
  | 'POLITICAL_LEADERSHIP' 
  | 'DIPLOMATIC' 
  | 'MILITARY_ACTION' 
  | 'ALLIANCE_MEMBERSHIP'
  | 'CEASEFIRE'
  | 'TERRITORIAL'
  | 'GENERAL';

export type AssessmentType = 
  | 'STRUCTURAL_PRIOR_DOMINANT' 
  | 'EVIDENCE_DRIVEN' 
  | 'MIXED';

// ═══════════════════════════════════════════════════════════════════════════════
// PHASE RESULTS
// ═══════════════════════════════════════════════════════════════════════════════

export interface Phase1Result {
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

export interface Phase2Result {
  bluf: string;
  baselineContext: string;
  currentIndicators: string;
  whatWouldChange: string;
  keyUncertainties: string;
  fullBrief: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROOF & AUDIT
// ═══════════════════════════════════════════════════════════════════════════════

export interface AssessmentProof {
  hash: string;
  method: 'sha256' | 'sha256-opentimestamps';
  status: 'pending' | 'verified' | 'failed';
  createdAt: number;
  otsProofRef?: string;
}

export interface EpistemicsBlock {
  originalProbability?: number;
  guardrailsApplied?: boolean;
  abstained?: boolean;
  abstentionReason?: string;
}

export interface TemporalBlock {
  decayApplied?: boolean;
  originalProbability?: number;
  decayedProbability?: number;
  daysRemaining?: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// V4 ASSESSMENT OUTPUT
// ═══════════════════════════════════════════════════════════════════════════════

export interface V4Assessment {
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
  _v4Audit: V4AuditBlock;
  // V1.1 OSINT audit
  _osintAudit?: OsintAuditBlock;
  // Post-processing fields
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
  // Evidence tier fields
  evidenceTier?: EvidenceTier;
  precursor?: PrecursorBlock;
  // Fallback fields
  fallbackUsed?: boolean;
  fallbackReason?: string;
}

// V1.1 OSINT Audit Block
export interface OsintAuditBlock {
  derivedSignalsCount: number;
  daTriggered: boolean;
  confidenceBefore: 'low' | 'medium' | 'high';
  confidenceAfter: 'low' | 'medium' | 'high';
  evidenceAgreement: 'confirming' | 'contradicting' | 'orthogonal' | 'insufficient';
  reconciliationNotes: string[];
}

export interface V4AuditBlock {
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
}

// ═══════════════════════════════════════════════════════════════════════════════
// ABSTENTION
// ═══════════════════════════════════════════════════════════════════════════════

export interface AbstentionResult {
  shouldAbstain: boolean;
  reason: string;
  details: Record<string, any>;
}

export interface EvidenceQualityMetrics {
  totalSources: number;
  knownSources: number;
  unknownSources: number;
  kineticIndicators: number;
  recentSources: number;
  oldSources: number;
}
