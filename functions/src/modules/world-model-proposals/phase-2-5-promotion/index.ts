/**
 * PHASE 2.5 - MANUAL PROMOTION MODULE
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * SINGLE AUTHORIZED MUTATION PATH FOR /world_model/*
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * After Phase 2.5, it is IMPOSSIBLE to mutate /world_model/* without
 * going through promoteWorldModelProposal().
 * 
 * ⚠️ HARD CONSTRAINTS:
 * - NO automatic promotion
 * - NO proposal auto-application
 * - NO assessment triggers
 * - NO Polymarket interaction
 * - NO OSINT ingestion changes
 * - NO frontend UI
 * - NO world model writes outside the promotion path
 * 
 * @version 2.5.0
 * @phase 2.5
 */

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN ENTRY POINT - THE ONLY LEGAL WRITER TO /world_model/*
// ═══════════════════════════════════════════════════════════════════════════════

export {
  promoteWorldModelProposal,
  PromoterIdentity,
  Phase25PromotionResult
} from './promotion-entry';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export type {
  AppliedActionRecord,
  Phase25PromotionLogEntry,
  Phase24ValidationResult
} from './types';

export {
  PHASE_24_PROPOSALS_PATH,
  PHASE_25_PROMOTION_LOG_PATH,
  PHASE_25_VERSION,
  PROMOTABLE_STATUSES
} from './types';

// ═══════════════════════════════════════════════════════════════════════════════
// PROPOSAL LOADING & VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

export {
  loadPhase24Proposal,
  validatePhase24ProposalForPromotion,
  isProposalAlreadyApplied,
  listPendingPhase24Proposals
} from './phase24-proposal-loader';

// ═══════════════════════════════════════════════════════════════════════════════
// PROMOTION AUDIT LOG
// ═══════════════════════════════════════════════════════════════════════════════

export {
  generatePromotionId,
  writePromotionLog,
  getPromotionLog,
  getPromotionHistoryForProposal,
  listRecentPromotions,
  hasProposalBeenPromoted
} from './promotion-audit';

// ═══════════════════════════════════════════════════════════════════════════════
// WORLD MODEL GUARD (HARD GUARDRAIL)
// ═══════════════════════════════════════════════════════════════════════════════

export {
  isInPromotionContext,
  getActivePromotionId,
  guardedWorldModelWrite,
  isValidWorldModelPath,
  normalizeWorldModelPath,
  assertGuardActive
} from './world-model-guard';

// ═══════════════════════════════════════════════════════════════════════════════
// TESTING (MANUAL ONLY - NOT AUTO-RUN)
// ═══════════════════════════════════════════════════════════════════════════════

export {
  runPhase25IntegrationTest,
  testGuardBlocking,
  testPromoteExistingProposal,
  Phase25TestResult
} from './test-injection';
