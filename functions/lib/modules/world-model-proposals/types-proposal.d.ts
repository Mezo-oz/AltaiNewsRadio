/**
 * WORLD MODEL PROPOSALS - PROPOSAL SCHEMA
 *
 * Complete proposal object definition.
 *
 * @version 1.0.0
 */
import { WorldModelProposalType, ProposalStatus, ProposalConfidence, AutoReviewFlag } from './types-enums';
import { PreparedAction } from './types-actions';
export interface ProposalActorRef {
    id: string;
    name: string;
    existsInWorldModel?: boolean;
}
export interface ProposalOrganizationRef {
    id: string;
    name: string;
    existsInWorldModel?: boolean;
}
/**
 * Complete World Model Proposal object.
 * Proposals are IMMUTABLE once written (except for status).
 */
export interface WorldModelProposal {
    /** Deterministic hash-based ID */
    proposalId: string;
    /** Type of structural change */
    proposalType: WorldModelProposalType;
    /** Country/region this applies to */
    country: string;
    /** Primary actor involved */
    actor: ProposalActorRef;
    /** Organization affected (if applicable) */
    organization?: ProposalOrganizationRef;
    /** Role being assigned/revoked */
    role?: string;
    /** Effective date of the change */
    effectiveDate?: string;
    /** Confidence in this proposal */
    confidence: ProposalConfidence;
    /** OSINT packet IDs that support this proposal */
    sourcePackets: string[];
    /** Assessment ID that generated this proposal */
    assessmentContext?: string;
    /** Pre-computed actions to apply on promotion */
    preparedActions: PreparedAction[];
    /** Current status */
    status: ProposalStatus;
    /** ISO timestamp of creation */
    createdAt: string;
    /** ISO timestamp of last status change */
    statusUpdatedAt?: string;
    /** User who changed status (for audit) */
    statusUpdatedBy?: string;
    /** Human-readable notes */
    notes?: string;
    /** Any flags or warnings */
    flags?: string[];
    /** Content hash for deduplication */
    contentHash?: string;
    /** Non-binding advisory flags */
    autoReviewFlags?: AutoReviewFlag[];
    /**
     * Promotion metadata - ensures exactly-once execution.
     * CAS check: only promote if promotion.promotedAt is null
     */
    promotion?: {
        promotedAt: string;
        promotedBy: string;
        promotionTxId: string;
    };
    /** Whether proposal is locked (immutable after promotion) */
    locked?: boolean;
    lockedAt?: string;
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
    /** Timestamp of the claim */
    claimTimestamp: string;
    /** Assessment ID that generated this */
    assessmentId?: string;
}
export interface ProposalAuditLogEntry {
    proposalId: string;
    timestamp: string;
    action: 'created' | 'status_changed' | 'promoted' | 'sources_added';
    previousStatus?: ProposalStatus;
    newStatus?: ProposalStatus;
    changedBy?: string;
    notes?: string;
}
//# sourceMappingURL=types-proposal.d.ts.map