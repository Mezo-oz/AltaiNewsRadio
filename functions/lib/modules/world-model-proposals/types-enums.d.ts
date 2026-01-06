/**
 * WORLD MODEL PROPOSALS - ENUMS & BASIC TYPES
 *
 * Core type definitions for proposal system.
 *
 * @version 1.0.0
 */
/**
 * Eligible proposal types.
 * Only these structural changes can be proposed.
 */
export type WorldModelProposalType = 'LEADERSHIP_APPOINTMENT' | 'LEADERSHIP_REMOVAL' | 'REGIME_CHANGE' | 'GOVERNMENT_RESHUFFLE' | 'SECURITY_CONTROL_CHANGE' | 'TERRITORIAL_CONTROL_CHANGE' | 'INSTITUTIONAL_REALIGNMENT';
/**
 * Proposal status lifecycle.
 */
export type ProposalStatus = 'proposed' | 'approved' | 'promoted' | 'rejected';
/**
 * Confidence levels for proposals.
 */
export type ProposalConfidence = 'low' | 'medium' | 'high';
/**
 * Auto-review flags (ADVISORY ONLY - never auto-change status).
 */
export type AutoReviewFlag = 'SINGLE_SOURCE_ONLY' | 'ACTING_ROLE' | 'UNCLEAR_EFFECTIVE_DATE' | 'ROLE_ALREADY_OCCUPIED' | 'REGIME_CHANGE_HIGH_RISK' | 'LOW_SOURCE_RELIABILITY' | 'CONFLICTING_PRIOR_INTEL' | 'ACTOR_NOT_IN_WORLD_MODEL' | 'ORG_NOT_IN_WORLD_MODEL' | 'PROVISIONAL_STATUS_NOTED' | 'MULTIPLE_ROLES_CLAIMED';
/** Minimum source reliability to emit a proposal */
export declare const PROPOSAL_EMISSION_RELIABILITY_THRESHOLD = 0.5;
/** Storage path pattern */
export declare const PROPOSAL_STORAGE_PATH = "world_model_proposals/{country}/{yyyy-mm}/{proposalId}";
/** Valid proposal types array */
export declare const VALID_PROPOSAL_TYPES: WorldModelProposalType[];
export declare function isValidProposalType(type: string): type is WorldModelProposalType;
export declare function isValidStatusTransition(from: ProposalStatus, to: ProposalStatus): boolean;
//# sourceMappingURL=types-enums.d.ts.map