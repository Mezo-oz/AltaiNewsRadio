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
import { PromoterIdentity } from './types';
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
export declare function runPhase25IntegrationTest(promotedBy?: PromoterIdentity): Promise<Phase25TestResult>;
/**
 * Test that the world model guard blocks unauthorized writes.
 */
export declare function testGuardBlocking(): Promise<boolean>;
/**
 * Test promoting an existing proposal.
 * Use this when you already have a proposal ID.
 */
export declare function testPromoteExistingProposal(proposalId: string, promotedBy?: PromoterIdentity): Promise<Phase25TestResult>;
//# sourceMappingURL=test-injection.d.ts.map