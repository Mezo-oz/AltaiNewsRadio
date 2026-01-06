"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.runPhase25IntegrationTest = runPhase25IntegrationTest;
exports.testGuardBlocking = testGuardBlocking;
exports.testPromoteExistingProposal = testPromoteExistingProposal;
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../../../utils");
const test_injection_1 = require("../phase-2-4-osint/test-injection");
const osint_proposal_generator_1 = require("../phase-2-4-osint/osint-proposal-generator");
const osint_proposal_writer_1 = require("../phase-2-4-osint/osint-proposal-writer");
const promotion_entry_1 = require("./promotion-entry");
const promotion_audit_1 = require("./promotion-audit");
const phase24_proposal_loader_1 = require("./phase24-proposal-loader");
const world_model_guard_1 = require("./world-model-guard");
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
async function runPhase25IntegrationTest(promotedBy = { uid: 'test_admin', role: 'admin' }) {
    const errors = [];
    const checks = {
        proposalCreated: false,
        promotionExecuted: false,
        worldModelUpdated: false,
        proposalStatusApplied: false,
        promotionLogWritten: false,
        guardActive: false
    };
    let proposalId;
    let promotionId;
    firebase_functions_1.logger.info('[PHASE 2.5 TEST] Starting integration test');
    try {
        // ═══════════════════════════════════════════════════════════════════════════
        // STEP 1: CREATE SYNTHETIC PROPOSAL
        // ═══════════════════════════════════════════════════════════════════════════
        firebase_functions_1.logger.info('[PHASE 2.5 TEST] Step 1: Creating synthetic proposal');
        const testPacket = (0, test_injection_1.createTestPacket)({
            headline: 'President appoints new Defense Minister in test scenario',
            country: 'test_country',
            metadata: {
                actorName: 'Test Minister',
                role: 'defense_minister',
                appointedBy: 'Test President',
                effectiveDate: new Date().toISOString().split('T')[0]
            }
        });
        const genResult = (0, osint_proposal_generator_1.generateWorldModelProposalFromOsint)(testPacket);
        if (!genResult.success || !genResult.proposal) {
            errors.push('Failed to generate test proposal');
            return { success: false, checks, errors };
        }
        const writeResult = await (0, osint_proposal_writer_1.writePhase24Proposal)(genResult.proposal);
        if (!writeResult.success) {
            errors.push(`Failed to write proposal: ${writeResult.error}`);
            return { success: false, checks, errors };
        }
        proposalId = genResult.proposal.proposalId;
        checks.proposalCreated = true;
        firebase_functions_1.logger.info(`[PHASE 2.5 TEST] Proposal created: ${proposalId}`);
        // ═══════════════════════════════════════════════════════════════════════════
        // STEP 2: VERIFY GUARD IS ACTIVE
        // ═══════════════════════════════════════════════════════════════════════════
        firebase_functions_1.logger.info('[PHASE 2.5 TEST] Step 2: Verifying guard is active');
        checks.guardActive = await (0, world_model_guard_1.assertGuardActive)();
        if (!checks.guardActive) {
            errors.push('Guard is NOT active - unauthorized writes would succeed');
        }
        // ═══════════════════════════════════════════════════════════════════════════
        // STEP 3: PROMOTE PROPOSAL
        // ═══════════════════════════════════════════════════════════════════════════
        firebase_functions_1.logger.info('[PHASE 2.5 TEST] Step 3: Promoting proposal');
        const promotionResult = await (0, promotion_entry_1.promoteWorldModelProposal)(proposalId, promotedBy, 'Phase 2.5 integration test');
        promotionId = promotionResult.promotionId;
        if (!promotionResult.success) {
            errors.push(`Promotion failed: ${promotionResult.errors.join(', ')}`);
        }
        else {
            checks.promotionExecuted = true;
        }
        firebase_functions_1.logger.info(`[PHASE 2.5 TEST] Promotion result: ${promotionResult.success}`);
        // ═══════════════════════════════════════════════════════════════════════════
        // STEP 4: VERIFY WORLD MODEL UPDATE
        // ═══════════════════════════════════════════════════════════════════════════
        firebase_functions_1.logger.info('[PHASE 2.5 TEST] Step 4: Verifying world model update');
        const db = (0, utils_1.getDb)();
        const action = genResult.proposal.preparedActions[0];
        const targetPath = action.targetPath.replace(/^\//, '');
        const wmSnapshot = await db.ref(targetPath).once('value');
        if (wmSnapshot.exists()) {
            const wmData = wmSnapshot.val();
            // Verify the update matches what we expected
            if (wmData.role === action.proposedValue.role) {
                checks.worldModelUpdated = true;
            }
            else {
                errors.push(`World model role mismatch: expected ${action.proposedValue.role}, got ${wmData.role}`);
            }
        }
        else {
            errors.push(`World model not updated at ${targetPath}`);
        }
        // ═══════════════════════════════════════════════════════════════════════════
        // STEP 5: VERIFY PROPOSAL STATUS
        // ═══════════════════════════════════════════════════════════════════════════
        firebase_functions_1.logger.info('[PHASE 2.5 TEST] Step 5: Verifying proposal status');
        const updatedProposal = await (0, phase24_proposal_loader_1.loadPhase24Proposal)(proposalId);
        if ((updatedProposal === null || updatedProposal === void 0 ? void 0 : updatedProposal.status) === 'applied') {
            checks.proposalStatusApplied = true;
        }
        else {
            errors.push(`Proposal status not updated: expected 'applied', got '${updatedProposal === null || updatedProposal === void 0 ? void 0 : updatedProposal.status}'`);
        }
        // ═══════════════════════════════════════════════════════════════════════════
        // STEP 6: VERIFY PROMOTION LOG
        // ═══════════════════════════════════════════════════════════════════════════
        firebase_functions_1.logger.info('[PHASE 2.5 TEST] Step 6: Verifying promotion log');
        if (promotionId) {
            const logEntry = await (0, promotion_audit_1.getPromotionLog)(promotionId);
            if (logEntry) {
                checks.promotionLogWritten = true;
                // Verify log content
                if (logEntry.proposalId !== proposalId) {
                    errors.push('Promotion log proposalId mismatch');
                }
                if (logEntry.phase !== '2.5') {
                    errors.push('Promotion log phase mismatch');
                }
            }
            else {
                errors.push('Promotion log not found');
            }
        }
        // ═══════════════════════════════════════════════════════════════════════════
        // STEP 7: CLEANUP (optional, for test isolation)
        // ═══════════════════════════════════════════════════════════════════════════
        // Note: In a real test environment, you might want to clean up test data
        // For now, we leave it for manual inspection
    }
    catch (error) {
        errors.push(`Unexpected error: ${error.message}`);
        firebase_functions_1.logger.error(`[PHASE 2.5 TEST] Error: ${error.message}`);
    }
    // ═══════════════════════════════════════════════════════════════════════════
    // FINAL RESULT
    // ═══════════════════════════════════════════════════════════════════════════
    const allChecksPassed = Object.values(checks).every(v => v === true);
    const success = allChecksPassed && errors.length === 0;
    if (success) {
        firebase_functions_1.logger.info('[PHASE 2.5 TEST] ✅ All checks passed');
    }
    else {
        firebase_functions_1.logger.warn(`[PHASE 2.5 TEST] ⚠️ Some checks failed: ${errors.join(', ')}`);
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
async function testGuardBlocking() {
    firebase_functions_1.logger.info('[PHASE 2.5 TEST] Testing guard blocking');
    return await (0, world_model_guard_1.assertGuardActive)();
}
// ═══════════════════════════════════════════════════════════════════════════════
// PROMOTION ONLY TEST (no proposal creation)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Test promoting an existing proposal.
 * Use this when you already have a proposal ID.
 */
async function testPromoteExistingProposal(proposalId, promotedBy = { uid: 'test_admin', role: 'admin' }) {
    const errors = [];
    const checks = {
        proposalCreated: true, // Assumed since we're given an ID
        promotionExecuted: false,
        worldModelUpdated: false,
        proposalStatusApplied: false,
        promotionLogWritten: false,
        guardActive: await (0, world_model_guard_1.assertGuardActive)()
    };
    try {
        const result = await (0, promotion_entry_1.promoteWorldModelProposal)(proposalId, promotedBy, 'Manual promotion test');
        checks.promotionExecuted = result.success;
        if (result.success) {
            checks.worldModelUpdated = result.actionsApplied > 0;
            const proposal = await (0, phase24_proposal_loader_1.loadPhase24Proposal)(proposalId);
            checks.proposalStatusApplied = (proposal === null || proposal === void 0 ? void 0 : proposal.status) === 'applied';
            if (result.promotionId) {
                const log = await (0, promotion_audit_1.getPromotionLog)(result.promotionId);
                checks.promotionLogWritten = !!log;
            }
        }
        else {
            errors.push(...result.errors);
        }
        return {
            success: result.success,
            proposalId,
            promotionId: result.promotionId,
            checks,
            errors
        };
    }
    catch (error) {
        errors.push(error.message);
        return {
            success: false,
            proposalId,
            checks,
            errors
        };
    }
}
//# sourceMappingURL=test-injection.js.map