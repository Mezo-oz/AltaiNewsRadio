"use strict";
/**
 * EFFECTIVE WEIGHT COMPUTATION
 *
 * Computes the final weight for content in downstream reasoning.
 *
 * Formula:
 *   effectiveWeight = relevanceScore
 *                   × signalMultiplier
 *                   × tierMultiplier
 *                   × roleMultiplier
 *                   × volumeAdjustment
 *
 * Clamped to [0, 1].
 *
 * CRITICAL RULE:
 * - If isRelevant === false → effectiveWeight = 0
 *
 * No learning. No updates. No feedback.
 * Pure math based on current data.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeWeight = computeWeight;
exports.shouldIncludeInReasoning = shouldIncludeInReasoning;
exports.getWeightTier = getWeightTier;
exports.explainWeight = explainWeight;
exports.adjustWeightForUseCase = adjustWeightForUseCase;
const types_1 = require("./types");
// ============================================================
// CONSTANTS
// ============================================================
/**
 * Volume adjustment thresholds.
 *
 * High-volume aggregators get capped weight to prevent
 * them from dominating the signal.
 */
const VOLUME_THRESHOLDS = {
    /** Word count above which penalty applies */
    longContent: 2000,
    /** Penalty multiplier for very long content */
    longContentMultiplier: 0.85,
    /** Word count below which content may be too short */
    shortContent: 50,
    /** Penalty multiplier for very short content */
    shortContentMultiplier: 0.7,
};
/**
 * Source-specific weight caps.
 *
 * Some sources are high-volume aggregators that shouldn't
 * dominate despite high relevance.
 */
const SOURCE_WEIGHT_CAPS = {
    // Social media aggregators
    'twitter': 0.6,
    'telegram': 0.7,
    'reddit': 0.5,
    // High-volume news
    'google news': 0.5,
    'newsapi': 0.5,
    // User-generated content
    'blog': 0.4,
    'medium': 0.5,
    'substack': 0.6,
};
/**
 * Source-specific weight floors.
 *
 * Primary analysis sources should always have meaningful weight
 * if they pass relevance.
 */
const SOURCE_WEIGHT_FLOORS = {
    // Tier 1 analysis
    'isw': 0.7,
    'understandingwar': 0.7,
    'csis': 0.65,
    'iiss': 0.65,
    // Wire services
    'reuters': 0.6,
    'ap': 0.6,
    'afp': 0.6,
    // Quality journalism
    'bbc': 0.55,
    'nyt': 0.55,
    'ft': 0.55,
};
// ============================================================
// WEIGHT COMPUTATION
// ============================================================
/**
 * Get multiplier for signal type.
 */
function getSignalMultiplier(signalType) {
    var _a;
    return (_a = types_1.SIGNAL_WEIGHT_MULTIPLIERS[signalType]) !== null && _a !== void 0 ? _a : 0.5;
}
/**
 * Get multiplier for source tier.
 */
function getTierMultiplier(tier) {
    if (!tier)
        return types_1.TIER_WEIGHT_MULTIPLIERS[2]; // Default to tier 2
    return types_1.TIER_WEIGHT_MULTIPLIERS[tier];
}
/**
 * Get multiplier for assessment role.
 */
function getRoleMultiplier(role) {
    var _a;
    if (!role)
        return types_1.ROLE_WEIGHT_MULTIPLIERS['unknown'];
    return (_a = types_1.ROLE_WEIGHT_MULTIPLIERS[role]) !== null && _a !== void 0 ? _a : types_1.ROLE_WEIGHT_MULTIPLIERS['unknown'];
}
/**
 * Compute volume adjustment based on word count.
 */
function computeVolumeAdjustment(wordCount) {
    if (!wordCount)
        return 1.0;
    if (wordCount > VOLUME_THRESHOLDS.longContent) {
        return VOLUME_THRESHOLDS.longContentMultiplier;
    }
    if (wordCount < VOLUME_THRESHOLDS.shortContent) {
        return VOLUME_THRESHOLDS.shortContentMultiplier;
    }
    return 1.0;
}
/**
 * Get source-specific weight cap.
 */
