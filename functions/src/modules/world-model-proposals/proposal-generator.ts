/**
 * WORLD MODEL - PROPOSAL GENERATOR
 * 
 * Generates proposals from OSINT when structural changes are detected.
 * 
 * EMISSION RULES:
 * 1. Claim must be EXPLICIT and DECLARATIVE
 * 2. Change must be STRUCTURAL (not tactical)
 * 3. Source reliability must meet threshold
 * 4. If uncertainty is high → do NOT emit
 * 
 * @version 1.0.0
 */

import * as crypto from 'crypto';
import {
  WorldModelProposalType,
  ProposalConfidence,
  AutoReviewFlag,
  PROPOSAL_EMISSION_RELIABILITY_THRESHOLD
} from './types-enums';
import { PreparedAction, AssignRoleAction, AddActorAction } from './types-actions';
import { WorldModelProposal, ProposalEmissionContext } from './types-proposal';
import { detectProposalType, isProvisionalAppointment } from './change-indicators';

// ═══════════════════════════════════════════════════════════════════════════════
// ID GENERATION
// ═══════════════════════════════════════════════════════════════════════════════

export function generateProposalId(
  proposalType: string,
  country: string,
  actorId: string,
  timestamp: string
): string {
  const content = `${proposalType}:${country}:${actorId}:${timestamp}`;
  return crypto.createHash('sha256').update(content).digest('hex').substring(0, 16);
}

