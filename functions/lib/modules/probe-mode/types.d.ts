/**
 * PROBE MODE - Type Definitions
 *
 * v1.3 - Added SourceDiversityAdvisory support
 */
import { NoveltyAdvisory } from '../novelty';
import { SourceDiversityAdvisory } from '../source-diversity';
export interface ProbeInput {
    marketId: string;
    question: string;
    timeHorizon: string;
    endDate?: string;
    baseRatePrior: number;
    baseRateRationale: string;
    evidencePacket: EvidenceItem[];
    marketProbability?: number;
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
    /**
     * ADVISORY ONLY — Source diversity (channel independence).
     *
     * Measures how many independent channels are reporting.
     * Only populated if OSINT_SOURCE_DIVERSITY_ADVISORY_ENABLED=true.
     *
     * IMPORTANT: Multiple independent sources can all be wrong.
     * Independence ≠ correctness.
     *
     * - Does NOT modify probabilities
     * - Does NOT override base rates
     * - Does NOT infer credibility
     */
    sourceDiversityAdvisory?: SourceDiversityAdvisory;
}
export interface EvidenceItem {
    id: string;
    timestamp: string;
    sourceType: 'osint' | 'official' | 'media' | 'social' | 'expert';
    reliabilityTier: 1 | 2 | 3;
    relevance: 'direct' | 'indirect' | 'contextual';
    summary: string;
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
    flags: ProbeFlags;
    _probeVersion: string;
    _tokenEstimate: number;
    _runTimeMs: number;
    /**
     * Attached novelty advisory for transparency.
     * Only present if feature was enabled and baseline was sufficient.
     */
    _noveltyAdvisory?: NoveltyAdvisory;
    /**
     * Attached source diversity advisory for transparency.
     * Only present if feature was enabled and baseline was sufficient.
     */
    _sourceDiversityAdvisory?: SourceDiversityAdvisory;
}
export interface ProbeFlags {
    largeDeviation: boolean;
    marketDisagreement: boolean;
    lowConfidence: boolean;
    noAdjustment: boolean;
    baseRateOverridden: boolean;
}
export interface ProbeDecision {
    shouldRunFullAssessment: boolean;
    reason: string;
    flags: ProbeFlags;
}
export interface BaseRate {
    rate: number;
    rationale: string;
    sources: string[];
    lastUpdated: string;
}
//# sourceMappingURL=types.d.ts.map