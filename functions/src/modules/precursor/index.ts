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

// ============================================================
// TYPES
// ============================================================

export type {
  EvidenceTier,
  PrecursorSignalType,
  SignalDirection,
  SignalStrength,
  PrecursorSignal,
  PrecursorSummary,
  PrecursorBounds,
  PrecursorBlock,
  EvidenceTierResult,
  PrecursorExtractionInput
} from './types';

export {
  PRECURSOR_SIGNAL_DESCRIPTIONS,
  CONFIRMATORY_PATTERNS,
  PRECURSOR_PATTERNS,
  DEFAULT_PRECURSOR_BOUNDS,
  TIER_PRECEDENCE,
  RECENCY_WINDOWS,
  SOURCE_DIVERSITY_RULES,
  SIGNAL_SCORING,
  NEGATIVE_EVIDENCE_RULES,
  CONTEXTUAL_AGGREGATION_RULES,
  UPGRADE_CONDITION_TEMPLATES,
  INVALIDATION_CONDITION_TEMPLATES,
  SOURCE_REGISTRY,
  resolvePacketSource
} from './types';

// ============================================================
// EXTRACTION
// ============================================================

export {
  extractPrecursorSignals,
  getSourceCredibility,
  canonicalizeSourceId,
  checkConfirmatoryPatterns,
  checkPrecursorPatterns,
  inferMarketClass
} from './extract-precursor-signals';

export type { ExtractionResult } from './extract-precursor-signals';

// ============================================================
// GATE
// ============================================================

export {
  evaluatePrecursorGate,
  logPrecursorGateResult,
  shouldUsePrecursorBounds,
  createPrecursorAbstentionResponse,
  computeSummary
} from './precursor-gate';

export type {
  PrecursorGateInput,
  PrecursorGateResult
} from './precursor-gate';

// ============================================================
// BOUNDS
// ============================================================

export {
  getPrecursorBounds,
  clampToPrecursorBounds,
  enforcePrecursorConstraints,
  validatePrecursorConstraints
} from './precursor-bounds';

// ============================================================
// DIAGNOSTIC
// ============================================================

export { diagPrecursorTier } from './diag-precursor-tier';

// ============================================================
// SHADOW STATISTICS (OBSERVATIONAL ONLY)
// ============================================================

export {
  SHADOW_STATS_ENABLED,
  SHADOW_PATHS,
  writePrecursorSnapshot,
  writeTierTransition,
  writeOutcomeReconciliation,
  buildPrecursorSnapshot,
  inferTransitionTrigger
} from './shadow-stats';

export type {
  PrecursorSnapshotRecord,
  TierTransitionRecord,
  OutcomeReconciliationRecord
} from './shadow-stats';
