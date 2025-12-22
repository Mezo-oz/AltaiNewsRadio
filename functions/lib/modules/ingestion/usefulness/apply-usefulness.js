"use strict";
/**
 * APPLY USEFULNESS - Main Enforcement Point
 *
 * This is the ONLY place where usefulness decisions are enforced.
 *
 * Responsibilities:
 * 1. Compute relevance (hard gate)
 * 2. Classify signal type
 * 3. Compute effective weight
 * 4. Attach usefulness to packet
 * 5. Determine what downstream uses are allowed
 *
 * CRITICAL RULES:
 * - If effectiveWeight === 0:
 *   - DO NOT embed
 *   - DO NOT include in assessments
 *   - DO NOT include in learning
 *   - Packet is still stored as-is (tagged, not deleted)
 *
 * - This is the ONLY enforcement point
 * - Do NOT duplicate logic elsewhere
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyUsefulness = applyUsefulness;
exports.contextFromArticle = contextFromArticle;
exports.contextFromSocialPost = contextFromSocialPost;
exports.applyUsefulnessBatch = applyUsefulnessBatch;
exports.filterForReasoning = filterForReasoning;
exports.getUsefulnessStats = getUsefulnessStats;
const types_1 = require("./types");
const relevance_1 = require("./relevance");
const signal_classifier_1 = require("./signal-classifier");
const weight_1 = require("./weight");
/**
 * Apply usefulness layer to an ingested packet.
 *
 * This is the MAIN ENTRY POINT for the usefulness layer.
 *
 * @param packet - Raw ingested packet (any shape)
 * @param context - Context for usefulness computation
 * @returns Packet with usefulness attached + permissions
 */
function applyUsefulness(packet, context) {
    // Validate context
    if (!(0, types_1.isUsefulnessContext)(context)) {
        const usefulness = (0, types_1.createIrrelevantUsefulness)('Invalid context provided');
        return createResult(packet, usefulness);
    }
    // Ensure we have text to evaluate
    if (!context.text || context.text.trim().length === 0) {
        const usefulness = (0, types_1.createIrrelevantUsefulness)('Empty content');
        return createResult(packet, usefulness);
    }
    // 1. Compute relevance (HARD GATE)
    const relevanceResult = (0, relevance_1.computeRelevance)(context);
    // If not relevant, short-circuit with zero weight
    if (!relevanceResult.isRelevant) {
        const usefulness = {
            schemaVersion: types_1.USEFULNESS_SCHEMA_VERSION,
            relevanceScore: relevanceResult.score,
            isRelevant: false,
            signalType: 'noise',
            effectiveWeight: 0,
            reason: relevanceResult.reason,
            computedAt: Date.now(),
            debug: {
                relevanceFactors: relevanceResult.factors,
            },
        };
        return createResult(packet, usefulness);
    }
    // 2. Classify signal type
    const signalResult = (0, signal_classifier_1.classifySignal)(context);
    // 3. Compute effective weight
    const weightResult = (0, weight_1.computeWeight)(relevanceResult.score, relevanceResult.isRelevant, signalResult.signalType, context);
    // 4. Build complete usefulness
    const usefulness = {
        schemaVersion: types_1.USEFULNESS_SCHEMA_VERSION,
        relevanceScore: relevanceResult.score,
        isRelevant: relevanceResult.isRelevant,
        signalType: signalResult.signalType,
        effectiveWeight: weightResult.effectiveWeight,
        reason: buildReason(relevanceResult.isRelevant, signalResult.signalType, weightResult.effectiveWeight),
        computedAt: Date.now(),
        debug: {
            relevanceFactors: relevanceResult.factors,
            signalConfidence: signalResult.confidence,
            weightFactors: weightResult.factors,
        },
    };
    return createResult(packet, usefulness);
}
// ============================================================
// HELPERS
// ============================================================
/**
 * Create the result object with packet and permissions.
 */
