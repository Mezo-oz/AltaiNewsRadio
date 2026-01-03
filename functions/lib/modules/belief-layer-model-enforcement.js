"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.MODEL_INVARIANTS = exports.ModelEnforcementError = exports.BLOCKED_MODELS = exports.APPROVED_SYNTHESIS_MODELS = exports.APPROVED_BELIEF_MODELS = void 0;
exports.getModelConfig = getModelConfig;
exports.isBeliefLayerModel = isBeliefLayerModel;
exports.isSynthesisLayerModel = isSynthesisLayerModel;
exports.requireBeliefLayerModel = requireBeliefLayerModel;
exports.requireSynthesisCapableModel = requireSynthesisCapableModel;
exports.logBeliefLayerUsage = logBeliefLayerUsage;
const firebase_functions_1 = require("firebase-functions");
/**
 * Approved models for belief-layer operations (probability computation)
 */
exports.APPROVED_BELIEF_MODELS = [
    {
        modelId: 'gemini-2.5-pro',
        tier: 'BELIEF_LAYER',
        vendor: 'google',
        canComputeProbability: true,
        canSynthesizeNarrative: true,
        description: 'Gemini 2.5 Pro - Primary belief model'
    },
    {
        modelId: 'gemini-2.0-pro',
        tier: 'BELIEF_LAYER',
        vendor: 'google',
        canComputeProbability: true,
        canSynthesizeNarrative: true,
        description: 'Gemini 2.0 Pro - Belief model'
    },
    {
        modelId: 'gemini-pro',
        tier: 'BELIEF_LAYER',
        vendor: 'google',
        canComputeProbability: true,
        canSynthesizeNarrative: true,
        description: 'Gemini Pro - Legacy belief model'
    },
    {
        modelId: 'gemini-1.5-pro',
        tier: 'BELIEF_LAYER',
        vendor: 'google',
        canComputeProbability: true,
        canSynthesizeNarrative: true,
        description: 'Gemini 1.5 Pro - Belief model'
    }
];
/**
 * Approved models for synthesis layer (narrative/explanation only)
 */
exports.APPROVED_SYNTHESIS_MODELS = [
    {
        modelId: 'gemini-2.5-flash',
        tier: 'SYNTHESIS_LAYER',
        vendor: 'google',
        canComputeProbability: false,
        canSynthesizeNarrative: true,
        description: 'Gemini 2.5 Flash - Narrative synthesis only'
    },
    {
        modelId: 'gemini-2.0-flash',
        tier: 'SYNTHESIS_LAYER',
        vendor: 'google',
        canComputeProbability: false,
        canSynthesizeNarrative: true,
        description: 'Gemini 2.0 Flash - Narrative synthesis only'
    },
    {
        modelId: 'gemini-flash',
        tier: 'SYNTHESIS_LAYER',
        vendor: 'google',
        canComputeProbability: false,
        canSynthesizeNarrative: true,
        description: 'Gemini Flash - Narrative synthesis only'
    },
    {
        modelId: 'gemini-1.5-flash',
        tier: 'SYNTHESIS_LAYER',
        vendor: 'google',
        canComputeProbability: false,
        canSynthesizeNarrative: true,
        description: 'Gemini 1.5 Flash - Narrative synthesis only'
    }
];
/**
 * Blocked models - cannot be used for any belief operations
 */
exports.BLOCKED_MODELS = [
    'gpt-4',
    'gpt-4o',
    'gpt-4-turbo',
    'gpt-4o-mini',
    'gpt-3.5-turbo',
    'gpt-3.5',
    'text-davinci',
    'davinci',
    'curie',
    'babbage',
    'ada',
    // Any OpenAI model pattern
];
// Combined lookup
const ALL_MODELS = [...exports.APPROVED_BELIEF_MODELS, ...exports.APPROVED_SYNTHESIS_MODELS];
// ============================================================
// MODEL VALIDATION FUNCTIONS
// ============================================================
/**
 * Check if a model ID matches any blocked pattern
 */
function isBlockedModel(modelId) {
    const normalized = modelId.toLowerCase();
    // Check explicit blocks
    if (exports.BLOCKED_MODELS.some(blocked => normalized.includes(blocked.toLowerCase()))) {
        return true;
    }
    // Block any OpenAI/GPT pattern
    if (normalized.includes('gpt') || normalized.includes('openai') || normalized.includes('davinci')) {
        return true;
    }
    return false;
}
/**
 * Get model configuration by ID
 */
function getModelConfig(modelId) {
    const normalized = modelId.toLowerCase();
    return ALL_MODELS.find(m => normalized.includes(m.modelId.toLowerCase())) || null;
}
/**
 * Check if a model is approved for belief-layer operations
 */
function isBeliefLayerModel(modelId) {
    if (isBlockedModel(modelId))
        return false;
    const config = getModelConfig(modelId);
    return (config === null || config === void 0 ? void 0 : config.tier) === 'BELIEF_LAYER' && config.canComputeProbability === true;
}
/**
 * Check if a model is approved for synthesis operations
 */
