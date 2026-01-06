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

import { getDb } from '../../../utils';
import { logger } from 'firebase-functions';
import { Phase24Proposal } from '../phase-2-4-osint/types';
import {
  Phase24ValidationResult,
  PHASE_24_PROPOSALS_PATH,
  PROMOTABLE_STATUSES
} from './types';

// ═══════════════════════════════════════════════════════════════════════════════
// PROPOSAL LOADING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Load a Phase 2.4 proposal by ID.
 * 
 * @param proposalId - The proposal ID
 * @returns Proposal or null if not found
 */
export async function loadPhase24Proposal(
  proposalId: string
): Promise<Phase24Proposal | null> {
  if (!proposalId || typeof proposalId !== 'string') {
    return null;
  }
  
  try {
    const db = getDb();
    const path = `${PHASE_24_PROPOSALS_PATH}/${proposalId}`;
    
    const snapshot = await db.ref(path).once('value');
    
    if (!snapshot.exists()) {
      logger.warn(`[PHASE 2.5] Proposal not found: ${proposalId}`);
      return null;
    }
    
    return snapshot.val() as Phase24Proposal;
    
  } catch (error: any) {
    logger.error(`[PHASE 2.5] Failed to load proposal ${proposalId}: ${error.message}`);
    return null;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROPOSAL VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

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
export function validatePhase24ProposalForPromotion(
  proposal: Phase24Proposal
): Phase24ValidationResult {
  const errors: string[] = [];
  
  // GATE 1: Status must be pending or proposed
  if (!PROMOTABLE_STATUSES.includes(proposal.status as any)) {
    errors.push(
      `Invalid status: "${proposal.status}". ` +
      `Must be one of: ${PROMOTABLE_STATUSES.join(', ')}`
    );
  }
  
  // GATE 2: Phase must be 2.4
  if (proposal.phase !== '2.4') {
    errors.push(
      `Invalid phase: "${proposal.phase}". ` +
      `Only Phase 2.4 proposals can be promoted via Phase 2.5`
    );
  }
  
  // GATE 3: Must require human approval
  if (!proposal.autoReviewFlags?.requiresHumanApproval) {
    errors.push(
      `autoReviewFlags.requiresHumanApproval must be true. ` +
      `Automatic promotion is forbidden.`
    );
  }
  
  // GATE 4: Must have prepared actions
  if (!proposal.preparedActions || proposal.preparedActions.length === 0) {
    errors.push('Proposal has no prepared actions');
  }
  
  // GATE 5: Must have proposalId
  if (!proposal.proposalId) {
    errors.push('Missing proposalId');
  }
  
  // GATE 6: Must be synthetic (Phase 2.4 invariant)
  if (proposal.synthetic !== true) {
    errors.push('Proposal must be synthetic (Phase 2.4 invariant)');
  }
  
  // Validate prepared actions
  if (proposal.preparedActions) {
    for (let i = 0; i < proposal.preparedActions.length; i++) {
      const action = proposal.preparedActions[i];
      const actionErrors = validatePhase24Action(action, i);
      errors.push(...actionErrors);
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Validate a single Phase 2.4 prepared action.
 */
function validatePhase24Action(
  action: any,
  index: number
): string[] {
  const errors: string[] = [];
  const prefix = `Action[${index}]`;
  
  if (!action) {
    errors.push(`${prefix}: action is null/undefined`);
    return errors;
  }
  
  // Must have actionType
  if (!action.actionType) {
    errors.push(`${prefix}: missing actionType`);
  }
  
  // Must have targetPath
  if (!action.targetPath) {
    errors.push(`${prefix}: missing targetPath`);
  } else {
    // targetPath must be under /world_model/
    if (!action.targetPath.includes('world_model')) {
      errors.push(`${prefix}: targetPath must be under /world_model/`);
    }
  }
  
  // For UPDATE_ROLE, must have proposedValue
  if (action.actionType === 'UPDATE_ROLE') {
    if (!action.proposedValue) {
      errors.push(`${prefix}: UPDATE_ROLE requires proposedValue`);
    }
  }
  
  return errors;
}

// ═══════════════════════════════════════════════════════════════════════════════
// STATUS CHECKING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Check if a proposal has already been applied.
 */
export async function isProposalAlreadyApplied(
  proposalId: string
): Promise<boolean> {
  try {
    const db = getDb();
    const path = `${PHASE_24_PROPOSALS_PATH}/${proposalId}`;
    
    const snapshot = await db.ref(`${path}/status`).once('value');
    
    if (!snapshot.exists()) {
      return false;
    }
    
    return snapshot.val() === 'applied';
    
  } catch {
    return false;
  }
}

/**
 * Update proposal status to "applied".
 */
export async function markProposalAsApplied(
  proposalId: string,
  promotionId: string,
  promotedBy: { uid: string; role: string }
): Promise<void> {
  const db = getDb();
  const path = `${PHASE_24_PROPOSALS_PATH}/${proposalId}`;
  
  await db.ref(path).update({
    status: 'applied',
    appliedAt: new Date().toISOString(),
    appliedBy: promotedBy,
    promotionId
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// LISTING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * List all pending Phase 2.4 proposals.
 */
export async function listPendingPhase24Proposals(): Promise<Phase24Proposal[]> {
  try {
    const db = getDb();
    const snapshot = await db.ref(PHASE_24_PROPOSALS_PATH).once('value');
    
    if (!snapshot.exists()) {
      return [];
    }
    
    const proposals: Phase24Proposal[] = [];
    
    snapshot.forEach((child) => {
      const proposal = child.val() as Phase24Proposal;
      if (proposal.status === 'pending' || proposal.status === 'proposed') {
        proposals.push(proposal);
      }
    });
    
    return proposals;
    
  } catch (error: any) {
    logger.error(`[PHASE 2.5] Failed to list proposals: ${error.message}`);
    return [];
  }
}
