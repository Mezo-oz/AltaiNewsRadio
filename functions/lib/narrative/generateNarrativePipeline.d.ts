/**
 * NARRATIVE PIPELINE ORCHESTRATOR
 *
 * Main entry point for generating contextual narratives.
 *
 * Pipeline Steps:
 * 1. Classify market → NarrativeEventClass
 * 2. Load blueprint for event class
 * 3. Check artifact availability
 * 4. Retrieve missing/stale artifacts
 * 5. Run critic gap-check
 * 6. Generate narrative
 * 7. Validate output (forbidden language)
 * 8. Write to RTDB
 *
 * @version 1.0
 */
import { NarrativeEventClass } from './event-classifier';
import { GapCheckResult } from './critic-gap-check';
import { ContextualNarrative } from './contextual-narrator';
import { ValidationResult } from './forbidden-language-validator';
export interface PipelineInput {
    marketId: string;
    region: string;
    marketQuestion: string;
    lockedAssessment: {
        probability: number;
        direction: 'YES' | 'NO';
        confidence: 'high' | 'medium' | 'low';
    };
    observedIndicators: string[];
    notObservedIndicators: string[];
    eventClassOverride?: NarrativeEventClass;
    skipRetrieval?: boolean;
    forceRegenerate?: boolean;
}
export interface PipelineResult {
    success: boolean;
    marketId: string;
    region: string;
    eventClass: NarrativeEventClass;
    classificationConfidence: string;
    stages: {
        classification: {
            success: boolean;
            durationMs: number;
        };
        availability: {
            success: boolean;
            durationMs: number;
            available: number;
            missing: number;
        };
        retrieval: {
            success: boolean;
            durationMs: number;
            retrieved: number;
            failed: number;
        };
        gapCheck: {
            success: boolean;
            durationMs: number;
            gaps: number;
            contradictions: number;
        };
        narrator: {
            success: boolean;
            durationMs: number;
        };
        validation: {
            success: boolean;
            durationMs: number;
            violations: number;
        };
    };
    narrative?: ContextualNarrative;
    gapCheck?: GapCheckResult;
    validation?: ValidationResult;
    error?: string;
    totalDurationMs: number;
    generatedAt: string;
}
export interface AuditRecord {
    marketId: string;
    region: string;
    runId: string;
    timestamp: string;
    success: boolean;
    stages: PipelineResult['stages'];
    eventClass: NarrativeEventClass;
    artifactsUsed: string[];
    gapsIdentified: string[];
    validationIssues: number;
    /**
     * Forbidden language violations detected in narrative output.
     * Separate from missingData (which is artifacts only).
     * Contains the actual violation matches for debugging.
     */
    narrativeViolations?: string[];
    error?: string;
}
/**
 * Run the full narrative generation pipeline
 */
export declare function generateNarrativePipeline(input: PipelineInput): Promise<PipelineResult>;
/**
 * HTTP Callable function for triggering narrative generation
 */
export declare const generateNarrative: import("firebase-functions/v2/https").CallableFunction<any, Promise<PipelineResult | {
    success: boolean;
    cached: boolean;
    narrative: any;
}>, unknown>;
/**
 * Generate narratives for all markets in a region
 */
export declare function generateNarrativesForRegion(region: string, options?: {
    limit?: number;
    skipExisting?: boolean;
    skipRetrieval?: boolean;
}): Promise<{
    success: number;
    failed: number;
    skipped: number;
}>;
//# sourceMappingURL=generateNarrativePipeline.d.ts.map