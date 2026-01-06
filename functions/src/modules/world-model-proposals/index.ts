/**
 * WORLD MODEL PROPOSALS MODULE
 * 
 * @version 1.0.0
 */

// Types - Enums
export {
  WorldModelProposalType,
  ProposalStatus,
  ProposalConfidence,
  AutoReviewFlag,
  PROPOSAL_EMISSION_RELIABILITY_THRESHOLD,
  VALID_PROPOSAL_TYPES,
  isValidProposalType,
  isValidStatusTransition
} from './types-enums';

// Types - Actions
export {
  PreparedActionType,
  PreparedActionBase,
  PreparedAction,
  AddActorAction,
  UpdateActorAction,
  RemoveActorAction,
  AssignRoleAction,
  RevokeRoleAction,
  UpdateInstitutionAction,
  UpdateFactionAction
} from './types-actions';

// Types - Proposal
export {
  ProposalActorRef,
  ProposalOrganizationRef,
  WorldModelProposal,
  ProposalEmissionContext,
  ProposalAuditLogEntry
} from './types-proposal';

// Change Indicators
export {
  detectProposalType,
  isProvisionalAppointment,
  hasAppointmentIndicator,
  hasRemovalIndicator,
  APPOINTMENT_INDICATORS,
  REMOVAL_INDICATORS,
  REGIME_CHANGE_INDICATORS,
  TERRITORIAL_INDICATORS,
  PROVISIONAL_INDICATORS
} from './change-indicators';

// Proposal Generator
export {
  tryGenerateProposal,
  generateProposalId,
  generateContentHash,
  assessConfidence
} from './proposal-generator';

// Proposal Storage
export {
  writeProposal,
  getProposal,
  updateProposalStatus,
  getProposalsByCountry,
  getPendingProposals,
  checkDuplicateProposal,
  getProposalStoragePath
} from './proposal-storage';

// Audit Log
export {
  writeAuditLog,
  getProposalAuditLog,
  getRecentAuditEntries
} from './audit-log';

// Promotion
export {
  executePromotion,
  promoteProposal,
  PromotionResult
} from './promotion-executor';

export {
  validateProposalForPromotion,
  validatePreparedAction
} from './promotion-validation';

export {
  executeAction,
  ActionExecutionResult
} from './action-executors';

// FIX #2: Promotion State Machine
export {
  PromotionState,
  PromotionRecord,
  ClaimResult,
  ApplyResult,
  claimPromotion,
  markPromotionApplied,
  markPromotionFailed,
  getPromotionState,
  findStaleClaims
} from './promotion-state-machine';

// Qualified Language
export {
  generateProposalReference,
  generateProposalContextBlock,
  PROPOSAL_LANGUAGE,
  PROPOSAL_TYPE_DESCRIPTIONS
} from './qualified-language';

// Assessment Integration
export {
  getRelevantProposals,
  hasRoleChangeProposal,
  getEffectiveLeadership,
  formatLeadershipForNarrative,
  getProposalsForAssessmentContext,
  EffectiveLeadership
} from './assessment-integration';

// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 2.4 - ISOLATED OSINT PROPOSAL GENERATION
// ═══════════════════════════════════════════════════════════════════════════════
// 
// ⚠️ PHASE 2.4 MODULE IS COMPLETELY ISOLATED:
// - NO assessment logic interaction
// - NO world model mutation
// - NO proposal promotion/auto-apply
// - ONLY writes to /world_model_proposals_generated/
//
// This is a dry-run change system only.
// ═══════════════════════════════════════════════════════════════════════════════

export * as phase24 from './phase-2-4-osint';

// Direct exports for convenience (namespaced to avoid conflicts)
export {
  Phase24OsintPacket,
  Phase24Proposal,
  Phase24GenerationResult,
  Phase24WriteResult,
  PHASE_24_STORAGE_PATH,
  generateWorldModelProposalFromOsint,
  writePhase24Proposal,
  runTestInjection,
  createTestPacket
} from './phase-2-4-osint';
