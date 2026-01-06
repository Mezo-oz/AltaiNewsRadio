/**
 * WORLD MODEL - PROPOSAL GENERATOR
 *
 * Generates proposals from OSINT when structural changes are detected.
 *
 * EMISSION RULES:
 * 1. Claim must be EXPLICIT and DECLARATIVE
 * 2. Change must be STRUCTURAL (not tactical)
 * 3. Source reliability must meet threshold
 * 4. If uncertainty is high → do NOT emit
 *
 * @version 1.0.0
 */
import { ProposalConfidence } from './types-enums';
import { WorldModelProposal, ProposalEmissionContext } from './types-proposal';
export declare function generateProposalId(proposalType: string, country: string, actorId: string, timestamp: string): string;
export declare function generateContentHash(proposal: Partial<WorldModelProposal>): string;
export declare function assessConfidence(sourceReliability: number, hasExplicitClaim: boolean, isProvisional: boolean): ProposalConfidence;
export declare function tryGenerateProposal(context: ProposalEmissionContext, extractedData: {
    actorId: string;
    actorName: string;
    organizationId?: string;
    organizationName?: string;
    role?: string;
    existsInWorldModel?: {
        actor: boolean;
        organization: boolean;
        currentRole?: string;
    };
}): WorldModelProposal | null;
export { detectProposalType, isProvisionalAppointment } from './change-indicators';
//# sourceMappingURL=proposal-generator.d.ts.map