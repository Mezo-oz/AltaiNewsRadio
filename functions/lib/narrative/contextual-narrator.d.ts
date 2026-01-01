/**
 * CONTEXTUAL NARRATOR
 *
 * LLM-based narrator that writes contextual background for assessments.
 *
 * HARD CONSTRAINTS (NON-NEGOTIABLE):
 * ❌ No probability language
 * ❌ No new evidence introduction
 * ❌ No indicator reinterpretation
 * ❌ No implied belief direction
 * ✅ Surface missing data explicitly
 * ✅ Use only provided artifacts
 * ✅ Return structured JSON
 *
 * @version 1.0
 */
import { NarrativeEventClass } from './event-classifier';
import { BaseArtifactType, MissingArtifactType } from './artifact-schemas';
export interface NarratorInput {
    marketId: string;
    marketQuestion: string;
    region: string;
    eventClass: NarrativeEventClass;
    lockedProbability: number;
    dominantOutcome: 'YES' | 'NO';
    confidence: 'high' | 'medium' | 'low';
    indicators: {
        observed: string[];
        notObserved: string[];
    };
    availableArtifacts: Record<string, BaseArtifactType>;
    missingArtifacts: MissingArtifactType[];
}
export interface ContextualNarrative {
    bluf: string;
    deepAssessment: {
        whereHaveWeSeenThisBefore: string;
        whatsHappeningNow: string;
        whyDoTheseIndicatorsMatter: string;
        thingsThatCouldAlterThisAssessment: string;
        whatWereWatching: string;
    };
    /**
     * Assessment Summary — LOCKED VALUES FROM UPSTREAM
     *
     * These values are copied directly from the input assessment.
     * The narrator MUST NOT justify, explain, or argue these values.
     * They are provided input, not narrator output.
     */
    assessmentSummary: {
        direction: 'YES' | 'NO';
        probability: number;
        confidence: 'high' | 'medium' | 'low';
    };
    /**
     * Artifacts used to generate this narrative
     * Format: "{artifactType}:{scope}:{id}:{date}"
     * e.g., "oil_prices:global:2025-01-01", "leader_rhetoric:ukraine:abc123:2025-01-01"
     *
     * Used for:
     * - Audit trail ("what facts were used")
     * - UI display ("Sources: Oil prices (EIA), Treaty text (UN)")
     * - Debugging when narratives seem off
     */
    artifactsUsed: string[];
    missingData: string[];
    generatedAt: string;
    eventClass: NarrativeEventClass;
    blueprintUsed: string;
}
export interface NarratorResult {
    success: boolean;
    narrative?: ContextualNarrative;
    error?: string;
    validationIssues?: string[];
    generationTimeMs: number;
}
/**
 * Generate contextual narrative for an assessment
 */
export declare function generateContextualNarrative(input: NarratorInput): Promise<NarratorResult>;
/**
 * Store generated narrative
 */
export declare function storeNarrative(region: string, marketId: string, narrative: ContextualNarrative): Promise<void>;
/**
 * Get stored narrative
 */
export declare function getNarrative(region: string, marketId: string): Promise<ContextualNarrative | null>;
/**
 * Full narrative generation pipeline
 */
export declare function generateNarrativePipeline(marketId: string, marketQuestion: string, region: string, assessment: {
    probability: number;
    dominantOutcome: 'YES' | 'NO';
    confidence: 'high' | 'medium' | 'low';
    keyDrivers?: string[];
    keyRisks?: string[];
}, eventClass: NarrativeEventClass, availableArtifacts: Record<string, BaseArtifactType>, missingArtifacts: MissingArtifactType[]): Promise<NarratorResult>;
//# sourceMappingURL=contextual-narrator.d.ts.map