/**
 * WORLD MODEL PROPOSALS - ENUMS & BASIC TYPES
 * 
 * Core type definitions for proposal system.
 * 
 * @version 1.0.0
 */

// ═══════════════════════════════════════════════════════════════════════════════
// PROPOSAL TYPES (STRICT ENUM)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Eligible proposal types.
 * Only these structural changes can be proposed.
 */
export type WorldModelProposalType =
  | 'LEADERSHIP_APPOINTMENT'
  | 'LEADERSHIP_REMOVAL'
  | 'REGIME_CHANGE'
  | 'GOVERNMENT_RESHUFFLE'
  | 'SECURITY_CONTROL_CHANGE'
  | 'TERRITORIAL_CONTROL_CHANGE'
  | 'INSTITUTIONAL_REALIGNMENT';

/**
 * Proposal status lifecycle.
 */
export type ProposalStatus = 
  | 'proposed'   // Auto-generated, unreviewed
  | 'approved'   // Human validated
  | 'promoted'   // Canonical world model updated
  | 'rejected';  // Explicitly dismissed

/**
 * Confidence levels for proposals.
 */
export type ProposalConfidence = 'low' | 'medium' | 'high';

/**
 * Auto-review flags (ADVISORY ONLY - never auto-change status).
 */
export type AutoReviewFlag =
  | 'SINGLE_SOURCE_ONLY'
  | 'ACTING_ROLE'
  | 'UNCLEAR_EFFECTIVE_DATE'
  | 'ROLE_ALREADY_OCCUPIED'
  | 'REGIME_CHANGE_HIGH_RISK'
  | 'LOW_SOURCE_RELIABILITY'
  | 'CONFLICTING_PRIOR_INTEL'
  | 'ACTOR_NOT_IN_WORLD_MODEL'
  | 'ORG_NOT_IN_WORLD_MODEL'
  | 'PROVISIONAL_STATUS_NOTED'
  | 'MULTIPLE_ROLES_CLAIMED';

// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════

/** Minimum source reliability to emit a proposal */
export const PROPOSAL_EMISSION_RELIABILITY_THRESHOLD = 0.5;

/** Storage path pattern */
export const PROPOSAL_STORAGE_PATH = 'world_model_proposals/{country}/{yyyy-mm}/{proposalId}';

/** Valid proposal types array */
export const VALID_PROPOSAL_TYPES: WorldModelProposalType[] = [
  'LEADERSHIP_APPOINTMENT',
  'LEADERSHIP_REMOVAL',
  'REGIME_CHANGE',
  'GOVERNMENT_RESHUFFLE',
  'SECURITY_CONTROL_CHANGE',
  'TERRITORIAL_CONTROL_CHANGE',
  'INSTITUTIONAL_REALIGNMENT'
];

// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

export function isValidProposalType(type: string): type is WorldModelProposalType {
  return VALID_PROPOSAL_TYPES.includes(type as WorldModelProposalType);
}

export function isValidStatusTransition(from: ProposalStatus, to: ProposalStatus): boolean {
  const transitions: Record<ProposalStatus, ProposalStatus[]> = {
    'proposed': ['approved', 'promoted', 'rejected'],
    'approved': ['promoted', 'rejected'],
    'promoted': [],  // Terminal state
    'rejected': []   // Terminal state
  };
  return transitions[from]?.includes(to) ?? false;
}
