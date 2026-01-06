/**
 * PHASE 2.5 - PHASE 2.4 PROPOSAL LOADER
 *
 * Loads and validates Phase 2.4 proposals for promotion.
 *
 * VALIDATION REQUIREMENTS:
 * 1. status is "pending" or "proposed"
 * 2. proposal.phase === "2.4"
 * 3. autoReviewFlags.requiresHumanApproval === true
 * 4. Not already applied
 *
 * @version 2.5.0
 * @phase 2.5
 */
import { Phase24Proposal } from '../phase-2-4-osint/types';
import { Phase24ValidationResult } from './types';
/**
 * Load a Phase 2.4 proposal by ID.
 *
 * @param proposalId - The proposal ID
 * @returns Proposal or null if not found
 */
export declare function loadPhase24Proposal(proposalId: string): Promise<Phase24Proposal | null>;
/**
 * Validate a Phase 2.4 proposal for promotion.
 *
 * REQUIREMENTS (ALL must pass):
 * 1. status is "pending" or "proposed"
 * 2. phase === "2.4"
 * 3. autoReviewFlags.requiresHumanApproval === true
 * 4. Has at least one prepared action
 * 5. Not already applied
 */
export declare function validatePhase24ProposalForPromotion(proposal: Phase24Proposal): Phase24ValidationResult;
/**
 * Check if a proposal has already been applied.
 */
export declare function isProposalAlreadyApplied(proposalId: string): Promise<boolean>;
/**
 * Update proposal status to "applied".
 */
export declare function markProposalAsApplied(proposalId: string, promotionId: string, promotedBy: {
    uid: string;
    role: string;
}): Promise<void>;
/**
 * List all pending Phase 2.4 proposals.
 */
export declare function listPendingPhase24Proposals(): Promise<Phase24Proposal[]>;
//# sourceMappingURL=phase24-proposal-loader.d.ts.map