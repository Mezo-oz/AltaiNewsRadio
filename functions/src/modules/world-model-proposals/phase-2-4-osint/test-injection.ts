/**
 * PHASE 2.4 - TEST INJECTION
 * 
 * Manual synthetic test entry point for Phase 2.4 proposal generation.
 * 
 * ⚠️ TEST REQUIREMENTS (FROM SPEC):
 * - Proposal appears in world_model_proposals_generated/
 * - No assessment writes occur
 * - No world model changes occur
 * - No market iteration occurs
 * 
 * ⚠️ This test MUST NOT run automatically in production flows.
 * 
 * @version 2.4.0
 * @phase 2.4
 */

import { logger } from 'firebase-functions';
import { Phase24OsintPacket, Phase24Proposal, Phase24WriteResult } from './types';
import { generateWorldModelProposalFromOsint, validatePacket } from './osint-proposal-generator';
import { writePhase24Proposal, getPhase24Proposal } from './osint-proposal-writer';
import { STRUCTURAL_KEYWORDS } from './structural-keywords';

// ═══════════════════════════════════════════════════════════════════════════════
// TEST DATA FACTORY
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Create a valid synthetic test packet.
 * All gates will pass with this packet.
 */
export function createTestPacket(overrides?: Partial<Phase24OsintPacket>): Phase24OsintPacket {
  return {
    id: `test_packet_${Date.now()}`,
    synthetic: true,
    classification: 'STRUCTURAL_EVENT',
    headline: 'President appoints new Defense Minister',
    timestamp: new Date().toISOString(),
    country: 'test_country',
    source: 'phase_2_4_test',
    metadata: {
      actorName: 'Test Actor',
      role: 'Defense Minister',
      appointedBy: 'President',
      effectiveDate: new Date().toISOString().split('T')[0]
    },
    ...overrides
  };
}

/**
 * Create test packets for each structural keyword.
 */
export function createKeywordTestPackets(): Phase24OsintPacket[] {
  return STRUCTURAL_KEYWORDS.map((keyword, index) => ({
    id: `test_keyword_${index}_${Date.now()}`,
    synthetic: true,
    classification: 'STRUCTURAL_EVENT' as const,
    headline: `Leader ${keyword} following announcement`,
    timestamp: new Date().toISOString(),
    country: 'test_country',
    source: 'phase_2_4_keyword_test'
  }));
}

// ═══════════════════════════════════════════════════════════════════════════════
// TEST INJECTION ENTRY POINT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Test result for a single injection.
 */
export interface TestInjectionResult {
  success: boolean;
  packetId: string;
  proposalId?: string;
  storagePath?: string;
  verificationPassed?: boolean;
  errors: string[];
}

/**
 * Run a single synthetic test injection.
 * 
 * TEST VERIFICATION:
 * 1. ✅ Proposal appears in world_model_proposals_generated/
 * 2. ✅ No assessment writes (verified by isolation - we don't import/call assessment code)
 * 3. ✅ No world model changes (verified by isolation - we only write to proposals_generated)
 * 4. ✅ No market iteration (verified by isolation - we don't import/call market code)
 * 
 * @param packet - Synthetic OSINT packet (defaults to valid test packet)
 * @returns Test injection result
 */
