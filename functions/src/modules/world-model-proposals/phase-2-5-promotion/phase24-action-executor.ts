/**
 * PHASE 2.5 - PHASE 2.4 ACTION EXECUTOR
 * 
 * Executes Phase 2.4 prepared actions using the guarded write path.
 * 
 * EXECUTION RULES (STRICT):
 * - Apply only the proposal's preparedActions
 * - No inference
 * - No merging
 * - No recomputation
 * - No side effects
 * - No additional writes
 * 
 * Each action is executed VERBATIM.
 * 
 * @version 2.5.0
 * @phase 2.5
 */

import { logger } from 'firebase-functions';
import { Phase24PreparedAction } from '../phase-2-4-osint/types';
import {
  guardedWorldModelWrite,
  normalizeWorldModelPath
} from './world-model-guard';
import { AppliedActionRecord } from './types';

// ═══════════════════════════════════════════════════════════════════════════════
// ACTION EXECUTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Execute a single Phase 2.4 prepared action.
 * 
 * Uses the guarded write path - will throw if not in promotion context.
 * 
 * VERBATIM EXECUTION:
 * - No inference
 * - No merging
 * - No recomputation
 * - Exactly what the action specifies
 */
export async function executePhase24Action(
  action: Phase24PreparedAction,
  index: number
): Promise<AppliedActionRecord> {
  const startTime = Date.now();
  
  try {
    // Normalize the target path
    const normalizedPath = normalizeWorldModelPath(action.targetPath);
    
    // Execute based on action type
    switch (action.actionType) {
      case 'UPDATE_ROLE':
        await executeUpdateRoleAction(normalizedPath, action);
        break;
        
      default:
        throw new Error(`Unknown action type: ${action.actionType}`);
    }
    
    const duration = Date.now() - startTime;
    logger.info(`[PHASE 2.5] Action[${index}] ${action.actionType} completed in ${duration}ms`);
    
    return {
      actionType: action.actionType,
      targetPath: normalizedPath,
      success: true
    };
    
  } catch (error: any) {
    logger.error(`[PHASE 2.5] Action[${index}] ${action.actionType} failed: ${error.message}`);
    
    return {
      actionType: action.actionType,
      targetPath: action.targetPath,
      success: false,
      error: error.message
    };
  }
}

/**
 * Execute UPDATE_ROLE action.
 * 
 * Sets the proposedValue at the target path.
 * VERBATIM - no merging with existing data.
 */
async function executeUpdateRoleAction(
  normalizedPath: string,
  action: Phase24PreparedAction
): Promise<void> {
  // Build the update data
  const updateData = {
    ...action.proposedValue,
    updatedAt: new Date().toISOString(),
    updatedBy: 'phase_2_5_promotion',
    promotionPhase: '2.5'
  };
  
  // Execute via guarded write
  await guardedWorldModelWrite(normalizedPath, updateData, 'update');
}

// ═══════════════════════════════════════════════════════════════════════════════
// BATCH EXECUTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Execute all prepared actions for a proposal.
 * 
 * ATOMIC: All actions must succeed for promotion to be considered successful.
 * However, we execute all and report failures rather than stopping early.
 */
export async function executeAllPhase24Actions(
  actions: Phase24PreparedAction[]
): Promise<AppliedActionRecord[]> {
  const results: AppliedActionRecord[] = [];
  
  for (let i = 0; i < actions.length; i++) {
    const result = await executePhase24Action(actions[i], i);
    results.push(result);
  }
  
  return results;
}

/**
 * Check if all actions succeeded.
 */
export function allActionsSucceeded(results: AppliedActionRecord[]): boolean {
  return results.every(r => r.success);
}

/**
 * Count successful/failed actions.
 */
export function countActionResults(results: AppliedActionRecord[]): {
  succeeded: number;
  failed: number;
} {
  return {
    succeeded: results.filter(r => r.success).length,
    failed: results.filter(r => !r.success).length
  };
}

/**
 * Get error messages from failed actions.
 */
export function getActionErrors(results: AppliedActionRecord[]): string[] {
  return results
    .filter(r => !r.success && r.error)
    .map(r => `${r.actionType}: ${r.error}`);
}