function isSynthesisLayerModel(modelId) {
    if (isBlockedModel(modelId))
        return false;
    const config = getModelConfig(modelId);
    return (config === null || config === void 0 ? void 0 : config.canSynthesizeNarrative) === true;
}
// ============================================================
// ENFORCEMENT FUNCTIONS
// ============================================================
class ModelEnforcementError extends Error {
    constructor(message, modelId, operation) {
        super(message);
        this.name = 'ModelEnforcementError';
        this.code = 'BELIEF_LAYER_MODEL_VIOLATION';
        this.modelId = modelId;
        this.requestedOperation = operation;
    }
}
exports.ModelEnforcementError = ModelEnforcementError;
/**
 * ENFORCEMENT: Require a belief-layer approved model for probability computation.
 *
 * Call this at the start of any function that computes probabilities.
 *
 * @throws ModelEnforcementError if model is not approved
 */
function requireBeliefLayerModel(modelId, context) {
    if (isBlockedModel(modelId)) {
        const error = new ModelEnforcementError(`BLOCKED: Model "${modelId}" is not permitted for belief-layer operations. ` +
            `Only Gemini Pro / Gemini 2.x models may compute probabilities. ` +
            `OpenAI/GPT models are blocked from the assessment pipeline.`, modelId, context || 'belief_computation');
        firebase_functions_1.logger.error('[ModelEnforcement] BLOCKED MODEL ATTEMPT', {
            modelId,
            context,
            tier: 'BLOCKED',
            action: 'REJECTED'
        });
        throw error;
    }
    if (!isBeliefLayerModel(modelId)) {
        const config = getModelConfig(modelId);
        if ((config === null || config === void 0 ? void 0 : config.tier) === 'SYNTHESIS_LAYER') {
            const error = new ModelEnforcementError(`INVALID TIER: Model "${modelId}" is synthesis-only (Flash tier). ` +
                `It cannot compute probabilities. Use Gemini Pro for belief-layer operations.`, modelId, context || 'belief_computation');
            firebase_functions_1.logger.error('[ModelEnforcement] SYNTHESIS MODEL USED FOR BELIEF', {
                modelId,
                context,
                tier: 'SYNTHESIS_LAYER',
                action: 'REJECTED'
            });
            throw error;
        }
        const error = new ModelEnforcementError(`UNKNOWN MODEL: "${modelId}" is not recognized as an approved model. ` +
            `Only Gemini Pro / Gemini 2.x models may compute probabilities.`, modelId, context || 'belief_computation');
        firebase_functions_1.logger.error('[ModelEnforcement] UNKNOWN MODEL', {
            modelId,
            context,
            action: 'REJECTED'
        });
        throw error;
    }
    // Model approved - log for audit trail
    firebase_functions_1.logger.info('[ModelEnforcement] Model approved for belief layer', {
        modelId,
        context,
        tier: 'BELIEF_LAYER'
    });
}
/**
 * ENFORCEMENT: Require a synthesis-capable model for narrative generation.
 *
 * Both Belief and Synthesis layer models can do synthesis.
 *
 * @throws ModelEnforcementError if model is blocked
 */
function requireSynthesisCapableModel(modelId, context) {
    if (isBlockedModel(modelId)) {
        const error = new ModelEnforcementError(`BLOCKED: Model "${modelId}" is not permitted for any assessment operations.`, modelId, context || 'narrative_synthesis');
        firebase_functions_1.logger.error('[ModelEnforcement] BLOCKED MODEL FOR SYNTHESIS', {
            modelId,
            context,
            action: 'REJECTED'
        });
        throw error;
    }
    if (!isSynthesisLayerModel(modelId)) {
        const error = new ModelEnforcementError(`UNKNOWN MODEL: "${modelId}" is not recognized for synthesis operations.`, modelId, context || 'narrative_synthesis');
        firebase_functions_1.logger.error('[ModelEnforcement] UNKNOWN MODEL FOR SYNTHESIS', {
            modelId,
            context,
            action: 'REJECTED'
        });
        throw error;
    }
}
// ============================================================
// AUDIT LOGGING
// ============================================================
/**
 * Log belief-layer model usage for audit purposes.
 * Call after successful model invocation.
 */
function logBeliefLayerUsage(modelId, operation, result) {
    const config = getModelConfig(modelId);
    firebase_functions_1.logger.info('[ModelEnforcement] BELIEF_LAYER_AUDIT', {
        modelId,
        operation,
        tier: (config === null || config === void 0 ? void 0 : config.tier) || 'UNKNOWN',
        vendor: (config === null || config === void 0 ? void 0 : config.vendor) || 'unknown',
        probabilityComputed: result.probability !== undefined,
        success: result.success,
        timestamp: Date.now(),
        compliant: (config === null || config === void 0 ? void 0 : config.tier) === 'BELIEF_LAYER'
    });
}
// ============================================================
// INVARIANT DOCUMENTATION
// ============================================================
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
exports.MODEL_INVARIANTS = {
    BELIEF_LAYER_MODELS: ['gemini-2.5-pro', 'gemini-2.0-pro', 'gemini-pro', 'gemini-1.5-pro'],
    SYNTHESIS_ONLY_MODELS: ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash', 'gemini-1.5-flash'],
    BLOCKED_VENDORS: ['openai'],
    BLOCKED_PATTERNS: ['gpt-', 'davinci', 'curie', 'babbage', 'ada']
};
//# sourceMappingURL=belief-layer-model-enforcement.js.map