export async function runTestInjection(
  packet?: Phase24OsintPacket
): Promise<TestInjectionResult> {
  const errors: string[] = [];
  const testPacket = packet || createTestPacket();
  
  logger.info('[PHASE 2.4 TEST] Starting test injection');
  logger.info(`[PHASE 2.4 TEST] Packet ID: ${testPacket.id}`);
  
  // ═══════════════════════════ STEP 1: VALIDATE PACKET ═══════════════════════════
  
  const validationError = validatePacket(testPacket);
  if (validationError) {
    errors.push(`Validation failed: ${validationError}`);
    return {
      success: false,
      packetId: testPacket.id,
      errors
    };
  }
  
  // ═══════════════════════════ STEP 2: GENERATE PROPOSAL ═══════════════════════════
  
  const generationResult = generateWorldModelProposalFromOsint(testPacket);
  
  if (!generationResult.success || !generationResult.proposal) {
    errors.push(`Generation failed: ${generationResult.skipReason || 'unknown'}`);
    return {
      success: false,
      packetId: testPacket.id,
      errors
    };
  }
  
  const proposal = generationResult.proposal;
  logger.info(`[PHASE 2.4 TEST] Proposal generated: ${proposal.proposalId}`);
  
  // ═══════════════════════════ STEP 3: WRITE PROPOSAL ═══════════════════════════
  
  const writeResult = await writePhase24Proposal(proposal);
  
  if (!writeResult.success) {
    errors.push(`Write failed: ${writeResult.error || 'unknown'}`);
    return {
      success: false,
      packetId: testPacket.id,
      proposalId: proposal.proposalId,
      errors
    };
  }
  
  logger.info(`[PHASE 2.4 TEST] Proposal written to: ${writeResult.path}`);
  
  // ═══════════════════════════ STEP 4: VERIFY STORAGE ═══════════════════════════
  
  const storedProposal = await getPhase24Proposal(proposal.proposalId);
  
  if (!storedProposal) {
    errors.push('Verification failed: proposal not found in storage');
    return {
      success: false,
      packetId: testPacket.id,
      proposalId: proposal.proposalId,
      storagePath: writeResult.path,
      verificationPassed: false,
      errors
    };
  }
  
  // Verify required fields
  if (storedProposal.synthetic !== true) {
    errors.push('Verification failed: synthetic flag not set');
  }
  if (storedProposal.status !== 'pending') {
    errors.push('Verification failed: status not "pending"');
  }
  if (storedProposal.phase !== '2.4') {
    errors.push('Verification failed: phase not "2.4"');
  }
  if (storedProposal.sourcePacketId !== testPacket.id) {
    errors.push('Verification failed: sourcePacketId mismatch');
  }
  
  const verificationPassed = errors.length === 0;
  
  if (verificationPassed) {
    logger.info('[PHASE 2.4 TEST] ✅ All verifications passed');
  } else {
    logger.warn(`[PHASE 2.4 TEST] ⚠️ Verification errors: ${errors.join(', ')}`);
  }
  
  return {
    success: verificationPassed,
    packetId: testPacket.id,
    proposalId: proposal.proposalId,
    storagePath: writeResult.path,
    verificationPassed,
    errors
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// GATE TESTING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Test that non-synthetic packets are rejected.
 */
export function testNonSyntheticRejection(): boolean {
  const packet = createTestPacket({ synthetic: false });
  const result = generateWorldModelProposalFromOsint(packet);
  return result.skipped === true && result.skipReason === 'non_synthetic';
}

/**
 * Test that non-structural classifications are rejected.
 */
export function testNonStructuralRejection(): boolean {
  const packet = createTestPacket({ classification: 'TACTICAL_EVENT' });
  const result = generateWorldModelProposalFromOsint(packet);
  return result.skipped === true && result.skipReason === 'non_structural_classification';
}

/**
 * Test that headlines without keywords are rejected.
 */
export function testNoKeywordRejection(): boolean {
  const packet = createTestPacket({ headline: 'Regular news update with no structural change' });
  const result = generateWorldModelProposalFromOsint(packet);
  return result.skipped === true && result.skipReason === 'no_structural_keyword';
}

/**
 * Run all gate tests.
 */
export function runGateTests(): {
  nonSyntheticRejection: boolean;
  nonStructuralRejection: boolean;
  noKeywordRejection: boolean;
  allPassed: boolean;
} {
  const nonSyntheticRejection = testNonSyntheticRejection();
  const nonStructuralRejection = testNonStructuralRejection();
  const noKeywordRejection = testNoKeywordRejection();
  
  return {
    nonSyntheticRejection,
    nonStructuralRejection,
    noKeywordRejection,
    allPassed: nonSyntheticRejection && nonStructuralRejection && noKeywordRejection
  };
}
