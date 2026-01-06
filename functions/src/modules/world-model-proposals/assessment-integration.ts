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

import { WorldModelProposal } from './types-proposal';
import { WorldModelProposalType } from './types-enums';
import { getProposalsByCountry, getPendingProposals } from './proposal-storage';
import {
  generateProposalReference,
  generateProposalContextBlock,
  PROPOSAL_LANGUAGE
} from './qualified-language';

// Re-export for convenience
export { generateProposalReference, generateProposalContextBlock };

// ═══════════════════════════════════════════════════════════════════════════════
// QUERY FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

export async function getRelevantProposals(options: {
  country: string;
  actorId?: string;
  proposalTypes?: WorldModelProposalType[];
  maxAgeDays?: number;
}): Promise<WorldModelProposal[]> {
  const allProposals = await getProposalsByCountry(options.country);
  
  const maxAge = options.maxAgeDays || 30;
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - maxAge);
  
  return allProposals.filter(proposal => {
    if (proposal.status === 'rejected') return false;
    if (new Date(proposal.createdAt) < cutoffDate) return false;
    if (options.actorId && proposal.actor.id !== options.actorId) return false;
    if (options.proposalTypes && !options.proposalTypes.includes(proposal.proposalType)) {
      return false;
    }
    return true;
  });
}

export async function hasRoleChangeProposal(
  country: string,
  organizationId: string
): Promise<WorldModelProposal | null> {
  const proposals = await getRelevantProposals({
    country,
    proposalTypes: ['LEADERSHIP_APPOINTMENT', 'LEADERSHIP_REMOVAL', 'GOVERNMENT_RESHUFFLE']
  });
  
  return proposals.find(p => 
    p.organization?.id === organizationId &&
    (p.status === 'proposed' || p.status === 'approved')
  ) || null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// EFFECTIVE LEADERSHIP
// ═══════════════════════════════════════════════════════════════════════════════

export interface EffectiveLeadership {
  name: string | null;
  actorId: string | null;
  source: 'world_model' | 'promoted_proposal' | 'approved_proposal' | 'proposed_proposal';
  qualification: 'canonical' | 'approved_provisional' | 'unverified_reporting';
  proposal?: WorldModelProposal;
  isActing?: boolean;
}

export async function getEffectiveLeadership(
  country: string,
  organizationId: string,
  worldModelHead: string | null
): Promise<EffectiveLeadership> {
  const roleProposal = await hasRoleChangeProposal(country, organizationId);
  
  if (roleProposal?.status === 'promoted') {
    return {
      name: roleProposal.actor.name,
      actorId: roleProposal.actor.id,
      source: 'promoted_proposal',
      qualification: 'canonical',
      proposal: roleProposal,
      isActing: roleProposal.role?.startsWith('acting_')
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
  
  if (roleProposal?.status === 'approved') {
    return {
      name: roleProposal.actor.name,
      actorId: roleProposal.actor.id,
      source: 'approved_proposal',
      qualification: 'approved_provisional',
      proposal: roleProposal,
      isActing: roleProposal.role?.startsWith('acting_')
    };
  }
  
  if (roleProposal?.status === 'proposed') {
    return {
      name: roleProposal.actor.name,
      actorId: roleProposal.actor.id,
      source: 'proposed_proposal',
      qualification: 'unverified_reporting',
      proposal: roleProposal,
      isActing: roleProposal.role?.startsWith('acting_')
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

export function formatLeadershipForNarrative(leadership: EffectiveLeadership): string {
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

export async function getProposalsForAssessmentContext(
  country: string
): Promise<string> {
  const pending = await getPendingProposals(country);
  if (pending.length === 0) return '';
  
  return generateProposalContextBlock(pending);
}
