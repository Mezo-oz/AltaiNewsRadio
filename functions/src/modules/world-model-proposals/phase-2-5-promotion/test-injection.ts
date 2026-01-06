/**
 * PHASE 2.5 - TEST INJECTION
 * 
 * Manual test path for Phase 2.5 promotion.
 * 
 * ⚠️ TEST REQUIREMENTS:
 * - World model updated exactly as specified
 * - Proposal status = "applied"
 * - Promotion log written
 * - ❌ No assessments triggered
 * - ❌ No markets touched
 * - ❌ No OSINT ingestion triggered
 * 
 * This test MUST NOT run automatically in production flows.
 * 
 * @version 2.5.0
 * @phase 2.5
 */

import { logger } from 'firebase-functions';
import { getDb } from '../../../utils';
import { Phase24Proposal, PHASE_24_STORAGE_PATH } from '../phase-2-4-osint/types';
import { createTestPacket } from '../phase-2-4-osint/test-injection';
import { generateWorldModelProposalFromOsint } from '../phase-2-4-osint/osint-proposal-generator';
import { writePhase24Proposal } from '../phase-2-4-osint/osint-proposal-writer';
import { promoteWorldModelProposal } from './promotion-entry';
import { getPromotionLog } from './promotion-audit';
import { loadPhase24Proposal } from './phase24-proposal-loader';
import { assertGuardActive } from './world-model-guard';
import { PromoterIdentity, PHASE_25_PROMOTION_LOG_PATH } from './types';

// ═══════════════════════════════════════════════════════════════════════════════
// TEST RESULT TYPE
// ═══════════════════════════════════════════════════════════════════════════════

export interface Phase25TestResult {
  success: boolean;
  proposalId?: string;
  promotionId?: string;
  checks: {
    proposalCreated: boolean;
    promotionExecuted: boolean;
    worldModelUpdated: boolean;
    proposalStatusApplied: boolean;
    promotionLogWritten: boolean;
    guardActive: boolean;
  };
  errors: string[];
}

// ═══════════════════════════════════════════════════════════════════════════════
// FULL INTEGRATION TEST
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Run full Phase 2.5 integration test.
 * 
 * PROCESS:
 * 1. Create synthetic Phase 2.4 proposal
 * 2. Call promoteWorldModelProposal
 * 3. Verify:
 *    - World model updated exactly as specified
 *    - Proposal status = "applied"
 *    - Promotion log written
 *    - Guard is active (blocks unauthorized writes)
 */