function getSourceCap(source) {
    const normalized = source.toLowerCase();
    for (const [pattern, cap] of Object.entries(SOURCE_WEIGHT_CAPS)) {
        if (normalized.includes(pattern)) {
            return cap;
        }
    }
    return null;
}
/**
 * Get source-specific weight floor.
 */
function getSourceFloor(source) {
    const normalized = source.toLowerCase();
    for (const [pattern, floor] of Object.entries(SOURCE_WEIGHT_FLOORS)) {
        if (normalized.includes(pattern)) {
            return floor;
        }
    }
    return null;
}
/**
 * Compute effective weight for content.
 *
 * CRITICAL: If content is not relevant, weight is 0.
 *
 * @param relevanceScore - Score from relevance gate (0-1)
 * @param isRelevant - Whether content passed relevance gate
 * @param signalType - Classified signal type
 * @param context - Full context for additional adjustments
 */
function computeWeight(relevanceScore, isRelevant, signalType, context) {
    // HARD RULE: Irrelevant content has zero weight
    if (!isRelevant) {
        return {
            effectiveWeight: 0,
            factors: {
                relevanceScore: 0,
                signalMultiplier: 0,
                tierMultiplier: 0,
                roleMultiplier: 0,
                volumeAdjustment: 0,
            },
        };
    }
    // Compute individual factors
    const signalMultiplier = getSignalMultiplier(signalType);
    const tierMultiplier = getTierMultiplier(context.sourceTier);
    const roleMultiplier = getRoleMultiplier(context.assessmentRole);
    const volumeAdjustment = computeVolumeAdjustment(context.wordCount);
    // Base computation
    let effectiveWeight = relevanceScore *
        signalMultiplier *
        tierMultiplier *
        roleMultiplier *
        volumeAdjustment;
    // Apply source-specific caps and floors
    const sourceCap = getSourceCap(context.source);
    const sourceFloor = getSourceFloor(context.source);
    if (sourceCap !== null && effectiveWeight > sourceCap) {
        effectiveWeight = sourceCap;
    }
    if (sourceFloor !== null && effectiveWeight < sourceFloor) {
        effectiveWeight = sourceFloor;
    }
    // Final clamp to [0, 1]
    effectiveWeight = Math.max(0, Math.min(1, effectiveWeight));
    return {
        effectiveWeight,
        factors: {
            relevanceScore,
            signalMultiplier,
            tierMultiplier,
            roleMultiplier,
            volumeAdjustment,
        },
    };
}
// ============================================================
// HELPERS
// ============================================================
/**
 * Quick check if content should be included in reasoning.
 */
function shouldIncludeInReasoning(effectiveWeight) {
    return effectiveWeight > 0;
}
/**
 * Get weight tier for human-readable output.
 */
function getWeightTier(effectiveWeight) {
    if (effectiveWeight === 0)
        return 'excluded';
    if (effectiveWeight >= 0.7)
        return 'high';
    if (effectiveWeight >= 0.4)
        return 'medium';
    return 'low';
}
/**
 * Explain weight computation for debugging.
 */
function explainWeight(result) {
    const { effectiveWeight, factors } = result;
    if (effectiveWeight === 0) {
        return 'Content excluded: failed relevance gate';
    }
    const parts = [
        `Base: ${factors.relevanceScore.toFixed(2)}`,
        `× Signal: ${factors.signalMultiplier.toFixed(2)}`,
        `× Tier: ${factors.tierMultiplier.toFixed(2)}`,
        `× Role: ${factors.roleMultiplier.toFixed(2)}`,
        `× Volume: ${factors.volumeAdjustment.toFixed(2)}`,
        `= ${effectiveWeight.toFixed(3)}`,
    ];
    return parts.join(' ');
}
/**
 * Adjust weight for specific use case.
 *
 * Useful for embeddings vs assessments vs learning.
 */
function adjustWeightForUseCase(effectiveWeight, useCase) {
    switch (useCase) {
        case 'embedding':
            // Embeddings are more permissive
            return effectiveWeight * 1.2;
        case 'assessment':
            // Assessments use base weight
            return effectiveWeight;
        case 'learning':
            // Learning is more restrictive
            return effectiveWeight * 0.8;
        default:
            return effectiveWeight;
    }
}
//# sourceMappingURL=weight.js.map