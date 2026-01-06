/**
 * PHASE 2.5 - PROMOTION ENTRY POINT
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ THIS IS THE ONLY LEGAL WRITER TO /world_model/*
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * This function is the SINGLE CHOKE POINT for world model mutations.
 * After Phase 2.5, it is IMPOSSIBLE to mutate /world_model/* without
 * going through this function.
 *
 * ARCHITECTURAL PRINCIPLE:
 * - Proposal generation DESCRIBES change
 * - Promotion AUTHORIZES change
 * - Mutation is ILLEGAL anywhere else
 *
 * @version 2.5.0
 * @phase 2.5
 */
import { PromoterIdentity, Phase25PromotionResult } from './types';
/**
 * Promote a world model proposal.
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * THIS FUNCTION IS THE ONLY LEGAL WRITER TO /world_model/*
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * PROCESS:
 * 1. Load proposal from /world_model_proposals_generated/{proposalId}
 * 2. Validate proposal (status, phase, flags)
 * 3. Enter promotion context (enables guarded writes)
 * 4. Execute all prepared actions (VERBATIM)
 * 5. Write promotion audit log
 * 6. Update proposal status to "applied"
 * 7. Exit promotion context
 *
 * @param proposalId - ID of the Phase 2.4 proposal to promote
 * @param promotedBy - Identity of the promoter (admin/reviewer)
 * @param promotionNote - Optional note for audit trail
 * @returns Promotion result
 */
export declare function promoteWorldModelProposal(proposalId: string, promotedBy: PromoterIdentity, promotionNote?: string): Promise<Phase25PromotionResult>;
export { PromoterIdentity, Phase25PromotionResult } from './types';
//# sourceMappingURL=promotion-entry.d.ts.map