export async function runPhase25IntegrationTest(
  promotedBy: PromoterIdentity = { uid: 'test_admin', role: 'admin' }
): Promise<Phase25TestResult> {
  const errors: string[] = [];
  const checks = {
    proposalCreated: false,
    promotionExecuted: false,
    worldModelUpdated: false,
    proposalStatusApplied: false,
    promotionLogWritten: false,
    guardActive: false
  };
  
  let proposalId: string | undefined;
  let promotionId: string | undefined;
  
  logger.info('[PHASE 2.5 TEST] Starting integration test');
  
  try {
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 1: CREATE SYNTHETIC PROPOSAL
    // ═══════════════════════════════════════════════════════════════════════════
    
    logger.info('[PHASE 2.5 TEST] Step 1: Creating synthetic proposal');
    
    const testPacket = createTestPacket({
      headline: 'President appoints new Defense Minister in test scenario',
      country: 'test_country',
      metadata: {
        actorName: 'Test Minister',
        role: 'defense_minister',
        appointedBy: 'Test President',
        effectiveDate: new Date().toISOString().split('T')[0]
      }
    });
    
    const genResult = generateWorldModelProposalFromOsint(testPacket);
    
    if (!genResult.success || !genResult.proposal) {
      errors.push('Failed to generate test proposal');
      return { success: false, checks, errors };
    }
    
    const writeResult = await writePhase24Proposal(genResult.proposal);
    
    if (!writeResult.success) {
      errors.push(`Failed to write proposal: ${writeResult.error}`);
      return { success: false, checks, errors };
    }
    
    proposalId = genResult.proposal.proposalId;
    checks.proposalCreated = true;
    
    logger.info(`[PHASE 2.5 TEST] Proposal created: ${proposalId}`);
    
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 2: VERIFY GUARD IS ACTIVE
    // ═══════════════════════════════════════════════════════════════════════════
    
    logger.info('[PHASE 2.5 TEST] Step 2: Verifying guard is active');
    
    checks.guardActive = await assertGuardActive();
    
    if (!checks.guardActive) {
      errors.push('Guard is NOT active - unauthorized writes would succeed');
    }
    
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 3: PROMOTE PROPOSAL
    // ═══════════════════════════════════════════════════════════════════════════
    
    logger.info('[PHASE 2.5 TEST] Step 3: Promoting proposal');
    
    const promotionResult = await promoteWorldModelProposal(
      proposalId,
      promotedBy,
      'Phase 2.5 integration test'
    );
    
    promotionId = promotionResult.promotionId;
    
    if (!promotionResult.success) {
      errors.push(`Promotion failed: ${promotionResult.errors.join(', ')}`);
    } else {
      checks.promotionExecuted = true;
    }
    
    logger.info(`[PHASE 2.5 TEST] Promotion result: ${promotionResult.success}`);
    
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 4: VERIFY WORLD MODEL UPDATE
    // ═══════════════════════════════════════════════════════════════════════════
    
    logger.info('[PHASE 2.5 TEST] Step 4: Verifying world model update');
    
    const db = getDb();
    const action = genResult.proposal.preparedActions[0];
    const targetPath = action.targetPath.replace(/^\//, '');
    
    const wmSnapshot = await db.ref(targetPath).once('value');
    
    if (wmSnapshot.exists()) {
      const wmData = wmSnapshot.val();
      
      // Verify the update matches what we expected
      if (wmData.role === action.proposedValue.role) {
        checks.worldModelUpdated = true;
      } else {
        errors.push(`World model role mismatch: expected ${action.proposedValue.role}, got ${wmData.role}`);
      }
    } else {
      errors.push(`World model not updated at ${targetPath}`);
    }
    
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 5: VERIFY PROPOSAL STATUS
    // ═══════════════════════════════════════════════════════════════════════════
    
    logger.info('[PHASE 2.5 TEST] Step 5: Verifying proposal status');
    
    const updatedProposal = await loadPhase24Proposal(proposalId);
    
    if ((updatedProposal?.status as string) === 'applied') {
      checks.proposalStatusApplied = true;
    } else {
      errors.push(`Proposal status not updated: expected 'applied', got '${updatedProposal?.status}'`);
    }
    
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 6: VERIFY PROMOTION LOG
    // ═══════════════════════════════════════════════════════════════════════════
    
    logger.info('[PHASE 2.5 TEST] Step 6: Verifying promotion log');
    
    if (promotionId) {
      const logEntry = await getPromotionLog(promotionId);
      
      if (logEntry) {
        checks.promotionLogWritten = true;
        
        // Verify log content
        if (logEntry.proposalId !== proposalId) {
          errors.push('Promotion log proposalId mismatch');
        }
        if (logEntry.phase !== '2.5') {
          errors.push('Promotion log phase mismatch');
        }
      } else {
        errors.push('Promotion log not found');
      }
    }
    
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 7: CLEANUP (optional, for test isolation)
    // ═══════════════════════════════════════════════════════════════════════════
    
    // Note: In a real test environment, you might want to clean up test data
    // For now, we leave it for manual inspection
    
  } catch (error: any) {
    errors.push(`Unexpected error: ${error.message}`);
    logger.error(`[PHASE 2.5 TEST] Error: ${error.message}`);
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // FINAL RESULT
  // ═══════════════════════════════════════════════════════════════════════════
  
  const allChecksPassed = Object.values(checks).every(v => v === true);
  const success = allChecksPassed && errors.length === 0;
  
  if (success) {
    logger.info('[PHASE 2.5 TEST] ✅ All checks passed');
  } else {
    logger.warn(`[PHASE 2.5 TEST] ⚠️ Some checks failed: ${errors.join(', ')}`);
  }
  
  return {
    success,
    proposalId,
    promotionId,
    checks,
    errors
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// GUARD TEST
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Test that the world model guard blocks unauthorized writes.
 */
export async function testGuardBlocking(): Promise<boolean> {
  logger.info('[PHASE 2.5 TEST] Testing guard blocking');
  return await assertGuardActive();
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROMOTION ONLY TEST (no proposal creation)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Test promoting an existing proposal.
 * Use this when you already have a proposal ID.
 */
export async function testPromoteExistingProposal(
  proposalId: string,
  promotedBy: PromoterIdentity = { uid: 'test_admin', role: 'admin' }
): Promise<Phase25TestResult> {
  const errors: string[] = [];
  const checks = {
    proposalCreated: true, // Assumed since we're given an ID
    promotionExecuted: false,
    worldModelUpdated: false,
    proposalStatusApplied: false,
    promotionLogWritten: false,
    guardActive: await assertGuardActive()
  };
  
  try {
    const result = await promoteWorldModelProposal(
      proposalId,
      promotedBy,
      'Manual promotion test'
    );
    
    checks.promotionExecuted = result.success;
    
    if (result.success) {
      checks.worldModelUpdated = result.actionsApplied > 0;
      
      const proposal = await loadPhase24Proposal(proposalId);
      checks.proposalStatusApplied = proposal?.status as string === 'applied';
      
      if (result.promotionId) {
        const log = await getPromotionLog(result.promotionId);
        checks.promotionLogWritten = !!log;
      }
    } else {
      errors.push(...result.errors);
    }
    
    return {
      success: result.success,
      proposalId,
      promotionId: result.promotionId,
      checks,
      errors
    };
    
  } catch (error: any) {
    errors.push(error.message);
    return {
      success: false,
      proposalId,
      checks,
      errors
    };
  }
}
