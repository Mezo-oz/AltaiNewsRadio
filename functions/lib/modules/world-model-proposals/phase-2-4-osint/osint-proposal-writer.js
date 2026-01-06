"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.writePhase24Proposal = writePhase24Proposal;
exports.getPhase24Proposal = getPhase24Proposal;
exports.listPhase24Proposals = listPhase24Proposals;
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../../../utils");
const types_1 = require("./types");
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
function getStoragePath(proposalId) {
    // HARD BOUNDARY - this is the ONLY allowed path
    return `${types_1.PHASE_24_STORAGE_PATH}/${proposalId}`;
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
async function writePhase24Proposal(proposal) {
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
        const db = (0, utils_1.getDb)();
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
        firebase_functions_1.logger.info(`[PHASE 2.4] World model proposal generated: ${proposal.proposalId}`);
        // LOG: No mutation performed (V1 guardrail)
        firebase_functions_1.logger.info('[PHASE 2.4] No mutation performed (V1 guardrail)');
        return {
            success: true,
            path,
            proposalId: proposal.proposalId
        };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[PHASE 2.4] Write failed: ${error.message}`);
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
async function getPhase24Proposal(proposalId) {
    try {
        const db = (0, utils_1.getDb)();
        const path = getStoragePath(proposalId);
        const snapshot = await db.ref(path).once('value');
        if (!snapshot.exists()) {
            return null;
        }
        return snapshot.val();
    }
    catch (error) {
        firebase_functions_1.logger.error(`[PHASE 2.4] Read failed: ${error.message}`);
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
async function listPhase24Proposals(limit = 100) {
    try {
        const db = (0, utils_1.getDb)();
        const snapshot = await db.ref(types_1.PHASE_24_STORAGE_PATH)
            .limitToLast(limit)
            .once('value');
        if (!snapshot.exists()) {
            return [];
        }
        const proposals = [];
        snapshot.forEach((child) => {
            proposals.push(child.val());
        });
        return proposals;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[PHASE 2.4] List failed: ${error.message}`);
        return [];
    }
}
//# sourceMappingURL=osint-proposal-writer.js.map