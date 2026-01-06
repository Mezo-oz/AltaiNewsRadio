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

import { logger } from 'firebase-functions';
import { Phase24Proposal } from '../phase-2-4-osint/types';
import {
  PromoterIdentity,
  Phase25PromotionResult,
  PHASE_25_VERSION
} from './types';
import {
  loadPhase24Proposal,
  validatePhase24ProposalForPromotion,
  isProposalAlreadyApplied,
  markProposalAsApplied
} from './phase24-proposal-loader';
import {
  executeAllPhase24Actions,
  countActionResults,
  getActionErrors
} from './phase24-action-executor';
import {
  generatePromotionId,
  writePromotionLog
} from './promotion-audit';
import {
  _enterPromotionContext,
  _exitPromotionContext
} from './world-model-guard';

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN ENTRY POINT
// ═══════════════════════════════════════════════════════════════════════════════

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
export async function promoteWorldModelProposal(
  proposalId: string,
  promotedBy: PromoterIdentity,
  promotionNote?: string
): Promise<Phase25PromotionResult> {
  
  // ═══════════════════════════════════════════════════════════════════════════
  // PRE-FLIGHT CHECKS
  // ═══════════════════════════════════════════════════════════════════════════
  
  // Log request
  logger.info(`[PHASE 2.5] Proposal promotion requested: ${proposalId}`);
  
  // Validate promoter identity
  if (!promotedBy?.uid || !promotedBy?.role) {
    return {
      success: false,
      proposalId,
      actionsApplied: 0,
      actionsFailed: 0,
      errors: ['Invalid promoter identity: uid and role are required']
    };
  }
  
  if (promotedBy.role !== 'admin' && promotedBy.role !== 'reviewer') {
    return {
      success: false,
      proposalId,
      actionsApplied: 0,
      actionsFailed: 0,
      errors: [`Invalid promoter role: "${promotedBy.role}". Must be admin or reviewer`]
    };
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 1: LOAD PROPOSAL
  // ═══════════════════════════════════════════════════════════════════════════
  
  const proposal = await loadPhase24Proposal(proposalId);
  
  if (!proposal) {
    return {
      success: false,
      proposalId,
      actionsApplied: 0,
      actionsFailed: 0,
      errors: [`Proposal not found: ${proposalId}`]
    };
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 2: CHECK IF ALREADY APPLIED
  // ═══════════════════════════════════════════════════════════════════════════
  
  if (await isProposalAlreadyApplied(proposalId)) {
    return {
      success: false,
      proposalId,
      actionsApplied: 0,
      actionsFailed: 0,
      errors: ['Proposal has already been applied']
    };
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 3: VALIDATE PROPOSAL
  // ═══════════════════════════════════════════════════════════════════════════
  
  const validation = validatePhase24ProposalForPromotion(proposal);
  
  if (!validation.valid) {
    return {
      success: false,
      proposalId,
      actionsApplied: 0,
      actionsFailed: 0,
      errors: validation.errors
    };
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 4: GENERATE PROMOTION ID
  // ═══════════════════════════════════════════════════════════════════════════
  
  const promotionId = generatePromotionId();
  
  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 5: ENTER PROMOTION CONTEXT & EXECUTE ACTIONS
  // ═══════════════════════════════════════════════════════════════════════════
  
  let actionResults;
  
  try {
    // Enter promotion context - enables guarded world model writes
    _enterPromotionContext(promotionId);
    
    // Execute all prepared actions
    actionResults = await executeAllPhase24Actions(proposal.preparedActions);
    
  } catch (error: any) {
    // Ensure we exit context even on error
    _exitPromotionContext();
    
    logger.error(`[PHASE 2.5] Execution failed: ${error.message}`);
    
    return {
      success: false,
      proposalId,
      promotionId,
      actionsApplied: 0,
      actionsFailed: proposal.preparedActions.length,
      errors: [error.message]
    };
    
  } finally {
    // Exit promotion context
    _exitPromotionContext();
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 6: ANALYZE RESULTS
  // ═══════════════════════════════════════════════════════════════════════════
  
  const { succeeded, failed } = countActionResults(actionResults);
  const errors = getActionErrors(actionResults);
  
  // Log results
  logger.info(`[PHASE 2.5] Applied ${succeeded} world model actions`);
  
  if (failed > 0) {
    logger.warn(`[PHASE 2.5] ${failed} actions failed: ${errors.join(', ')}`);
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 7: WRITE PROMOTION AUDIT LOG
  // ═══════════════════════════════════════════════════════════════════════════
  
  const logResult = await writePromotionLog(
    promotionId,
    proposalId,
    actionResults,
    promotedBy,
    promotionNote
  );
  
  if (!logResult.success) {
    logger.error(`[PHASE 2.5] Failed to write promotion log: ${logResult.error}`);
    // Continue anyway - the world model was updated
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 8: UPDATE PROPOSAL STATUS
  // ═══════════════════════════════════════════════════════════════════════════
  
  try {
    await markProposalAsApplied(proposalId, promotionId, promotedBy);
  } catch (error: any) {
    logger.error(`[PHASE 2.5] Failed to mark proposal as applied: ${error.message}`);
    // Continue anyway - the world model was updated
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // STEP 9: RETURN RESULT
  // ═══════════════════════════════════════════════════════════════════════════
  
  const success = failed === 0;
  
  logger.info(
    `[PHASE 2.5] Promotion complete: ${proposalId} → ${promotionId} ` +
    `(${succeeded} ok, ${failed} failed)`
  );
  
  return {
    success,
    proposalId,
    promotionId,
    actionsApplied: succeeded,
    actionsFailed: failed,
    errors,
    appliedAt: new Date().toISOString()
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// RE-EXPORTS FOR CONVENIENCE
// ═══════════════════════════════════════════════════════════════════════════════

export { PromoterIdentity, Phase25PromotionResult } from './types';
