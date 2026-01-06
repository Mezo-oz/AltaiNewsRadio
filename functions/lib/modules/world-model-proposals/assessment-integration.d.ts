/**
 * WORLD MODEL - ASSESSMENT INTEGRATION
 *
 * Functions for assessments to query and merge proposals with world model.
 *
 * PRECEDENCE ORDER:
 * 1. World model facts (canonical)
 * 2. Promoted proposals (canonical)
 * 3. Approved proposals (qualified)
 * 4. Proposed proposals (highly qualified)
 * 5. Raw OSINT
 *
 * @version 1.0.0
 */
import { WorldModelProposal } from './types-proposal';
import { WorldModelProposalType } from './types-enums';
import { generateProposalReference, generateProposalContextBlock } from './qualified-language';
export { generateProposalReference, generateProposalContextBlock };
export declare function getRelevantProposals(options: {
    country: string;
    actorId?: string;
    proposalTypes?: WorldModelProposalType[];
    maxAgeDays?: number;
}): Promise<WorldModelProposal[]>;
export declare function hasRoleChangeProposal(country: string, organizationId: string): Promise<WorldModelProposal | null>;
export interface EffectiveLeadership {
    name: string | null;
    actorId: string | null;
    source: 'world_model' | 'promoted_proposal' | 'approved_proposal' | 'proposed_proposal';
    qualification: 'canonical' | 'approved_provisional' | 'unverified_reporting';
    proposal?: WorldModelProposal;
    isActing?: boolean;
}
export declare function getEffectiveLeadership(country: string, organizationId: string, worldModelHead: string | null): Promise<EffectiveLeadership>;
export declare function formatLeadershipForNarrative(leadership: EffectiveLeadership): string;
export declare function getProposalsForAssessmentContext(country: string): Promise<string>;
//# sourceMappingURL=assessment-integration.d.ts.map