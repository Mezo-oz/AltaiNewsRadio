"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadPhase24Proposal = loadPhase24Proposal;
exports.validatePhase24ProposalForPromotion = validatePhase24ProposalForPromotion;
exports.isProposalAlreadyApplied = isProposalAlreadyApplied;
exports.markProposalAsApplied = markProposalAsApplied;
exports.listPendingPhase24Proposals = listPendingPhase24Proposals;
const utils_1 = require("../../../utils");
const firebase_functions_1 = require("firebase-functions");
const types_1 = require("./types");
// ═══════════════════════════════════════════════════════════════════════════════
// PROPOSAL LOADING
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Load a Phase 2.4 proposal by ID.
 *
 * @param proposalId - The proposal ID
 * @returns Proposal or null if not found
 */
async function loadPhase24Proposal(proposalId) {
    if (!proposalId || typeof proposalId !== 'string') {
        return null;
    }
    try {
        const db = (0, utils_1.getDb)();
        const path = `${types_1.PHASE_24_PROPOSALS_PATH}/${proposalId}`;
        const snapshot = await db.ref(path).once('value');
        if (!snapshot.exists()) {
            firebase_functions_1.logger.warn(`[PHASE 2.5] Proposal not found: ${proposalId}`);
            return null;
        }
        return snapshot.val();
    }
    catch (error) {
        firebase_functions_1.logger.error(`[PHASE 2.5] Failed to load proposal ${proposalId}: ${error.message}`);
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
function validatePhase24ProposalForPromotion(proposal) {
    var _a;
    const errors = [];
    // GATE 1: Status must be pending or proposed
    if (!types_1.PROMOTABLE_STATUSES.includes(proposal.status)) {
        errors.push(`Invalid status: "${proposal.status}". ` +
            `Must be one of: ${types_1.PROMOTABLE_STATUSES.join(', ')}`);
    }
    // GATE 2: Phase must be 2.4
    if (proposal.phase !== '2.4') {
        errors.push(`Invalid phase: "${proposal.phase}". ` +
            `Only Phase 2.4 proposals can be promoted via Phase 2.5`);
    }
    // GATE 3: Must require human approval
    if (!((_a = proposal.autoReviewFlags) === null || _a === void 0 ? void 0 : _a.requiresHumanApproval)) {
        errors.push(`autoReviewFlags.requiresHumanApproval must be true. ` +
            `Automatic promotion is forbidden.`);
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
function validatePhase24Action(action, index) {
    const errors = [];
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
    }
    else {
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
async function isProposalAlreadyApplied(proposalId) {
    try {
        const db = (0, utils_1.getDb)();
        const path = `${types_1.PHASE_24_PROPOSALS_PATH}/${proposalId}`;
        const snapshot = await db.ref(`${path}/status`).once('value');
        if (!snapshot.exists()) {
            return false;
        }
        return snapshot.val() === 'applied';
    }
    catch (_a) {
        return false;
    }
}
/**
 * Update proposal status to "applied".
 */
async function markProposalAsApplied(proposalId, promotionId, promotedBy) {
    const db = (0, utils_1.getDb)();
    const path = `${types_1.PHASE_24_PROPOSALS_PATH}/${proposalId}`;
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
async function listPendingPhase24Proposals() {
    try {
        const db = (0, utils_1.getDb)();
        const snapshot = await db.ref(types_1.PHASE_24_PROPOSALS_PATH).once('value');
        if (!snapshot.exists()) {
            return [];
        }
        const proposals = [];
        snapshot.forEach((child) => {
            const proposal = child.val();
            if (proposal.status === 'pending' || proposal.status === 'proposed') {
                proposals.push(proposal);
            }
        });
        return proposals;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[PHASE 2.5] Failed to list proposals: ${error.message}`);
        return [];
    }
}
//# sourceMappingURL=phase24-proposal-loader.js.map