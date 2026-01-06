"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.createTestPacket = createTestPacket;
exports.createKeywordTestPackets = createKeywordTestPackets;
exports.runTestInjection = runTestInjection;
exports.testNonSyntheticRejection = testNonSyntheticRejection;
exports.testNonStructuralRejection = testNonStructuralRejection;
exports.testNoKeywordRejection = testNoKeywordRejection;
exports.runGateTests = runGateTests;
const firebase_functions_1 = require("firebase-functions");
const osint_proposal_generator_1 = require("./osint-proposal-generator");
const osint_proposal_writer_1 = require("./osint-proposal-writer");
const structural_keywords_1 = require("./structural-keywords");
// ═══════════════════════════════════════════════════════════════════════════════
// TEST DATA FACTORY
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Create a valid synthetic test packet.
 * All gates will pass with this packet.
 */
function createTestPacket(overrides) {
    return Object.assign({ id: `test_packet_${Date.now()}`, synthetic: true, classification: 'STRUCTURAL_EVENT', headline: 'President appoints new Defense Minister', timestamp: new Date().toISOString(), country: 'test_country', source: 'phase_2_4_test', metadata: {
            actorName: 'Test Actor',
            role: 'Defense Minister',
            appointedBy: 'President',
            effectiveDate: new Date().toISOString().split('T')[0]
        } }, overrides);
}
/**
 * Create test packets for each structural keyword.
 */
function createKeywordTestPackets() {
    return structural_keywords_1.STRUCTURAL_KEYWORDS.map((keyword, index) => ({
        id: `test_keyword_${index}_${Date.now()}`,
        synthetic: true,
        classification: 'STRUCTURAL_EVENT',
        headline: `Leader ${keyword} following announcement`,
        timestamp: new Date().toISOString(),
        country: 'test_country',
        source: 'phase_2_4_keyword_test'
    }));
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
async function runTestInjection(packet) {
    const errors = [];
    const testPacket = packet || createTestPacket();
    firebase_functions_1.logger.info('[PHASE 2.4 TEST] Starting test injection');
    firebase_functions_1.logger.info(`[PHASE 2.4 TEST] Packet ID: ${testPacket.id}`);
    // ═══════════════════════════ STEP 1: VALIDATE PACKET ═══════════════════════════
    const validationError = (0, osint_proposal_generator_1.validatePacket)(testPacket);
    if (validationError) {
        errors.push(`Validation failed: ${validationError}`);
        return {
            success: false,
            packetId: testPacket.id,
            errors
        };
    }
    // ═══════════════════════════ STEP 2: GENERATE PROPOSAL ═══════════════════════════
    const generationResult = (0, osint_proposal_generator_1.generateWorldModelProposalFromOsint)(testPacket);
    if (!generationResult.success || !generationResult.proposal) {
        errors.push(`Generation failed: ${generationResult.skipReason || 'unknown'}`);
        return {
            success: false,
            packetId: testPacket.id,
            errors
        };
    }
    const proposal = generationResult.proposal;
    firebase_functions_1.logger.info(`[PHASE 2.4 TEST] Proposal generated: ${proposal.proposalId}`);
    // ═══════════════════════════ STEP 3: WRITE PROPOSAL ═══════════════════════════
    const writeResult = await (0, osint_proposal_writer_1.writePhase24Proposal)(proposal);
    if (!writeResult.success) {
        errors.push(`Write failed: ${writeResult.error || 'unknown'}`);
        return {
            success: false,
            packetId: testPacket.id,
            proposalId: proposal.proposalId,
            errors
        };
    }
    firebase_functions_1.logger.info(`[PHASE 2.4 TEST] Proposal written to: ${writeResult.path}`);
    // ═══════════════════════════ STEP 4: VERIFY STORAGE ═══════════════════════════
    const storedProposal = await (0, osint_proposal_writer_1.getPhase24Proposal)(proposal.proposalId);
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
        firebase_functions_1.logger.info('[PHASE 2.4 TEST] ✅ All verifications passed');
    }
    else {
        firebase_functions_1.logger.warn(`[PHASE 2.4 TEST] ⚠️ Verification errors: ${errors.join(', ')}`);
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
function testNonSyntheticRejection() {
    const packet = createTestPacket({ synthetic: false });
    const result = (0, osint_proposal_generator_1.generateWorldModelProposalFromOsint)(packet);
    return result.skipped === true && result.skipReason === 'non_synthetic';
}
/**
 * Test that non-structural classifications are rejected.
 */
function testNonStructuralRejection() {
    const packet = createTestPacket({ classification: 'TACTICAL_EVENT' });
    const result = (0, osint_proposal_generator_1.generateWorldModelProposalFromOsint)(packet);
    return result.skipped === true && result.skipReason === 'non_structural_classification';
}
/**
 * Test that headlines without keywords are rejected.
 */
function testNoKeywordRejection() {
    const packet = createTestPacket({ headline: 'Regular news update with no structural change' });
    const result = (0, osint_proposal_generator_1.generateWorldModelProposalFromOsint)(packet);
    return result.skipped === true && result.skipReason === 'no_structural_keyword';
}
/**
 * Run all gate tests.
 */
function runGateTests() {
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
//# sourceMappingURL=test-injection.js.map