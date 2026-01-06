"use strict";
/**
 * WORLD MODEL PROPOSALS - TYPE DEFINITIONS
 *
 * This module defines the types for the World Model Proposal Layer.
 *
 * CORE PRINCIPLES:
 * - Proposals are INERT by default
 * - World models remain canonical until explicit promotion
 * - All changes are auditable and reversible
 * - Human approval is REQUIRED for promotion
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROPOSAL_EMISSION_RELIABILITY_THRESHOLD = void 0;
exports.getProposalStoragePath = getProposalStoragePath;
exports.isValidProposalType = isValidProposalType;
exports.isValidStatusTransition = isValidStatusTransition;
/**
 * Minimum reliability threshold for proposal emission.
 * Sources below this threshold will not generate proposals.
 */
exports.PROPOSAL_EMISSION_RELIABILITY_THRESHOLD = 0.5;
// ═══════════════════════════════════════════════════════════════════════════════
// STORAGE PATHS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Get the Firebase storage path for a proposal.
 * Path format: /world_model_proposals/{country}/{yyyy-mm}/{proposalId}
 */
function getProposalStoragePath(country, createdAt, proposalId) {
    const date = new Date(createdAt);
    const yearMonth = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    return `world_model_proposals/${country}/${yearMonth}/${proposalId}`;
}
// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION HELPERS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Check if a proposal type is valid.
 */
function isValidProposalType(type) {
    return [
        'LEADERSHIP_APPOINTMENT',
        'LEADERSHIP_REMOVAL',
        'REGIME_CHANGE',
        'GOVERNMENT_RESHUFFLE',
        'SECURITY_CONTROL_CHANGE',
        'TERRITORIAL_CONTROL_CHANGE',
        'INSTITUTIONAL_REALIGNMENT'
    ].includes(type);
}
/**
 * Check if a status transition is valid.
 * Valid transitions:
 * - proposed → approved
 * - proposed → rejected
 * - approved → promoted
 * - approved → rejected
 */
function isValidStatusTransition(from, to) {
    var _a, _b;
    const validTransitions = {
        'proposed': ['approved', 'rejected'],
        'approved': ['promoted', 'rejected'],
        'promoted': [], // Terminal state
        'rejected': [] // Terminal state
    };
    return (_b = (_a = validTransitions[from]) === null || _a === void 0 ? void 0 : _a.includes(to)) !== null && _b !== void 0 ? _b : false;
}
//# sourceMappingURL=types.js.map