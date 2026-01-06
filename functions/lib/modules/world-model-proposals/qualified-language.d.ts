/**
 * WORLD MODEL - QUALIFIED LANGUAGE
 *
 * Templates and functions for generating qualified language when referencing proposals.
 *
 * LANGUAGE RULES:
 * - proposed: "recent reporting suggests..."
 * - approved: "approved but provisional..."
 * - promoted: treated as canonical fact
 * - rejected: ignored entirely
 *
 * @version 1.0.0
 */
import { WorldModelProposal } from './types-proposal';
import { ProposalStatus, WorldModelProposalType } from './types-enums';
export declare const PROPOSAL_LANGUAGE: Record<ProposalStatus, {
    prefix: string;
    suffix: string;
    confidence: string;
}>;
export declare const PROPOSAL_TYPE_DESCRIPTIONS: Record<WorldModelProposalType, string>;
export declare function generateProposalReference(proposal: WorldModelProposal): string | null;
export declare function generateProposalContextBlock(proposals: WorldModelProposal[]): string;
//# sourceMappingURL=qualified-language.d.ts.map