export function generateContentHash(proposal: Partial<WorldModelProposal>): string {
  const content = JSON.stringify({
    type: proposal.proposalType,
    actor: proposal.actor?.id,
    org: proposal.organization?.id,
    role: proposal.role,
    date: proposal.effectiveDate
  });
  return crypto.createHash('sha256').update(content).digest('hex');
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIDENCE ASSESSMENT
// ═══════════════════════════════════════════════════════════════════════════════

export function assessConfidence(
  sourceReliability: number,
  hasExplicitClaim: boolean,
  isProvisional: boolean
): ProposalConfidence {
  if (sourceReliability >= 0.8 && hasExplicitClaim && !isProvisional) {
    return 'high';
  }
  if (sourceReliability >= 0.5 && hasExplicitClaim) {
    return 'medium';
  }
  return 'low';
}

// ═══════════════════════════════════════════════════════════════════════════════
// AUTO-REVIEW FLAGS (ADVISORY ONLY)
// ═══════════════════════════════════════════════════════════════════════════════

function generateAutoReviewFlags(
  context: ProposalEmissionContext,
  proposalType: WorldModelProposalType,
  isActing: boolean,
  sourcePacketCount: number,
  existsInWorldModel?: { actor: boolean; organization: boolean; currentRole?: string }
): AutoReviewFlag[] {
  const flags: AutoReviewFlag[] = [];
  
  if (sourcePacketCount <= 1) flags.push('SINGLE_SOURCE_ONLY');
  if (isActing) {
    flags.push('ACTING_ROLE');
    flags.push('PROVISIONAL_STATUS_NOTED');
  }
  if (!context.claimTimestamp || context.claimTimestamp.includes('XX')) {
    flags.push('UNCLEAR_EFFECTIVE_DATE');
  }
  if (existsInWorldModel?.currentRole) flags.push('ROLE_ALREADY_OCCUPIED');
  if (proposalType === 'REGIME_CHANGE') flags.push('REGIME_CHANGE_HIGH_RISK');
  if (context.sourceReliability < 0.7) flags.push('LOW_SOURCE_RELIABILITY');
  if (existsInWorldModel && !existsInWorldModel.actor) flags.push('ACTOR_NOT_IN_WORLD_MODEL');
  if (existsInWorldModel && !existsInWorldModel.organization) flags.push('ORG_NOT_IN_WORLD_MODEL');
  
  return flags;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PREPARED ACTIONS GENERATION
// ═══════════════════════════════════════════════════════════════════════════════

function generateAppointmentActions(
  actorId: string,
  actorName: string,
  country: string,
  organizationId?: string,
  role?: string,
  effectiveDate?: string,
  confidence?: ProposalConfidence,
  isActing?: boolean
): PreparedAction[] {
  const actions: PreparedAction[] = [];
  
  // Add actor if needed
  const addActor: AddActorAction = {
    action: 'ADD_ACTOR',
    actorId,
    targetPaths: { primary: `world_model/actors/${country}/${actorId}` },
    data: { name: actorName, country, type: 'individual' }
  };
  actions.push(addActor);
  
  // Assign role if org specified
  if (organizationId && role) {
    const assignRole: AssignRoleAction = {
      action: 'ASSIGN_ROLE',
      actorId,
      organizationId,
      role: isActing ? `acting_${role}` : role,
      startDate: effectiveDate || new Date().toISOString().split('T')[0],
      confidence: confidence || 'medium',
      isActing: isActing || false,
      targetPaths: {
        primary: `world_model/actors/${country}/${actorId}`,
        secondary: [`world_model/institutions/${country}/${organizationId}`]
      }
    };
    actions.push(assignRole);
  }
  
  return actions;
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN GENERATOR
// ═══════════════════════════════════════════════════════════════════════════════

export function tryGenerateProposal(
  context: ProposalEmissionContext,
  extractedData: {
    actorId: string;
    actorName: string;
    organizationId?: string;
    organizationName?: string;
    role?: string;
    existsInWorldModel?: { actor: boolean; organization: boolean; currentRole?: string };
  }
): WorldModelProposal | null {
  
  // GATE 1: Source reliability
  if (context.sourceReliability < PROPOSAL_EMISSION_RELIABILITY_THRESHOLD) {
    return null;
  }
  
  // GATE 2: Detect proposal type
  const proposalType = detectProposalType(context.claimText);
  if (!proposalType) {
    return null;
  }
  
  // GATE 3: Required data
  if (!extractedData.actorId || !extractedData.actorName) {
    return null;
  }
  
  // GATE 4: Plausibility check
  const existsInModel = extractedData.existsInWorldModel;
  if (proposalType === 'LEADERSHIP_APPOINTMENT' && existsInModel?.currentRole === extractedData.role) {
    return null; // Already in this role
  }
  
  // BUILD PROPOSAL
  const now = new Date().toISOString();
  const isActing = isProvisionalAppointment(context.claimText);
  const confidence = assessConfidence(context.sourceReliability, true, isActing);
  
  let preparedActions: PreparedAction[] = [];
  if (proposalType === 'LEADERSHIP_APPOINTMENT') {
    preparedActions = generateAppointmentActions(
      extractedData.actorId,
      extractedData.actorName,
      context.country,
      extractedData.organizationId,
      extractedData.role,
      context.claimTimestamp.split('T')[0],
      confidence,
      isActing
    );
  }
  
  const proposalId = generateProposalId(
    proposalType,
    context.country,
    extractedData.actorId,
    context.claimTimestamp
  );
  
  const proposal: WorldModelProposal = {
    proposalId,
    proposalType,
    country: context.country,
    actor: {
      id: extractedData.actorId,
      name: extractedData.actorName,
      existsInWorldModel: existsInModel?.actor ?? false
    },
    organization: extractedData.organizationId && extractedData.organizationName ? {
      id: extractedData.organizationId,
      name: extractedData.organizationName,
      existsInWorldModel: existsInModel?.organization ?? false
    } : undefined,
    role: isActing && extractedData.role ? `acting_${extractedData.role}` : extractedData.role,
    effectiveDate: context.claimTimestamp.split('T')[0],
    confidence,
    sourcePackets: [context.sourcePacketId],
    assessmentContext: context.assessmentId,
    preparedActions,
    status: 'proposed',
    createdAt: now,
    notes: isActing ? `${proposalType} (acting/interim)` : proposalType,
    autoReviewFlags: generateAutoReviewFlags(context, proposalType, isActing, 1, existsInModel),
    contentHash: ''
  };
  
  proposal.contentHash = generateContentHash(proposal);
  
  return proposal;
}

// Re-export indicators for convenience
export { detectProposalType, isProvisionalAppointment } from './change-indicators';
