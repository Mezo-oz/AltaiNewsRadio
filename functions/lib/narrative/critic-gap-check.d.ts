/**
 * CRITIC GAP CHECK
 *
 * Polyseer-inspired "critic" role that identifies:
 * 1. Missing artifacts relative to blueprint
 * 2. Contradictions between artifacts
 * 3. Expected-but-not-observed indicators
 *
 * Does NOT affect probabilities. Outputs structured JSON only.
 *
 * @version 1.0
 */
import { NarrativeEventClass } from './event-classifier';
import { BaseArtifactType } from './artifact-schemas';
import { AvailabilityCheckResult } from './artifact-availability';
export interface ArtifactGap {
    artifactType: string;
    required: boolean;
    reason: string;
    impact: 'high' | 'medium' | 'low';
    suggestion: string;
}
export interface ArtifactContradiction {
    artifact1: string;
    artifact2: string;
    claim1: string;
    claim2: string;
    resolution: string;
}
export interface MissingIndicatorFamily {
    indicatorFamily: string;
    expectedIn: string;
    observation: string;
    significance: string;
}
export interface GapCheckResult {
    marketId: string;
    eventClass: NarrativeEventClass;
    checkedAt: string;
    missingArtifacts: ArtifactGap[];
    staleArtifacts: ArtifactGap[];
    contradictions: ArtifactContradiction[];
    missingIndicatorFamilies: MissingIndicatorFamily[];
    overallCoverage: 'good' | 'partial' | 'poor';
    criticalGapsCount: number;
    narrativeGuidance: string;
}
/**
 * Analyze gaps without LLM (deterministic based on blueprint)
 */
export declare function analyzeGapsDeterministic(marketId: string, eventClass: NarrativeEventClass, availability: AvailabilityCheckResult, observedIndicators: string[]): GapCheckResult;
/**
 * Detect contradictions between artifacts using LLM
 */
export declare function detectContradictions(artifacts: Record<string, BaseArtifactType>): Promise<ArtifactContradiction[]>;
/**
 * Run full gap check including contradiction detection
 */
export declare function runFullGapCheck(marketId: string, eventClass: NarrativeEventClass, availability: AvailabilityCheckResult, artifacts: Record<string, BaseArtifactType>, observedIndicators: string[]): Promise<GapCheckResult>;
/**
 * Map domains to expected indicator families
 */
export declare function getDomainIndicatorMap(eventClass: NarrativeEventClass): Record<string, string[]>;
//# sourceMappingURL=critic-gap-check.d.ts.map