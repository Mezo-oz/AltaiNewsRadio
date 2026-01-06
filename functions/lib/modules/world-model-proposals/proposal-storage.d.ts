/**
 * WORLD MODEL - PROPOSAL STORAGE
 *
 * Handles persistence of proposals to Firebase RTDB.
 *
 * STORAGE RULES:
 * - Proposals are IMMUTABLE once written (except status)
 * - No overwrites, no deletions
 * - Full audit trail maintained
 *
 * @version 1.0.0
 */
import { WorldModelProposal } from './types-proposal';
import { ProposalStatus } from './types-enums';
export declare function getProposalStoragePath(country: string, createdAt: string, proposalId: string): string;
export declare function writeProposal(proposal: WorldModelProposal): Promise<{
    success: boolean;
    path?: string;
    error?: string;
}>;
export declare function updateProposalStatus(proposalPath: string, newStatus: ProposalStatus, changedBy: string): Promise<{
    success: boolean;
    error?: string;
}>;
export declare function getProposal(path: string): Promise<WorldModelProposal | null>;
export declare function getProposalsByCountry(country: string, options?: {
    limit?: number;
    status?: ProposalStatus;
}): Promise<WorldModelProposal[]>;
export declare function getPendingProposals(country?: string): Promise<WorldModelProposal[]>;
export declare function checkDuplicateProposal(country: string, contentHash: string): Promise<boolean>;
//# sourceMappingURL=proposal-storage.d.ts.map