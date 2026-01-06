/**
 * PHASE 2.4 - OSINT PROPOSAL WRITER
 * 
 * Writes generated proposals to Firebase RTDB.
 * 
 * ⚠️ HARD BOUNDARY - STORAGE PATH:
 * Proposals are ONLY written to: /world_model_proposals_generated/{proposalId}
 * 
 * NO OTHER DATABASE WRITES ARE ALLOWED.
 * 
 * @version 2.4.0
 * @phase 2.4
 */

import { logger } from 'firebase-functions';
import { getDb } from '../../../utils';
import {
  Phase24Proposal,
  Phase24WriteResult,
  PHASE_24_STORAGE_PATH
} from './types';

// ═══════════════════════════════════════════════════════════════════════════════
// STORAGE PATH (HARD BOUNDARY)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Get storage path for a proposal.
 * HARD BOUNDARY: Only writes to world_model_proposals_generated/{proposalId}
 * 
 * @param proposalId - Proposal identifier
 * @returns Full RTDB path
 */
function getStoragePath(proposalId: string): string {
  // HARD BOUNDARY - this is the ONLY allowed path
  return `${PHASE_24_STORAGE_PATH}/${proposalId}`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// WRITE OPERATIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Write Phase 2.4 proposal to Firebase RTDB.
 * 
 * HARD CONSTRAINTS:
 * - Only writes to world_model_proposals_generated/{proposalId}
 * - Never overwrites existing proposals
 * - Never writes to world_model (no mutation)
 * - Never writes to assessments
 * - Never writes to markets
 * 
 * @param proposal - Validated Phase 2.4 proposal
 * @returns Write result
 */
export async function writePhase24Proposal(
  proposal: Phase24Proposal
): Promise<Phase24WriteResult> {
  
  // ═══════════════════════════ VALIDATION ═══════════════════════════
  
  // Validate proposal structure
  if (!proposal.proposalId) {
    return {
      success: false,
      error: 'Missing proposalId'
    };
  }
  
  // Enforce synthetic flag
  if (proposal.synthetic !== true) {
    return {
      success: false,
      error: 'Proposal must be synthetic (synthetic !== true)'
    };
  }
  
  // Enforce phase marker
  if (proposal.phase !== '2.4') {
    return {
      success: false,
      error: 'Invalid phase marker (must be "2.4")'
    };
  }
  
  // Enforce pending status
  if (proposal.status !== 'pending') {
    return {
      success: false,
      error: 'Proposal status must be "pending"'
    };
  }
  
  // ═══════════════════════════ STORAGE ═══════════════════════════
  
  try {
    const db = getDb();
    const path = getStoragePath(proposal.proposalId);
    
    // Check for existing proposal (no overwrites)
    const existingSnapshot = await db.ref(path).once('value');
    if (existingSnapshot.exists()) {
      return {
        success: false,
        error: `Proposal ${proposal.proposalId} already exists`
      };
    }
    
    // Write proposal
    await db.ref(path).set(proposal);
    
    // LOG: World model proposal generated
    logger.info(`[PHASE 2.4] World model proposal generated: ${proposal.proposalId}`);
    
    // LOG: No mutation performed (V1 guardrail)
    logger.info('[PHASE 2.4] No mutation performed (V1 guardrail)');
    
    return {
      success: true,
      path,
      proposalId: proposal.proposalId
    };
    
  } catch (error: any) {
    logger.error(`[PHASE 2.4] Write failed: ${error.message}`);
    return {
      success: false,
      error: error.message
    };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// READ OPERATIONS (FOR TESTING/VERIFICATION ONLY)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Get a Phase 2.4 proposal by ID.
 * For testing/verification only.
 * 
 * @param proposalId - Proposal identifier
 * @returns Proposal or null
 */
export async function getPhase24Proposal(
  proposalId: string
): Promise<Phase24Proposal | null> {
  try {
    const db = getDb();
    const path = getStoragePath(proposalId);
    const snapshot = await db.ref(path).once('value');
    
    if (!snapshot.exists()) {
      return null;
    }
    
    return snapshot.val() as Phase24Proposal;
    
  } catch (error: any) {
    logger.error(`[PHASE 2.4] Read failed: ${error.message}`);
    return null;
  }
}

/**
 * List all Phase 2.4 proposals.
 * For testing/verification only.
 * 
 * @param limit - Maximum number to return
 * @returns Array of proposals
 */
export async function listPhase24Proposals(
  limit: number = 100
): Promise<Phase24Proposal[]> {
  try {
    const db = getDb();
    const snapshot = await db.ref(PHASE_24_STORAGE_PATH)
      .limitToLast(limit)
      .once('value');
    
    if (!snapshot.exists()) {
      return [];
    }
    
    const proposals: Phase24Proposal[] = [];
    snapshot.forEach((child) => {
      proposals.push(child.val() as Phase24Proposal);
    });
    
    return proposals;
    
  } catch (error: any) {
    logger.error(`[PHASE 2.4] List failed: ${error.message}`);
    return [];
  }
}
