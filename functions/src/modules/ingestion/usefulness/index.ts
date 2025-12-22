/**
 * USEFULNESS LAYER - Barrel Export
 * 
 * Epistemic hygiene layer between ingestion and reasoning.
 * 
 * This layer decides what deserves reasoning — not what is true.
 * 
 * Pipeline:
 *   Scrape → Normalize → USEFULNESS LAYER → Embeddings/RAG → Assessments → Learning
 * 
 * Key principles:
 * - Scrapers are dumb collectors
 * - Usefulness is decided after ingestion, before reasoning
 * - Junk is tagged, not deleted
 * - Everything is deterministic and auditable
 * 
 * Usage:
 * ```typescript
 * import { applyUsefulness, contextFromArticle } from './usefulness';
 * 
 * const context = contextFromArticle(article);
 * const { packet, usefulness, allowAssessment } = applyUsefulness(rawPacket, context);
 * 
 * if (allowAssessment) {
 *   // Include in reasoning
 * }
 * ```
 */

// ============================================================
// TYPES
// ============================================================

export type {
  SignalType,
  Usefulness,
  UsefulnessContext,
  RelevanceResult,
  SignalClassificationResult,
  WeightResult,
} from './types';

export {
  SIGNAL_TYPES,
  HIGH_VALUE_SIGNALS,
  LOW_VALUE_SIGNALS,
  USEFULNESS_SCHEMA_VERSION,
  RELEVANCE_THRESHOLD,
  EMBEDDING_THRESHOLD,
  SIGNAL_WEIGHT_MULTIPLIERS,
  TIER_WEIGHT_MULTIPLIERS,
  ROLE_WEIGHT_MULTIPLIERS,
  isSignalType,
  isUsefulness,
  isUsefulnessContext,
  createIrrelevantUsefulness,
  createContext,
} from './types';

// ============================================================
// RELEVANCE GATE
// ============================================================

export {
  computeRelevance,
  hasAnyDomainRelevance,
  getMatchedKeywords,
  addRegionKeywords,
} from './relevance';

// ============================================================
// SIGNAL CLASSIFICATION
// ============================================================

export {
  classifySignal,
  getAllSignalScores,
  isHighValueSignal,
  isFilterableSignal,
} from './signal-classifier';

// ============================================================
// WEIGHT COMPUTATION
// ============================================================

export {
  computeWeight,
  shouldIncludeInReasoning,
  getWeightTier,
  explainWeight,
  adjustWeightForUseCase,
} from './weight';

// ============================================================
// MAIN ENFORCEMENT POINT
// ============================================================

export type { ApplyUsefulnessResult } from './apply-usefulness';

export {
  applyUsefulness,
  contextFromArticle,
  contextFromSocialPost,
  applyUsefulnessBatch,
  filterForReasoning,
  getUsefulnessStats,
} from './apply-usefulness';
