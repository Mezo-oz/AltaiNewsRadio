/**
 * Belief Layer Model Enforcement
 *
 * INVARIANT: Only Gemini Pro / Gemini 2.x may produce belief-layer outputs.
 *
 * This module enforces that:
 * 1. Probability computations can ONLY be performed by approved Gemini models
 * 2. Gemini Flash may ONLY be used for narrative/explanatory synthesis (not probability)
 * 3. OpenAI/GPT models are BLOCKED from belief-layer operations
 * 4. Any non-Gemini model used in assessment should throw or fail fast
 *
 * Model tiers:
 * - BELIEF_LAYER: Can compute probabilities (Gemini Pro, Gemini 2.0/2.5 Pro)
 * - SYNTHESIS_LAYER: Can write narratives (Gemini Flash)
 * - BLOCKED: Cannot be used for belief operations (OpenAI, GPT-*)
 *
 * @version 1.0
 */
export type ModelTier = 'BELIEF_LAYER' | 'SYNTHESIS_LAYER' | 'BLOCKED';
export interface ModelConfig {
    modelId: string;
    tier: ModelTier;
    vendor: 'google' | 'openai' | 'anthropic' | 'unknown';
    canComputeProbability: boolean;
    canSynthesizeNarrative: boolean;
    description: string;
}
/**
 * Approved models for belief-layer operations (probability computation)
 */
export declare const APPROVED_BELIEF_MODELS: ModelConfig[];
/**
 * Approved models for synthesis layer (narrative/explanation only)
 */
export declare const APPROVED_SYNTHESIS_MODELS: ModelConfig[];
/**
 * Blocked models - cannot be used for any belief operations
 */
export declare const BLOCKED_MODELS: string[];
/**
 * Get model configuration by ID
 */
export declare function getModelConfig(modelId: string): ModelConfig | null;
/**
 * Check if a model is approved for belief-layer operations
 */
export declare function isBeliefLayerModel(modelId: string): boolean;
/**
 * Check if a model is approved for synthesis operations
 */
export declare function isSynthesisLayerModel(modelId: string): boolean;
export declare class ModelEnforcementError extends Error {
    code: string;
    modelId: string;
    requestedOperation: string;
    constructor(message: string, modelId: string, operation: string);
}
/**
 * ENFORCEMENT: Require a belief-layer approved model for probability computation.
 *
 * Call this at the start of any function that computes probabilities.
 *
 * @throws ModelEnforcementError if model is not approved
 */
export declare function requireBeliefLayerModel(modelId: string, context?: string): void;
/**
 * ENFORCEMENT: Require a synthesis-capable model for narrative generation.
 *
 * Both Belief and Synthesis layer models can do synthesis.
 *
 * @throws ModelEnforcementError if model is blocked
 */
export declare function requireSynthesisCapableModel(modelId: string, context?: string): void;
/**
 * Log belief-layer model usage for audit purposes.
 * Call after successful model invocation.
 */
export declare function logBeliefLayerUsage(modelId: string, operation: string, result: {
    probability?: number;
    success: boolean;
}): void;
/**
 * MODEL USAGE INVARIANTS
 *
 * These invariants MUST be maintained throughout the codebase:
 *
 * INVARIANT 1: Probability Computation
 * - ONLY Gemini Pro or Gemini 2.x Pro models may compute probabilities
 * - Gemini Flash models may NOT compute probabilities
 * - OpenAI/GPT models are COMPLETELY BLOCKED from belief operations
 *
 * INVARIANT 2: Narrative Synthesis
 * - Gemini Flash models MAY generate narratives and explanations
 * - Gemini Pro models MAY also do synthesis (they can do everything)
 * - OpenAI/GPT models are BLOCKED even for synthesis
 *
 * INVARIANT 3: Legacy Assessment Paths
 * - The legacy assessments.ts OpenAI/GPT-4o path is DEPRECATED
 * - It should throw ModelEnforcementError if invoked
 * - All assessments should route through deep-assessment-v4.ts (Gemini)
 *
 * ENFORCEMENT POINTS:
 * 1. generateDeepAssessmentInternal() in assessments.ts - DEPRECATED
 * 2. runPhase1Assessment() in deep-assessment-v4.ts - Uses Gemini
 * 3. runBLUFAssessment() in gemini-client.ts - Uses Gemini Pro
 * 4. runRedTeamChallenge() in gemini-client.ts - Uses Gemini Flash (synthesis only)
 */
export declare const MODEL_INVARIANTS: {
    readonly BELIEF_LAYER_MODELS: readonly ["gemini-2.5-pro", "gemini-2.0-pro", "gemini-pro", "gemini-1.5-pro"];
    readonly SYNTHESIS_ONLY_MODELS: readonly ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-flash", "gemini-1.5-flash"];
    readonly BLOCKED_VENDORS: readonly ["openai"];
    readonly BLOCKED_PATTERNS: readonly ["gpt-", "davinci", "curie", "babbage", "ada"];
};
//# sourceMappingURL=belief-layer-model-enforcement.d.ts.map