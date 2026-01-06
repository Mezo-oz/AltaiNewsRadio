"use strict";
/**
 * WORLD MODEL - QUALIFIED LANGUAGE
 *
 * Templates and functions for generating qualified language when referencing proposals.
 *
 * LANGUAGE RULES:
 * - proposed: "recent reporting suggests..."
 * - approved: "approved but provisional..."
 * - promoted: treated as canonical fact
 * - rejected: ignored entirely
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROPOSAL_TYPE_DESCRIPTIONS = exports.PROPOSAL_LANGUAGE = void 0;
exports.generateProposalReference = generateProposalReference;
exports.generateProposalContextBlock = generateProposalContextBlock;
// ═══════════════════════════════════════════════════════════════════════════════
// LANGUAGE TEMPLATES
// ═══════════════════════════════════════════════════════════════════════════════
exports.PROPOSAL_LANGUAGE = {
    proposed: {
        prefix: 'Recent reporting suggests that',
        suffix: 'This information is unverified and tracked as a pending structural proposal.',
        confidence: 'reported'
    },
    approved: {
        prefix: 'Approved but provisional intelligence indicates that',
        suffix: 'This has been validated but not yet promoted to canonical status.',
        confidence: 'approved but provisional'
    },
    promoted: {
        prefix: '',
        suffix: '',
        confidence: 'confirmed'
    },
    rejected: {
        prefix: '',
        suffix: '',
        confidence: 'dismissed'
    }
};
exports.PROPOSAL_TYPE_DESCRIPTIONS = {
    'LEADERSHIP_APPOINTMENT': 'leadership appointment',
    'LEADERSHIP_REMOVAL': 'leadership change',
    'REGIME_CHANGE': 'regime change',
    'GOVERNMENT_RESHUFFLE': 'government reshuffle',
    'SECURITY_CONTROL_CHANGE': 'security control change',
    'TERRITORIAL_CONTROL_CHANGE': 'territorial control change',
    'INSTITUTIONAL_REALIGNMENT': 'institutional realignment'
};
// ═══════════════════════════════════════════════════════════════════════════════
// REFERENCE GENERATION
// ═══════════════════════════════════════════════════════════════════════════════
function generateProposalReference(proposal) {
    var _a, _b;
    if (proposal.status === 'rejected') {
        return null;
    }
    const language = exports.PROPOSAL_LANGUAGE[proposal.status];
    const typeDesc = exports.PROPOSAL_TYPE_DESCRIPTIONS[proposal.proposalType];
    if (proposal.status === 'promoted') {
        if (proposal.proposalType === 'LEADERSHIP_APPOINTMENT') {
            return `${proposal.actor.name} serves as ${proposal.role || 'a key figure'} at ${((_a = proposal.organization) === null || _a === void 0 ? void 0 : _a.name) || 'the organization'}.`;
        }
        if (proposal.proposalType === 'LEADERSHIP_REMOVAL') {
            return `${proposal.actor.name} was removed from their position.`;
        }
        return `A ${typeDesc} has occurred involving ${proposal.actor.name}.`;
    }
    // Proposed or approved - use qualified language
    let statement = '';
    if (proposal.proposalType === 'LEADERSHIP_APPOINTMENT') {
        statement = `${proposal.actor.name} has been appointed as ${proposal.role || 'a leader'} at ${((_b = proposal.organization) === null || _b === void 0 ? void 0 : _b.name) || 'the organization'}`;
    }
    else if (proposal.proposalType === 'LEADERSHIP_REMOVAL') {
        statement = `${proposal.actor.name} has been removed from their position`;
    }
    else {
        statement = `a ${typeDesc} involving ${proposal.actor.name} has occurred`;
    }
    return `${language.prefix} ${statement}. ${language.suffix}`;
}
function generateProposalContextBlock(proposals) {
    if (proposals.length === 0) {
        return '';
    }
    const lines = ['### Pending World Model Proposals', ''];
    for (const proposal of proposals) {
        const ref = generateProposalReference(proposal);
        if (ref) {
            const statusTag = proposal.status === 'approved' ? '[APPROVED]' : '[PROPOSED]';
            lines.push(`- ${statusTag} ${ref}`);
        }
    }
    lines.push('');
    lines.push('*Note: These proposals are not yet canonical. Use qualified language.*');
    return lines.join('\n');
}
//# sourceMappingURL=qualified-language.js.map