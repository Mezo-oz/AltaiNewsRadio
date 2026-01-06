"use strict";
/**
 * WORLD MODEL PROPOSALS - ENUMS & BASIC TYPES
 *
 * Core type definitions for proposal system.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.VALID_PROPOSAL_TYPES = exports.PROPOSAL_STORAGE_PATH = exports.PROPOSAL_EMISSION_RELIABILITY_THRESHOLD = void 0;
exports.isValidProposalType = isValidProposalType;
exports.isValidStatusTransition = isValidStatusTransition;
// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════
/** Minimum source reliability to emit a proposal */
exports.PROPOSAL_EMISSION_RELIABILITY_THRESHOLD = 0.5;
/** Storage path pattern */
exports.PROPOSAL_STORAGE_PATH = 'world_model_proposals/{country}/{yyyy-mm}/{proposalId}';
/** Valid proposal types array */
exports.VALID_PROPOSAL_TYPES = [
    'LEADERSHIP_APPOINTMENT',
    'LEADERSHIP_REMOVAL',
    'REGIME_CHANGE',
    'GOVERNMENT_RESHUFFLE',
    'SECURITY_CONTROL_CHANGE',
    'TERRITORIAL_CONTROL_CHANGE',
    'INSTITUTIONAL_REALIGNMENT'
];
// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION HELPERS
// ═══════════════════════════════════════════════════════════════════════════════
function isValidProposalType(type) {
    return exports.VALID_PROPOSAL_TYPES.includes(type);
}
function isValidStatusTransition(from, to) {
    var _a, _b;
    const transitions = {
        'proposed': ['approved', 'promoted', 'rejected'],
        'approved': ['promoted', 'rejected'],
        'promoted': [], // Terminal state
        'rejected': [] // Terminal state
    };
    return (_b = (_a = transitions[from]) === null || _a === void 0 ? void 0 : _a.includes(to)) !== null && _b !== void 0 ? _b : false;
}
//# sourceMappingURL=types-enums.js.map