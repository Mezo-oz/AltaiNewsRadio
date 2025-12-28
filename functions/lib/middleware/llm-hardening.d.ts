/**
 * LLM Hardening
 *
 * Prompt injection protection and structured output enforcement.
 *
 * Principles:
 * 1. Treat ALL external text as untrusted
 * 2. Never let sources override system instructions
 * 3. Force structured JSON output with schema validation
 * 4. Separate math (deterministic) from narrative (LLM)
 * 5. No secrets in prompts
 * 6. Weight evidence by source reliability tier
 */
import { z } from 'zod';
import { LLMAssessmentResponseSchema } from './validation';
/**
 * Reliability weights by tier
 * Higher = more trusted, more context space, more LLM attention
 */
export declare const RELIABILITY_WEIGHTS: {
    readonly tier1: {
        readonly weight: 1;
        readonly trustLevel: "HIGH";
        readonly maxContextShare: 0.5;
        readonly description: "Primary analysis sources (ISW, CSIS, RUSI) and established wire services";
    };
    readonly tier2: {
        readonly weight: 0.7;
        readonly trustLevel: "MEDIUM";
        readonly maxContextShare: 0.35;
        readonly description: "Reputable regional sources, quality Telegram channels";
    };
    readonly tier3: {
        readonly weight: 0.4;
        readonly trustLevel: "LOW";
        readonly maxContextShare: 0.15;
        readonly description: "Unverified sources, confirmation only";
    };
    readonly unknown: {
        readonly weight: 0.2;
        readonly trustLevel: "VERY_LOW";
        readonly maxContextShare: 0.05;
        readonly description: "Unknown or unclassified sources";
    };
};
/**
 * Get weight for a reliability tier
 */
export declare function getReliabilityWeight(tier: string): number;
/**
 * Get trust level label for a tier
 */
export declare function getTrustLevel(tier: string): string;
/**
 * Calculate weighted average reliability from evidence array
 */
export declare function calculateWeightedReliability(evidence: Array<{
    reliability: string;
    text: string;
}>): number;
/**
 * Sort and prioritize evidence by reliability
 * Tier1 sources come first and get more context space
 */
export declare function prioritizeEvidence(evidence: Array<{
    source: string;
    text: string;
    reliability: string;
}>, maxTotalLength?: number): Array<{
    source: string;
    text: string;
    reliability: string;
    weight: number;
    trustLevel: string;
}>;
/**
 * Sanitize retrieved text before including in LLM context
 *
 * This neutralizes common prompt injection patterns.
 * CRITICAL: Still wrap in fences - this is defense in depth.
 */
export declare function sanitizeRetrievedText(text: string): string;
/**
 * Wrap untrusted text in clearly labeled fence with trust level
 */
export declare function fenceUntrustedText(text: string, sourceLabel: string, trustLevel?: string): string;
/**
 * Build secure assessment prompt with reliability weighting
 *
 * Structure:
 * 1. System instructions (NEVER overridden)
 * 2. Reliability guidance (how to weight sources)
 * 3. Output schema (structured JSON required)
 * 4. Market question
 * 5. Evidence (sorted by reliability, clearly labeled as UNTRUSTED)
 */
export declare function buildAssessmentPrompt(marketQuestion: string, evidence: Array<{
    source: string;
    text: string;
    reliability: string;
}>, deterministicProbability: number): string;
/**
 * Build secure newsletter prompt with reliability indicators
 */
export declare function buildNewsletterPrompt(articles: Array<{
    source: string;
    title: string;
    text: string;
    reliability?: string;
}>): string;
/**
 * Parse and validate LLM assessment response
 * Enforces probability bounds
 */
export declare function parseAssessmentResponse(rawResponse: string, deterministicProbability: number): z.infer<typeof LLMAssessmentResponseSchema> | null;
/**
 * Calculate deterministic base probability
 *
 * This is the "math" part - no LLM involved.
 * Based purely on quantifiable factors.
 * Now includes weighted reliability from evidence.
 */
export declare function calculateDeterministicProbability(factors: {
    marketOdds?: number;
    historicalBaseRate?: number;
    evidenceCount: number;
    avgSourceReliability: number;
    recencyScore: number;
    tier1Count?: number;
    tier2Count?: number;
}): number;
/**
 * Combine deterministic and LLM probabilities
 *
 * LLM can adjust within bounds, but cannot override deterministic base.
 */
export declare function combineProbabilities(deterministic: number, llmSuggested: number): {
    final: number;
    llmDelta: number;
    bounded: boolean;
};
/**
 * Log LLM call without exposing secrets
 */
export declare function logLLMCall(params: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    latencyMs: number;
    success: boolean;
    error?: string;
}): void;
//# sourceMappingURL=llm-hardening.d.ts.map