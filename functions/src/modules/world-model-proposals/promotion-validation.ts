/**
 * WORLD MODEL - PROMOTION VALIDATION
 * 
 * Validates proposals before promotion execution.
 * 
 * @version 1.0.0
 */

import {
  PreparedAction,
  AddActorAction,
  UpdateActorAction,
  RemoveActorAction,
  AssignRoleAction,
  RevokeRoleAction,
  UpdateInstitutionAction,
  UpdateFactionAction
} from './types-actions';
import { WorldModelProposal } from './types-proposal';

// ═══════════════════════════════════════════════════════════════════════════════
// PROPOSAL VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

export function validateProposalForPromotion(proposal: WorldModelProposal): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  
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
  for (let i = 0; i < (proposal.preparedActions?.length || 0); i++) {
    const actionErrors = validatePreparedAction(proposal.preparedActions[i], i);
    errors.push(...actionErrors);
  }
  
  return { valid: errors.length === 0, errors };
}

// ═══════════════════════════════════════════════════════════════════════════════
// ACTION VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

export function validatePreparedAction(action: PreparedAction, index: number): string[] {
  const errors: string[] = [];
  const prefix = `Action[${index}] (${action.action})`;
  
  if (!action.action) {
    errors.push(`${prefix}: missing action type`);
    return errors;
  }
  
  // All actions must have targetPaths
  if (!action.targetPaths?.primary) {
    errors.push(`${prefix}: missing targetPaths.primary`);
  }
  
  switch (action.action) {
    case 'ADD_ACTOR':
      if (!(action as AddActorAction).actorId) {
        errors.push(`${prefix}: missing actorId`);
      }
      if (!(action as AddActorAction).data?.name) {
        errors.push(`${prefix}: missing data.name`);
      }
      break;
      
    case 'UPDATE_ACTOR':
      if (!(action as UpdateActorAction).actorId) {
        errors.push(`${prefix}: missing actorId`);
      }
      break;
      
    case 'REMOVE_ACTOR':
      if (!(action as RemoveActorAction).actorId) {
        errors.push(`${prefix}: missing actorId`);
      }
      break;
      
    case 'ASSIGN_ROLE':
      if (!(action as AssignRoleAction).actorId) {
        errors.push(`${prefix}: missing actorId`);
      }
      if (!(action as AssignRoleAction).organizationId) {
        errors.push(`${prefix}: missing organizationId`);
      }
      if (!(action as AssignRoleAction).role) {
        errors.push(`${prefix}: missing role`);
      }
      break;
      
    case 'REVOKE_ROLE':
      if (!(action as RevokeRoleAction).actorId) {
        errors.push(`${prefix}: missing actorId`);
      }
      if (!(action as RevokeRoleAction).organizationId) {
        errors.push(`${prefix}: missing organizationId`);
      }
      break;
      
    case 'ADD_INSTITUTION':
    case 'UPDATE_INSTITUTION':
      if (!(action as UpdateInstitutionAction).institutionId) {
        errors.push(`${prefix}: missing institutionId`);
      }
      break;
      
    case 'UPDATE_FACTION':
      if (!(action as UpdateFactionAction).factionId) {
        errors.push(`${prefix}: missing factionId`);
      }
      break;
      
    default:
      errors.push(`${prefix}: unknown action type`);
  }
  
  return errors;
}
