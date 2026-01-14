/**
 * PROBE MODE - Type Definitions
 *
 * v1.2 - Added NoveltyAdvisory support
 */

import { NoveltyAdvisory } from '../novelty';

export interface ProbeInput {
  marketId: string;
  question: string;
  timeHorizon: string;
  endDate?: string;
  baseRatePrior: number;           // 0-100, e.g., 12 means 12%
  baseRateRationale: string;       // Why this base rate?
  evidencePacket: EvidenceItem[];
  marketProbability?: number;      // Polymarket price for comparison (0-100)

  /**
   * ADVISORY ONLY — Probe may ignore this entirely.
   *
   * Novelty percentile relative to recent OSINT baseline.
   * Only populated if OSINT_NOVELTY_ADVISORY_ENABLED=true.
   *
   * - Does NOT modify probabilities
   * - Does NOT override base rates
   * - Does NOT force decisions
   */
  noveltyAdvisory?: NoveltyAdvisory;
}

export interface EvidenceItem {
  id: string;
  timestamp: string;
  sourceType: 'osint' | 'official' | 'media' | 'social' | 'expert';
  reliabilityTier: 1 | 2 | 3;      // 1 = highest
  relevance: 'direct' | 'indirect' | 'contextual';
  summary: string;                  // Max 300 chars enforced
}

export interface ProbeOutput {
  marketId: string;
  baseRate: number;
  delta: number;

  /**
   * NOT a canonical probability. This is base + delta for gating decisions only.
   * Do NOT persist or display to users as "the assessment."
   */
  probeProbability: number;

  probeConfidence: 'very_low' | 'low' | 'moderate' | 'high';

  evidenceEvaluations: {
    id: string;
    direction: 'up' | 'down' | 'neutral';
    justification: string;
  }[];
  deltaRationale: string;
  caveats: string[];

  // Audit flags
  flags: ProbeFlags;

  // Metadata
  _probeVersion: string;
  _tokenEstimate: number;
  _runTimeMs: number;

  /**
   * Attached novelty advisory for transparency.
   * Only present if feature was enabled and baseline was sufficient.
   */
  _noveltyAdvisory?: NoveltyAdvisory;
}

export interface ProbeFlags {
  largeDeviation: boolean;         // |delta| > 7
  marketDisagreement: boolean;     // |final - market| > 20pp
  lowConfidence: boolean;          // confidence is very_low or low
  noAdjustment: boolean;           // delta === 0
  baseRateOverridden: boolean;     // delta != 0 but no evidence evaluations (hallucinated reasoning)
}

export interface ProbeDecision {
  shouldRunFullAssessment: boolean;
  reason: string;
  flags: ProbeFlags;
}

export interface BaseRate {
  rate: number;           // 0-100
  rationale: string;
  sources: string[];
  lastUpdated: string;
}
