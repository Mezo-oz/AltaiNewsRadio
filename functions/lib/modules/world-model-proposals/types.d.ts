/**
 * WORLD MODEL PROPOSALS - TYPE DEFINITIONS
 *
 * This module defines the types for the World Model Proposal Layer.
 *
 * CORE PRINCIPLES:
 * - Proposals are INERT by default
 * - World models remain canonical until explicit promotion
 * - All changes are auditable and reversible
 * - Human approval is REQUIRED for promotion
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
 * Status can only move forward (proposed → approved → promoted)
 * or be rejected at any point.
 */
export type ProposalStatus = 'proposed' | 'approved' | 'promoted' | 'rejected';
/**
 * Confidence levels for proposals.
 */
export type ProposalConfidence = 'low' | 'medium' | 'high';
/**
 * Auto-review flags (ADVISORY ONLY).
 * These flags help human reviewers but MUST NOT auto-change status.
 * They surface risk and improve discipline without overriding human judgment.
 */
export type AutoReviewFlag = 'SINGLE_SOURCE_ONLY' | 'ACTING_ROLE' | 'UNCLEAR_EFFECTIVE_DATE' | 'ROLE_ALREADY_OCCUPIED' | 'REGIME_CHANGE_HIGH_RISK' | 'LOW_SOURCE_RELIABILITY' | 'CONFLICTING_PRIOR_INTEL' | 'ACTOR_NOT_IN_WORLD_MODEL' | 'ORG_NOT_IN_WORLD_MODEL' | 'PROVISIONAL_STATUS_NOTED' | 'MULTIPLE_ROLES_CLAIMED';
/**
 * Action types that can be prepared for promotion.
 * These are applied to the canonical world model when promoted.
 */
export type PreparedActionType = 'ADD_ACTOR' | 'UPDATE_ACTOR' | 'REMOVE_ACTOR' | 'ASSIGN_ROLE' | 'REVOKE_ROLE' | 'ADD_INSTITUTION' | 'UPDATE_INSTITUTION' | 'UPDATE_FACTION';
/**
 * Base prepared action structure.
 */
export interface PreparedActionBase {
    action: PreparedActionType;
    targetPath?: string;
}
/**
 * Add a new actor to the world model.
 */
export interface AddActorAction extends PreparedActionBase {
    action: 'ADD_ACTOR';
    actorId: string;
    data: {
        name: string;
        country: string;
        type?: 'individual' | 'group';
        faction?: string;
        influence?: string;
        notes?: string;
    };
}
/**
 * Update an existing actor's properties.
 */
export interface UpdateActorAction extends PreparedActionBase {
    action: 'UPDATE_ACTOR';
    actorId: string;
    updates: {
        role?: string;
        status?: 'active' | 'removed' | 'deceased';
        influence?: string;
        faction?: string;
        notes?: string;
    };
}
/**
 * Mark an actor as removed/deceased.
 */
export interface RemoveActorAction extends PreparedActionBase {
    action: 'REMOVE_ACTOR';
    actorId: string;
    reason: string;
    effectiveDate: string;
}
/**
 * Assign a role to an actor within an organization.
 */
export interface AssignRoleAction extends PreparedActionBase {
    action: 'ASSIGN_ROLE';
    actorId: string;
    organizationId: string;
    role: string;
    startDate: string;
    confidence: ProposalConfidence;
    isActing?: boolean;
}
/**
 * Revoke a role from an actor.
 */
export interface RevokeRoleAction extends PreparedActionBase {
    action: 'REVOKE_ROLE';
    actorId: string;
    organizationId: string;
    role: string;
    endDate: string;
    reason?: string;
}
/**
 * Add or update an institution.
 */
export interface UpdateInstitutionAction extends PreparedActionBase {
    action: 'ADD_INSTITUTION' | 'UPDATE_INSTITUTION';
    institutionId: string;
    data: {
        name: string;
        fullName?: string;
        role?: string;
        head?: string;
        influence?: string;
        country: string;
    };
}
/**
 * Update faction information.
 */
export interface UpdateFactionAction extends PreparedActionBase {
    action: 'UPDATE_FACTION';
    factionId: string;
    updates: {
        influence?: string;
        keyMembers?: string[];
        stance?: string;
    };
}
/**
 * Union type for all prepared actions.
 */
