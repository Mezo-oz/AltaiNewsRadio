"use strict";
/**
 * Precursor Evidence Tier Module
 *
 * Provides formal evidence tiering for early-stage assessments:
 * - NONE → ABSTAIN
 * - PRECURSOR_ONLY → bounded, low-confidence assessment
 * - CONFIRMATORY → normal assessment
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.inferTransitionTrigger = exports.buildPrecursorSnapshot = exports.writeOutcomeReconciliation = exports.writeTierTransition = exports.writePrecursorSnapshot = exports.SHADOW_PATHS = exports.SHADOW_STATS_ENABLED = exports.diagPrecursorTier = exports.validatePrecursorConstraints = exports.enforcePrecursorConstraints = exports.clampToPrecursorBounds = exports.getPrecursorBounds = exports.computeSummary = exports.createPrecursorAbstentionResponse = exports.shouldUsePrecursorBounds = exports.logPrecursorGateResult = exports.evaluatePrecursorGate = exports.inferMarketClass = exports.checkPrecursorPatterns = exports.checkConfirmatoryPatterns = exports.canonicalizeSourceId = exports.getSourceCredibility = exports.extractPrecursorSignals = exports.resolvePacketSource = exports.SOURCE_REGISTRY = exports.INVALIDATION_CONDITION_TEMPLATES = exports.UPGRADE_CONDITION_TEMPLATES = exports.CONTEXTUAL_AGGREGATION_RULES = exports.NEGATIVE_EVIDENCE_RULES = exports.SIGNAL_SCORING = exports.SOURCE_DIVERSITY_RULES = exports.RECENCY_WINDOWS = exports.TIER_PRECEDENCE = exports.DEFAULT_PRECURSOR_BOUNDS = exports.PRECURSOR_PATTERNS = exports.CONFIRMATORY_PATTERNS = exports.PRECURSOR_SIGNAL_DESCRIPTIONS = void 0;
var types_1 = require("./types");
Object.defineProperty(exports, "PRECURSOR_SIGNAL_DESCRIPTIONS", { enumerable: true, get: function () { return types_1.PRECURSOR_SIGNAL_DESCRIPTIONS; } });
Object.defineProperty(exports, "CONFIRMATORY_PATTERNS", { enumerable: true, get: function () { return types_1.CONFIRMATORY_PATTERNS; } });
Object.defineProperty(exports, "PRECURSOR_PATTERNS", { enumerable: true, get: function () { return types_1.PRECURSOR_PATTERNS; } });
Object.defineProperty(exports, "DEFAULT_PRECURSOR_BOUNDS", { enumerable: true, get: function () { return types_1.DEFAULT_PRECURSOR_BOUNDS; } });
Object.defineProperty(exports, "TIER_PRECEDENCE", { enumerable: true, get: function () { return types_1.TIER_PRECEDENCE; } });
Object.defineProperty(exports, "RECENCY_WINDOWS", { enumerable: true, get: function () { return types_1.RECENCY_WINDOWS; } });
Object.defineProperty(exports, "SOURCE_DIVERSITY_RULES", { enumerable: true, get: function () { return types_1.SOURCE_DIVERSITY_RULES; } });
Object.defineProperty(exports, "SIGNAL_SCORING", { enumerable: true, get: function () { return types_1.SIGNAL_SCORING; } });
Object.defineProperty(exports, "NEGATIVE_EVIDENCE_RULES", { enumerable: true, get: function () { return types_1.NEGATIVE_EVIDENCE_RULES; } });
Object.defineProperty(exports, "CONTEXTUAL_AGGREGATION_RULES", { enumerable: true, get: function () { return types_1.CONTEXTUAL_AGGREGATION_RULES; } });
Object.defineProperty(exports, "UPGRADE_CONDITION_TEMPLATES", { enumerable: true, get: function () { return types_1.UPGRADE_CONDITION_TEMPLATES; } });
Object.defineProperty(exports, "INVALIDATION_CONDITION_TEMPLATES", { enumerable: true, get: function () { return types_1.INVALIDATION_CONDITION_TEMPLATES; } });
Object.defineProperty(exports, "SOURCE_REGISTRY", { enumerable: true, get: function () { return types_1.SOURCE_REGISTRY; } });
Object.defineProperty(exports, "resolvePacketSource", { enumerable: true, get: function () { return types_1.resolvePacketSource; } });
// ============================================================
// EXTRACTION
// ============================================================
var extract_precursor_signals_1 = require("./extract-precursor-signals");
Object.defineProperty(exports, "extractPrecursorSignals", { enumerable: true, get: function () { return extract_precursor_signals_1.extractPrecursorSignals; } });
Object.defineProperty(exports, "getSourceCredibility", { enumerable: true, get: function () { return extract_precursor_signals_1.getSourceCredibility; } });
Object.defineProperty(exports, "canonicalizeSourceId", { enumerable: true, get: function () { return extract_precursor_signals_1.canonicalizeSourceId; } });
Object.defineProperty(exports, "checkConfirmatoryPatterns", { enumerable: true, get: function () { return extract_precursor_signals_1.checkConfirmatoryPatterns; } });
Object.defineProperty(exports, "checkPrecursorPatterns", { enumerable: true, get: function () { return extract_precursor_signals_1.checkPrecursorPatterns; } });
Object.defineProperty(exports, "inferMarketClass", { enumerable: true, get: function () { return extract_precursor_signals_1.inferMarketClass; } });
// ============================================================
// GATE
// ============================================================
var precursor_gate_1 = require("./precursor-gate");
Object.defineProperty(exports, "evaluatePrecursorGate", { enumerable: true, get: function () { return precursor_gate_1.evaluatePrecursorGate; } });
Object.defineProperty(exports, "logPrecursorGateResult", { enumerable: true, get: function () { return precursor_gate_1.logPrecursorGateResult; } });
Object.defineProperty(exports, "shouldUsePrecursorBounds", { enumerable: true, get: function () { return precursor_gate_1.shouldUsePrecursorBounds; } });
Object.defineProperty(exports, "createPrecursorAbstentionResponse", { enumerable: true, get: function () { return precursor_gate_1.createPrecursorAbstentionResponse; } });
Object.defineProperty(exports, "computeSummary", { enumerable: true, get: function () { return precursor_gate_1.computeSummary; } });
// ============================================================
// BOUNDS
// ============================================================
var precursor_bounds_1 = require("./precursor-bounds");
Object.defineProperty(exports, "getPrecursorBounds", { enumerable: true, get: function () { return precursor_bounds_1.getPrecursorBounds; } });
Object.defineProperty(exports, "clampToPrecursorBounds", { enumerable: true, get: function () { return precursor_bounds_1.clampToPrecursorBounds; } });
Object.defineProperty(exports, "enforcePrecursorConstraints", { enumerable: true, get: function () { return precursor_bounds_1.enforcePrecursorConstraints; } });
Object.defineProperty(exports, "validatePrecursorConstraints", { enumerable: true, get: function () { return precursor_bounds_1.validatePrecursorConstraints; } });
// ============================================================
// DIAGNOSTIC
// ============================================================
var diag_precursor_tier_1 = require("./diag-precursor-tier");
Object.defineProperty(exports, "diagPrecursorTier", { enumerable: true, get: function () { return diag_precursor_tier_1.diagPrecursorTier; } });
// ============================================================
// SHADOW STATISTICS (OBSERVATIONAL ONLY)
// ============================================================
var shadow_stats_1 = require("./shadow-stats");
Object.defineProperty(exports, "SHADOW_STATS_ENABLED", { enumerable: true, get: function () { return shadow_stats_1.SHADOW_STATS_ENABLED; } });
Object.defineProperty(exports, "SHADOW_PATHS", { enumerable: true, get: function () { return shadow_stats_1.SHADOW_PATHS; } });
Object.defineProperty(exports, "writePrecursorSnapshot", { enumerable: true, get: function () { return shadow_stats_1.writePrecursorSnapshot; } });
Object.defineProperty(exports, "writeTierTransition", { enumerable: true, get: function () { return shadow_stats_1.writeTierTransition; } });
Object.defineProperty(exports, "writeOutcomeReconciliation", { enumerable: true, get: function () { return shadow_stats_1.writeOutcomeReconciliation; } });
Object.defineProperty(exports, "buildPrecursorSnapshot", { enumerable: true, get: function () { return shadow_stats_1.buildPrecursorSnapshot; } });
Object.defineProperty(exports, "inferTransitionTrigger", { enumerable: true, get: function () { return shadow_stats_1.inferTransitionTrigger; } });
//# sourceMappingURL=index.js.map