function createResult(packet, usefulness) {
    // Attach usefulness to packet
    const packetWithUsefulness = Object.assign(Object.assign({}, packet), { usefulness });
    // Determine permissions based on effective weight
    // Embedding is stricter: very low-weight content pollutes context space
    const allowEmbedding = usefulness.effectiveWeight >= types_1.EMBEDDING_THRESHOLD;
    // Assessment allows any non-zero weight
    const allowAssessment = (0, weight_1.shouldIncludeInReasoning)(usefulness.effectiveWeight);
    return {
        packet: packetWithUsefulness,
        usefulness,
        allowEmbedding,
        allowAssessment,
        allowLearning: false, // Learning not yet enabled
    };
}
/**
 * Build human-readable reason string.
 */
function buildReason(isRelevant, signalType, effectiveWeight) {
    if (!isRelevant) {
        return 'Content excluded: failed relevance gate';
    }
    if (effectiveWeight === 0) {
        return `Content excluded: ${signalType} with zero weight`;
    }
    if (effectiveWeight >= 0.7) {
        return `High value: ${signalType} (weight: ${effectiveWeight.toFixed(2)})`;
    }
    if (effectiveWeight >= 0.4) {
        return `Medium value: ${signalType} (weight: ${effectiveWeight.toFixed(2)})`;
    }
    return `Low value: ${signalType} (weight: ${effectiveWeight.toFixed(2)})`;
}
// ============================================================
// CONTEXT BUILDERS
// ============================================================
/**
 * Build context from an article object.
 */
function contextFromArticle(article) {
    // Get text content
    const text = article.fullText || article.content || article.title || '';
    // Get source
    const source = article.source || article.sourceName || 'unknown';
    // Compute word count if not provided
    const wordCount = article.wordCount || text.split(/\s+/).length;
    // Parse publishedAt
    let publishedAt;
    if (typeof article.publishedAt === 'number') {
        publishedAt = article.publishedAt;
    }
    else if (typeof article.publishedAt === 'string') {
        publishedAt = new Date(article.publishedAt).getTime();
    }
    return {
        text,
        source,
        region: article.region,
        language: article.language,
        sourceTier: article.sourceTier,
        url: article.url,
        publishedAt,
        wordCount,
    };
}
/**
 * Build context from a social media post.
 */
function contextFromSocialPost(post) {
    const text = post.text || post.content || '';
    const source = post.platform || post.source || 'social';
    let publishedAt;
    if (typeof post.createdAt === 'number') {
        publishedAt = post.createdAt;
    }
    else if (typeof post.createdAt === 'string') {
        publishedAt = new Date(post.createdAt).getTime();
    }
    return {
        text,
        source,
        region: post.region,
        sourceTier: 3, // Social media is tier 3 by default
        url: post.url,
        publishedAt,
        wordCount: text.split(/\s+/).length,
    };
}
// ============================================================
// BATCH PROCESSING
// ============================================================
/**
 * Apply usefulness to multiple packets.
 */
function applyUsefulnessBatch(packets, contextBuilder) {
    return packets.map(packet => {
        const context = contextBuilder(packet);
        return applyUsefulness(packet, context);
    });
}
/**
 * Filter packets to only those that should be included in reasoning.
 */
function filterForReasoning(results) {
    return results.filter(r => r.allowAssessment);
}
/**
 * Get statistics on usefulness results.
 */
function getUsefulnessStats(results) {
    const stats = {
        total: results.length,
        relevant: 0,
        irrelevant: 0,
        bySignalType: {},
        byWeightTier: { high: 0, medium: 0, low: 0, excluded: 0 },
        averageWeight: 0,
    };
    let weightSum = 0;
    for (const result of results) {
        const { usefulness } = result;
        // Relevance
        if (usefulness.isRelevant) {
            stats.relevant++;
        }
        else {
            stats.irrelevant++;
        }
        // Signal type
        const signalType = usefulness.signalType;
        stats.bySignalType[signalType] = (stats.bySignalType[signalType] || 0) + 1;
        // Weight tier
        const weight = usefulness.effectiveWeight;
        if (weight === 0) {
            stats.byWeightTier.excluded++;
        }
        else if (weight >= 0.7) {
            stats.byWeightTier.high++;
        }
        else if (weight >= 0.4) {
            stats.byWeightTier.medium++;
        }
        else {
            stats.byWeightTier.low++;
        }
        weightSum += weight;
    }
    stats.averageWeight = results.length > 0 ? weightSum / results.length : 0;
    return stats;
}
//# sourceMappingURL=apply-usefulness.js.map