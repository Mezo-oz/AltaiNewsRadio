"use strict";
/**
 * WORLD MODEL - PROMOTION VALIDATION
 *
 * Validates proposals before promotion execution.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateProposalForPromotion = validateProposalForPromotion;
exports.validatePreparedAction = validatePreparedAction;
// ═══════════════════════════════════════════════════════════════════════════════
// PROPOSAL VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════
function validateProposalForPromotion(proposal) {
    var _a;
    const errors = [];
    if (proposal.status !== 'promoted') {
        errors.push(`Proposal status is '${proposal.status}', must be 'promoted'`);
    }
    if (!proposal.preparedActions || proposal.preparedActions.length === 0) {
        errors.push('No prepared actions found');
    }
    if (!proposal.country) {
        errors.push('No country specified');
    }
    if (!proposal.proposalId) {
        errors.push('No proposalId specified');
    }
    // Validate each action
    for (let i = 0; i < (((_a = proposal.preparedActions) === null || _a === void 0 ? void 0 : _a.length) || 0); i++) {
        const actionErrors = validatePreparedAction(proposal.preparedActions[i], i);
        errors.push(...actionErrors);
    }
    return { valid: errors.length === 0, errors };
}
// ═══════════════════════════════════════════════════════════════════════════════
// ACTION VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════
function validatePreparedAction(action, index) {
    var _a, _b;
    const errors = [];
    const prefix = `Action[${index}] (${action.action})`;
    if (!action.action) {
        errors.push(`${prefix}: missing action type`);
        return errors;
    }
    // All actions must have targetPaths
    if (!((_a = action.targetPaths) === null || _a === void 0 ? void 0 : _a.primary)) {
        errors.push(`${prefix}: missing targetPaths.primary`);
    }
    switch (action.action) {
        case 'ADD_ACTOR':
            if (!action.actorId) {
                errors.push(`${prefix}: missing actorId`);
            }
            if (!((_b = action.data) === null || _b === void 0 ? void 0 : _b.name)) {
                errors.push(`${prefix}: missing data.name`);
            }
            break;
        case 'UPDATE_ACTOR':
            if (!action.actorId) {
                errors.push(`${prefix}: missing actorId`);
            }
            break;
        case 'REMOVE_ACTOR':
            if (!action.actorId) {
                errors.push(`${prefix}: missing actorId`);
            }
            break;
        case 'ASSIGN_ROLE':
            if (!action.actorId) {
                errors.push(`${prefix}: missing actorId`);
            }
            if (!action.organizationId) {
                errors.push(`${prefix}: missing organizationId`);
            }
            if (!action.role) {
                errors.push(`${prefix}: missing role`);
            }
            break;
        case 'REVOKE_ROLE':
            if (!action.actorId) {
                errors.push(`${prefix}: missing actorId`);
            }
            if (!action.organizationId) {
                errors.push(`${prefix}: missing organizationId`);
            }
            break;
        case 'ADD_INSTITUTION':
        case 'UPDATE_INSTITUTION':
            if (!action.institutionId) {
                errors.push(`${prefix}: missing institutionId`);
            }
            break;
        case 'UPDATE_FACTION':
            if (!action.factionId) {
                errors.push(`${prefix}: missing factionId`);
            }
            break;
        default:
            errors.push(`${prefix}: unknown action type`);
    }
    return errors;
}
//# sourceMappingURL=promotion-validation.js.map