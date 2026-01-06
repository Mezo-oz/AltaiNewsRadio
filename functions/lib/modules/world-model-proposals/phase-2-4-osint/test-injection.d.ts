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
import { Phase24OsintPacket } from './types';
/**
 * Create a valid synthetic test packet.
 * All gates will pass with this packet.
 */
export declare function createTestPacket(overrides?: Partial<Phase24OsintPacket>): Phase24OsintPacket;
/**
 * Create test packets for each structural keyword.
 */
export declare function createKeywordTestPackets(): Phase24OsintPacket[];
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
export declare function runTestInjection(packet?: Phase24OsintPacket): Promise<TestInjectionResult>;
/**
 * Test that non-synthetic packets are rejected.
 */
export declare function testNonSyntheticRejection(): boolean;
/**
 * Test that non-structural classifications are rejected.
 */
export declare function testNonStructuralRejection(): boolean;
/**
 * Test that headlines without keywords are rejected.
 */
export declare function testNoKeywordRejection(): boolean;
/**
 * Run all gate tests.
 */
export declare function runGateTests(): {
    nonSyntheticRejection: boolean;
    nonStructuralRejection: boolean;
    noKeywordRejection: boolean;
    allPassed: boolean;
};
//# sourceMappingURL=test-injection.d.ts.map