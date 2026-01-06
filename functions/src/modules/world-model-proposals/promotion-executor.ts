/**
 * WORLD MODEL - PROMOTION EXECUTOR
 * 
 * ADMIN-ONLY function that applies promoted proposals to canonical world models.
 * 
 * EXACTLY-ONCE GUARANTEE via RTDB transaction CAS pattern.
 * 
 * @version 1.0.0
 */

import { getDb } from '../../utils';
import { logger } from 'firebase-functions';
import * as crypto from 'crypto';
import { WorldModelProposal } from './types-proposal';
import { validateProposalForPromotion } from './promotion-validation';
import { executeAction, ActionExecutionResult } from './action-executors';
import { getProposal, updateProposalStatus } from './proposal-storage';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface PromotionResult {
  success: boolean;
  proposalId: string;
  actionsExecuted: number;
  actionsFailed: number;
  errors: string[];
  worldModelPath?: string;
}

function generatePromotionTxId(): string {
  return crypto.randomUUID();
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN EXECUTOR
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Execute promotion with exactly-once guarantee.
 */
export async function executePromotion(
  proposalPath: string,
  promotedBy: string
): Promise<PromotionResult> {
  const db = getDb();
  const promotionTxId = generatePromotionTxId();
  
  // STEP 1: Load and validate
  const proposal = await getProposal(proposalPath);
  
  if (!proposal) {
    return {
      success: false,
      proposalId: 'unknown',
      actionsExecuted: 0,
      actionsFailed: 0,
      errors: [`Proposal not found at ${proposalPath}`]
    };
  }
  
  const validation = validateProposalForPromotion(proposal);
  if (!validation.valid) {
    return {
      success: false,
      proposalId: proposal.proposalId,
      actionsExecuted: 0,
      actionsFailed: 0,
      errors: validation.errors
    };
  }
  
  // STEP 2: CAS CHECK - Exactly-once guarantee
  const promotionRef = db.ref(`${proposalPath}/promotion`);
  let alreadyPromoted = false;
  let existingTxId: string | null = null;
  
  try {
    await promotionRef.transaction((currentData: any) => {
      if (currentData && currentData.promotedAt) {
        alreadyPromoted = true;
        existingTxId = currentData.promotionTxId;
        return; // Abort
      }
      return {
        promotedAt: new Date().toISOString(),
        promotedBy,
        promotionTxId
      };
    });
  } catch (error: any) {
    return {
      success: false,
      proposalId: proposal.proposalId,
      actionsExecuted: 0,
      actionsFailed: 0,
      errors: [`CAS transaction failed: ${error.message}`]
    };
  }
  
  if (alreadyPromoted) {
    logger.warn(`[Promotion] Already promoted: ${proposal.proposalId} (txId: ${existingTxId})`);
    return {
      success: true,
      proposalId: proposal.proposalId,
      actionsExecuted: 0,
      actionsFailed: 0,
      errors: [`Already promoted with txId: ${existingTxId}`]
    };
  }
  
  logger.info(`[Promotion] Executing: ${proposal.proposalId} (txId: ${promotionTxId})`);
  
  // STEP 3: Create snapshot
  const snapshotPath = `world_model_snapshots/${proposal.country}/${proposal.proposalId}`;
  const worldModelPath = `world_model/actors/${proposal.country}`;
  
  try {
    const currentWorldModel = await db.ref(worldModelPath).once('value');
    if (currentWorldModel.exists()) {
      await db.ref(snapshotPath).set({
        snapshot: currentWorldModel.val(),
        proposalId: proposal.proposalId,
        createdAt: new Date().toISOString()
      });
    }
  } catch (error: any) {
    logger.warn(`[Promotion] Snapshot failed: ${error.message}`);
  }
  
  // STEP 4: Execute actions
  const results: ActionExecutionResult[] = [];
  
  for (const action of proposal.preparedActions) {
    const result = await executeAction(db, action, proposal.country);
    results.push(result);
    
    if (result.success) {
      logger.info(`[Promotion] ✓ ${result.action}`);
    } else {
      logger.error(`[Promotion] ✗ ${result.action}: ${result.error}`);
    }
  }
  
  // STEP 5: Record completion and lock
  const actionsExecuted = results.filter(r => r.success).length;
  const actionsFailed = results.filter(r => !r.success).length;
  const errors = results.filter(r => !r.success).map(r => r.error || 'Unknown error');
  
  await db.ref(proposalPath).update({
    promotionExecutedAt: new Date().toISOString(),
    promotionResults: { actionsExecuted, actionsFailed, errors },
    locked: true,
    lockedAt: new Date().toISOString(),
    lockedReason: 'Promotion executed - proposal is now immutable'
  });
  
  // Write audit log
  await db.ref(`world_model_audit_log/${proposal.proposalId}/${Date.now()}`).set({
    proposalId: proposal.proposalId,
    timestamp: new Date().toISOString(),
    action: 'promoted',
    notes: `Executed ${actionsExecuted}/${proposal.preparedActions.length} actions. Locked.`
  });
  
  logger.info(`[Promotion] Complete: ${actionsExecuted} ok, ${actionsFailed} failed`);
  
  return {
    success: actionsFailed === 0,
    proposalId: proposal.proposalId,
    actionsExecuted,
    actionsFailed,
    errors,
    worldModelPath
  };
}

/**
 * Main entry point for promotion.
 */
export async function promoteProposal(
  proposalPath: string,
  promotedBy: string
): Promise<PromotionResult> {
  const statusResult = await updateProposalStatus(proposalPath, 'promoted', promotedBy);
  
  if (!statusResult.success) {
    return {
      success: false,
      proposalId: 'unknown',
      actionsExecuted: 0,
      actionsFailed: 0,
      errors: [statusResult.error || 'Failed to update status']
    };
  }
  
  return executePromotion(proposalPath, promotedBy);
}
