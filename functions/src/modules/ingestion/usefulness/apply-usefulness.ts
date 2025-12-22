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

import {
  Usefulness,
  UsefulnessContext,
  createIrrelevantUsefulness,
  isUsefulnessContext,
  USEFULNESS_SCHEMA_VERSION,
  EMBEDDING_THRESHOLD,
} from './types';

import { computeRelevance } from './relevance';
import { classifySignal } from './signal-classifier';
import { computeWeight, shouldIncludeInReasoning } from './weight';

// ============================================================
// MAIN FUNCTION
// ============================================================

/**
 * Result of applying usefulness to a packet.
 */
export interface ApplyUsefulnessResult<T = unknown> {
  /** The packet with usefulness attached */
  packet: T & { usefulness: Usefulness };
  
  /** The usefulness determination */
  usefulness: Usefulness;
  
  /** Whether packet should be embedded */
  allowEmbedding: boolean;
  
  /** Whether packet should be included in assessments */
  allowAssessment: boolean;
  
  /** Whether packet should be included in learning (future) */
  allowLearning: boolean;
}

/**
 * Apply usefulness layer to an ingested packet.
 * 
 * This is the MAIN ENTRY POINT for the usefulness layer.
 * 
 * @param packet - Raw ingested packet (any shape)
 * @param context - Context for usefulness computation
 * @returns Packet with usefulness attached + permissions
 */
export function applyUsefulness<T extends object>(
  packet: T,
  context: UsefulnessContext
): ApplyUsefulnessResult<T> {
  // Validate context
  if (!isUsefulnessContext(context)) {
    const usefulness = createIrrelevantUsefulness('Invalid context provided');
    return createResult(packet, usefulness);
  }
  
  // Ensure we have text to evaluate
  if (!context.text || context.text.trim().length === 0) {
    const usefulness = createIrrelevantUsefulness('Empty content');
    return createResult(packet, usefulness);
  }
  
  // 1. Compute relevance (HARD GATE)
  const relevanceResult = computeRelevance(context);
  
  // If not relevant, short-circuit with zero weight
  if (!relevanceResult.isRelevant) {
    const usefulness: Usefulness = {
      schemaVersion: USEFULNESS_SCHEMA_VERSION,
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
  const signalResult = classifySignal(context);
  
  // 3. Compute effective weight
  const weightResult = computeWeight(
    relevanceResult.score,
    relevanceResult.isRelevant,
    signalResult.signalType,
    context
  );
  
  // 4. Build complete usefulness
  const usefulness: Usefulness = {
    schemaVersion: USEFULNESS_SCHEMA_VERSION,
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
function createResult<T extends object>(
  packet: T,
  usefulness: Usefulness
): ApplyUsefulnessResult<T> {
  // Attach usefulness to packet
  const packetWithUsefulness = {
    ...packet,
    usefulness,
  };
  
  // Determine permissions based on effective weight
  // Embedding is stricter: very low-weight content pollutes context space
  const allowEmbedding = usefulness.effectiveWeight >= EMBEDDING_THRESHOLD;
  
  // Assessment allows any non-zero weight
  const allowAssessment = shouldIncludeInReasoning(usefulness.effectiveWeight);
  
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
function buildReason(
  isRelevant: boolean,
  signalType: string,
  effectiveWeight: number
): string {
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
export function contextFromArticle(article: {
  fullText?: string;
  content?: string;
  title?: string;
  source?: string;
  sourceName?: string;
  region?: string;
  language?: string;
  url?: string;
  publishedAt?: number | string;
  wordCount?: number;
  sourceTier?: 1 | 2 | 3;
}): UsefulnessContext {
  // Get text content
  const text = article.fullText || article.content || article.title || '';
  
  // Get source
  const source = article.source || article.sourceName || 'unknown';
  
  // Compute word count if not provided
  const wordCount = article.wordCount || text.split(/\s+/).length;
  
  // Parse publishedAt
  let publishedAt: number | undefined;
  if (typeof article.publishedAt === 'number') {
    publishedAt = article.publishedAt;
  } else if (typeof article.publishedAt === 'string') {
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
export function contextFromSocialPost(post: {
  text?: string;
  content?: string;
  platform?: string;
  source?: string;
  region?: string;
  url?: string;
  createdAt?: number | string;
}): UsefulnessContext {
  const text = post.text || post.content || '';
  const source = post.platform || post.source || 'social';
  
  let publishedAt: number | undefined;
  if (typeof post.createdAt === 'number') {
    publishedAt = post.createdAt;
  } else if (typeof post.createdAt === 'string') {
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
export function applyUsefulnessBatch<T extends object>(
  packets: T[],
  contextBuilder: (packet: T) => UsefulnessContext
): ApplyUsefulnessResult<T>[] {
  return packets.map(packet => {
    const context = contextBuilder(packet);
    return applyUsefulness(packet, context);
  });
}

/**
 * Filter packets to only those that should be included in reasoning.
 */
export function filterForReasoning<T extends object>(
  results: ApplyUsefulnessResult<T>[]
): ApplyUsefulnessResult<T>[] {
  return results.filter(r => r.allowAssessment);
}

/**
 * Get statistics on usefulness results.
 */
export function getUsefulnessStats(results: ApplyUsefulnessResult[]): {
  total: number;
  relevant: number;
  irrelevant: number;
  bySignalType: Record<string, number>;
  byWeightTier: { high: number; medium: number; low: number; excluded: number };
  averageWeight: number;
} {
  const stats = {
    total: results.length,
    relevant: 0,
    irrelevant: 0,
    bySignalType: {} as Record<string, number>,
    byWeightTier: { high: 0, medium: 0, low: 0, excluded: 0 },
    averageWeight: 0,
  };
  
  let weightSum = 0;
  
  for (const result of results) {
    const { usefulness } = result;
    
    // Relevance
    if (usefulness.isRelevant) {
      stats.relevant++;
    } else {
      stats.irrelevant++;
    }
    
    // Signal type
    const signalType = usefulness.signalType;
    stats.bySignalType[signalType] = (stats.bySignalType[signalType] || 0) + 1;
    
    // Weight tier
    const weight = usefulness.effectiveWeight;
    if (weight === 0) {
      stats.byWeightTier.excluded++;
    } else if (weight >= 0.7) {
      stats.byWeightTier.high++;
    } else if (weight >= 0.4) {
      stats.byWeightTier.medium++;
    } else {
      stats.byWeightTier.low++;
    }
    
    weightSum += weight;
  }
  
  stats.averageWeight = results.length > 0 ? weightSum / results.length : 0;
  
  return stats;
}
