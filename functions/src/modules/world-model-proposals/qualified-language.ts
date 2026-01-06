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

import { WorldModelProposal } from './types-proposal';
import { ProposalStatus, WorldModelProposalType } from './types-enums';

// ═══════════════════════════════════════════════════════════════════════════════
// LANGUAGE TEMPLATES
// ═══════════════════════════════════════════════════════════════════════════════

export const PROPOSAL_LANGUAGE: Record<ProposalStatus, {
  prefix: string;
  suffix: string;
  confidence: string;
}> = {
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

export const PROPOSAL_TYPE_DESCRIPTIONS: Record<WorldModelProposalType, string> = {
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

export function generateProposalReference(proposal: WorldModelProposal): string | null {
  if (proposal.status === 'rejected') {
    return null;
  }
  
  const language = PROPOSAL_LANGUAGE[proposal.status];
  const typeDesc = PROPOSAL_TYPE_DESCRIPTIONS[proposal.proposalType];
  
  if (proposal.status === 'promoted') {
    if (proposal.proposalType === 'LEADERSHIP_APPOINTMENT') {
      return `${proposal.actor.name} serves as ${proposal.role || 'a key figure'} at ${proposal.organization?.name || 'the organization'}.`;
    }
    if (proposal.proposalType === 'LEADERSHIP_REMOVAL') {
      return `${proposal.actor.name} was removed from their position.`;
    }
    return `A ${typeDesc} has occurred involving ${proposal.actor.name}.`;
  }
  
  // Proposed or approved - use qualified language
  let statement = '';
  if (proposal.proposalType === 'LEADERSHIP_APPOINTMENT') {
    statement = `${proposal.actor.name} has been appointed as ${proposal.role || 'a leader'} at ${proposal.organization?.name || 'the organization'}`;
  } else if (proposal.proposalType === 'LEADERSHIP_REMOVAL') {
    statement = `${proposal.actor.name} has been removed from their position`;
  } else {
    statement = `a ${typeDesc} involving ${proposal.actor.name} has occurred`;
  }
  
  return `${language.prefix} ${statement}. ${language.suffix}`;
}

export function generateProposalContextBlock(proposals: WorldModelProposal[]): string {
  if (proposals.length === 0) {
    return '';
  }
  
  const lines: string[] = ['### Pending World Model Proposals', ''];
  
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
