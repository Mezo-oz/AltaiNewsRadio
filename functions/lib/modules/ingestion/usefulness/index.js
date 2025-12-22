"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUsefulnessStats = exports.filterForReasoning = exports.applyUsefulnessBatch = exports.contextFromSocialPost = exports.contextFromArticle = exports.applyUsefulness = exports.adjustWeightForUseCase = exports.explainWeight = exports.getWeightTier = exports.shouldIncludeInReasoning = exports.computeWeight = exports.isFilterableSignal = exports.isHighValueSignal = exports.getAllSignalScores = exports.classifySignal = exports.addRegionKeywords = exports.getMatchedKeywords = exports.hasAnyDomainRelevance = exports.computeRelevance = exports.createContext = exports.createIrrelevantUsefulness = exports.isUsefulnessContext = exports.isUsefulness = exports.isSignalType = exports.ROLE_WEIGHT_MULTIPLIERS = exports.TIER_WEIGHT_MULTIPLIERS = exports.SIGNAL_WEIGHT_MULTIPLIERS = exports.EMBEDDING_THRESHOLD = exports.RELEVANCE_THRESHOLD = exports.USEFULNESS_SCHEMA_VERSION = exports.LOW_VALUE_SIGNALS = exports.HIGH_VALUE_SIGNALS = exports.SIGNAL_TYPES = void 0;
var types_1 = require("./types");
Object.defineProperty(exports, "SIGNAL_TYPES", { enumerable: true, get: function () { return types_1.SIGNAL_TYPES; } });
Object.defineProperty(exports, "HIGH_VALUE_SIGNALS", { enumerable: true, get: function () { return types_1.HIGH_VALUE_SIGNALS; } });
Object.defineProperty(exports, "LOW_VALUE_SIGNALS", { enumerable: true, get: function () { return types_1.LOW_VALUE_SIGNALS; } });
Object.defineProperty(exports, "USEFULNESS_SCHEMA_VERSION", { enumerable: true, get: function () { return types_1.USEFULNESS_SCHEMA_VERSION; } });
Object.defineProperty(exports, "RELEVANCE_THRESHOLD", { enumerable: true, get: function () { return types_1.RELEVANCE_THRESHOLD; } });
Object.defineProperty(exports, "EMBEDDING_THRESHOLD", { enumerable: true, get: function () { return types_1.EMBEDDING_THRESHOLD; } });
Object.defineProperty(exports, "SIGNAL_WEIGHT_MULTIPLIERS", { enumerable: true, get: function () { return types_1.SIGNAL_WEIGHT_MULTIPLIERS; } });
Object.defineProperty(exports, "TIER_WEIGHT_MULTIPLIERS", { enumerable: true, get: function () { return types_1.TIER_WEIGHT_MULTIPLIERS; } });
Object.defineProperty(exports, "ROLE_WEIGHT_MULTIPLIERS", { enumerable: true, get: function () { return types_1.ROLE_WEIGHT_MULTIPLIERS; } });
Object.defineProperty(exports, "isSignalType", { enumerable: true, get: function () { return types_1.isSignalType; } });
Object.defineProperty(exports, "isUsefulness", { enumerable: true, get: function () { return types_1.isUsefulness; } });
Object.defineProperty(exports, "isUsefulnessContext", { enumerable: true, get: function () { return types_1.isUsefulnessContext; } });
Object.defineProperty(exports, "createIrrelevantUsefulness", { enumerable: true, get: function () { return types_1.createIrrelevantUsefulness; } });
Object.defineProperty(exports, "createContext", { enumerable: true, get: function () { return types_1.createContext; } });
// ============================================================
// RELEVANCE GATE
// ============================================================
var relevance_1 = require("./relevance");
Object.defineProperty(exports, "computeRelevance", { enumerable: true, get: function () { return relevance_1.computeRelevance; } });
Object.defineProperty(exports, "hasAnyDomainRelevance", { enumerable: true, get: function () { return relevance_1.hasAnyDomainRelevance; } });
Object.defineProperty(exports, "getMatchedKeywords", { enumerable: true, get: function () { return relevance_1.getMatchedKeywords; } });
Object.defineProperty(exports, "addRegionKeywords", { enumerable: true, get: function () { return relevance_1.addRegionKeywords; } });
// ============================================================
// SIGNAL CLASSIFICATION
// ============================================================
var signal_classifier_1 = require("./signal-classifier");
Object.defineProperty(exports, "classifySignal", { enumerable: true, get: function () { return signal_classifier_1.classifySignal; } });
Object.defineProperty(exports, "getAllSignalScores", { enumerable: true, get: function () { return signal_classifier_1.getAllSignalScores; } });
Object.defineProperty(exports, "isHighValueSignal", { enumerable: true, get: function () { return signal_classifier_1.isHighValueSignal; } });
Object.defineProperty(exports, "isFilterableSignal", { enumerable: true, get: function () { return signal_classifier_1.isFilterableSignal; } });
// ============================================================
// WEIGHT COMPUTATION
// ============================================================
var weight_1 = require("./weight");
Object.defineProperty(exports, "computeWeight", { enumerable: true, get: function () { return weight_1.computeWeight; } });
Object.defineProperty(exports, "shouldIncludeInReasoning", { enumerable: true, get: function () { return weight_1.shouldIncludeInReasoning; } });
Object.defineProperty(exports, "getWeightTier", { enumerable: true, get: function () { return weight_1.getWeightTier; } });
Object.defineProperty(exports, "explainWeight", { enumerable: true, get: function () { return weight_1.explainWeight; } });
Object.defineProperty(exports, "adjustWeightForUseCase", { enumerable: true, get: function () { return weight_1.adjustWeightForUseCase; } });
var apply_usefulness_1 = require("./apply-usefulness");
Object.defineProperty(exports, "applyUsefulness", { enumerable: true, get: function () { return apply_usefulness_1.applyUsefulness; } });
Object.defineProperty(exports, "contextFromArticle", { enumerable: true, get: function () { return apply_usefulness_1.contextFromArticle; } });
Object.defineProperty(exports, "contextFromSocialPost", { enumerable: true, get: function () { return apply_usefulness_1.contextFromSocialPost; } });
Object.defineProperty(exports, "applyUsefulnessBatch", { enumerable: true, get: function () { return apply_usefulness_1.applyUsefulnessBatch; } });
Object.defineProperty(exports, "filterForReasoning", { enumerable: true, get: function () { return apply_usefulness_1.filterForReasoning; } });
Object.defineProperty(exports, "getUsefulnessStats", { enumerable: true, get: function () { return apply_usefulness_1.getUsefulnessStats; } });
//# sourceMappingURL=index.js.map