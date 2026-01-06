"use strict";
/**
 * WORLD MODEL - ASSESSMENT INTEGRATION
 *
 * Functions for assessments to query and merge proposals with world model.
 *
 * PRECEDENCE ORDER:
 * 1. World model facts (canonical)
 * 2. Promoted proposals (canonical)
 * 3. Approved proposals (qualified)
 * 4. Proposed proposals (highly qualified)
 * 5. Raw OSINT
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateProposalContextBlock = exports.generateProposalReference = void 0;
exports.getRelevantProposals = getRelevantProposals;
exports.hasRoleChangeProposal = hasRoleChangeProposal;
exports.getEffectiveLeadership = getEffectiveLeadership;
exports.formatLeadershipForNarrative = formatLeadershipForNarrative;
exports.getProposalsForAssessmentContext = getProposalsForAssessmentContext;
const proposal_storage_1 = require("./proposal-storage");
const qualified_language_1 = require("./qualified-language");
Object.defineProperty(exports, "generateProposalReference", { enumerable: true, get: function () { return qualified_language_1.generateProposalReference; } });
Object.defineProperty(exports, "generateProposalContextBlock", { enumerable: true, get: function () { return qualified_language_1.generateProposalContextBlock; } });
// ═══════════════════════════════════════════════════════════════════════════════
// QUERY FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════
async function getRelevantProposals(options) {
    const allProposals = await (0, proposal_storage_1.getProposalsByCountry)(options.country);
    const maxAge = options.maxAgeDays || 30;
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - maxAge);
    return allProposals.filter(proposal => {
        if (proposal.status === 'rejected')
            return false;
        if (new Date(proposal.createdAt) < cutoffDate)
            return false;
        if (options.actorId && proposal.actor.id !== options.actorId)
            return false;
        if (options.proposalTypes && !options.proposalTypes.includes(proposal.proposalType)) {
            return false;
        }
        return true;
    });
}
async function hasRoleChangeProposal(country, organizationId) {
    const proposals = await getRelevantProposals({
        country,
        proposalTypes: ['LEADERSHIP_APPOINTMENT', 'LEADERSHIP_REMOVAL', 'GOVERNMENT_RESHUFFLE']
    });
    return proposals.find(p => {
        var _a;
        return ((_a = p.organization) === null || _a === void 0 ? void 0 : _a.id) === organizationId &&
            (p.status === 'proposed' || p.status === 'approved');
    }) || null;
}
async function getEffectiveLeadership(country, organizationId, worldModelHead) {
    var _a, _b, _c;
    const roleProposal = await hasRoleChangeProposal(country, organizationId);
    if ((roleProposal === null || roleProposal === void 0 ? void 0 : roleProposal.status) === 'promoted') {
        return {
            name: roleProposal.actor.name,
            actorId: roleProposal.actor.id,
            source: 'promoted_proposal',
            qualification: 'canonical',
            proposal: roleProposal,
            isActing: (_a = roleProposal.role) === null || _a === void 0 ? void 0 : _a.startsWith('acting_')
        };
    }
    if (worldModelHead) {
        return {
            name: worldModelHead,
            actorId: null,
            source: 'world_model',
            qualification: 'canonical'
        };
    }
    if ((roleProposal === null || roleProposal === void 0 ? void 0 : roleProposal.status) === 'approved') {
        return {
            name: roleProposal.actor.name,
            actorId: roleProposal.actor.id,
            source: 'approved_proposal',
            qualification: 'approved_provisional',
            proposal: roleProposal,
            isActing: (_b = roleProposal.role) === null || _b === void 0 ? void 0 : _b.startsWith('acting_')
        };
    }
    if ((roleProposal === null || roleProposal === void 0 ? void 0 : roleProposal.status) === 'proposed') {
        return {
            name: roleProposal.actor.name,
            actorId: roleProposal.actor.id,
            source: 'proposed_proposal',
            qualification: 'unverified_reporting',
            proposal: roleProposal,
            isActing: (_c = roleProposal.role) === null || _c === void 0 ? void 0 : _c.startsWith('acting_')
        };
    }
    return {
        name: null,
        actorId: null,
        source: 'world_model',
        qualification: 'canonical'
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// NARRATIVE FORMATTING
// ═══════════════════════════════════════════════════════════════════════════════
function formatLeadershipForNarrative(leadership) {
    if (!leadership.name) {
        return 'The leadership position appears to be vacant or unknown.';
    }
    const actingPrefix = leadership.isActing ? 'Acting ' : '';
    switch (leadership.qualification) {
        case 'canonical':
            return `${actingPrefix}${leadership.name} leads the organization.`;
        case 'approved_provisional':
            return `${actingPrefix}${leadership.name} has been approved as the new leader, pending final confirmation.`;
        case 'unverified_reporting':
            return `Recent reporting suggests ${actingPrefix}${leadership.name} may have assumed leadership, though this remains unverified.`;
        default:
            return `${leadership.name} is associated with the organization.`;
    }
}
async function getProposalsForAssessmentContext(country) {
    const pending = await (0, proposal_storage_1.getPendingProposals)(country);
    if (pending.length === 0)
        return '';
    return (0, qualified_language_1.generateProposalContextBlock)(pending);
}
//# sourceMappingURL=assessment-integration.js.map