export type PreparedAction = AddActorAction | UpdateActorAction | RemoveActorAction | AssignRoleAction | RevokeRoleAction | UpdateInstitutionAction | UpdateFactionAction;
/**
 * Actor reference in a proposal.
 */
export interface ProposalActorRef {
    id: string;
    name: string;
    existsInWorldModel?: boolean;
}
/**
 * Organization reference in a proposal.
 */
export interface ProposalOrganizationRef {
    id: string;
    name: string;
    existsInWorldModel?: boolean;
}
/**
 * Complete World Model Proposal object.
 *
 * This is the authoritative schema for all proposals.
 * Proposals are IMMUTABLE once written (except for status).
 */
export interface WorldModelProposal {
    /** Deterministic hash-based ID */
    proposalId: string;
    /** Type of structural change */
    proposalType: WorldModelProposalType;
    /** Country/region this applies to */
    country: string;
    /** Primary actor involved in the change */
    actor: ProposalActorRef;
    /** Organization affected (if applicable) */
    organization?: ProposalOrganizationRef;
    /** Role being assigned/revoked (if applicable) */
    role?: string;
    /** Effective date of the change (if known) */
    effectiveDate?: string;
    /** Confidence in this proposal */
    confidence: ProposalConfidence;
    /** OSINT packet IDs that support this proposal */
    sourcePackets: string[];
    /** Assessment run that generated this proposal */
    assessmentContext?: string;
    /**
     * Actions to apply when promoted.
     * These are prepared at emission time and executed at promotion time.
     */
    preparedActions: PreparedAction[];
    /** Current status in lifecycle */
    status: ProposalStatus;
    /** ISO timestamp of creation */
    createdAt: string;
    /** ISO timestamp of last status change */
    statusUpdatedAt?: string;
    /** User who changed status (for audit) */
    statusUpdatedBy?: string;
    /** Human-readable notes about this proposal */
    notes?: string;
    /** Any flags or warnings */
    flags?: string[];
    /** Content hash for deduplication */
    contentHash?: string;
    /**
     * Non-binding advisory flags to help human review.
     * These MUST NOT change status automatically.
     * Purpose: Surface risk, improve discipline, inform (not override) human decision.
     */
    autoReviewFlags?: AutoReviewFlag[];
    /** Whether proposal is locked (immutable after promotion) */
    locked?: boolean;
    /** When proposal was locked */
    lockedAt?: string;
    /** Reason for locking */
    lockedReason?: string;
    /** When promotion was executed */
    promotionExecutedAt?: string;
    /** Results of promotion execution */
    promotionResults?: {
        actionsExecuted: number;
        actionsFailed: number;
        errors: string[];
    };
}
/**
 * Context for proposal emission during assessment.
 * Used to determine if a proposal should be emitted.
 */
export interface ProposalEmissionContext {
    /** The OSINT claim text */
    claimText: string;
    /** Source packet ID */
    sourcePacketId: string;
    /** Source reliability score (0-1) */
    sourceReliability: number;
    /** Country/region */
    country: string;
    /** Current assessment context */
    assessmentId?: string;
    /** Timestamp of the claim */
    claimTimestamp: string;
}
/**
 * Minimum reliability threshold for proposal emission.
 * Sources below this threshold will not generate proposals.
 */
export declare const PROPOSAL_EMISSION_RELIABILITY_THRESHOLD = 0.5;
/**
 * Get the Firebase storage path for a proposal.
 * Path format: /world_model_proposals/{country}/{yyyy-mm}/{proposalId}
 */
export declare function getProposalStoragePath(country: string, createdAt: string, proposalId: string): string;
/**
 * Audit log entry for proposal status changes.
 */
export interface ProposalAuditLogEntry {
    proposalId: string;
    timestamp: string;
    action: 'created' | 'status_changed' | 'promoted' | 'rejected';
    previousStatus?: ProposalStatus;
    newStatus: ProposalStatus;
    changedBy?: string;
    notes?: string;
}
/**
 * Check if a proposal type is valid.
 */
export declare function isValidProposalType(type: string): type is WorldModelProposalType;
/**
 * Check if a status transition is valid.
 * Valid transitions:
 * - proposed → approved
 * - proposed → rejected
 * - approved → promoted
 * - approved → rejected
 */
export declare function isValidStatusTransition(from: ProposalStatus, to: ProposalStatus): boolean;
//# sourceMappingURL=types.d.ts.map