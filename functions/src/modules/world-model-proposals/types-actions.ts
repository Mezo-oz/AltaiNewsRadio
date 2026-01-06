/**
 * WORLD MODEL PROPOSALS - PREPARED ACTION TYPES
 * 
 * Types for actions that are executed when a proposal is promoted.
 * 
 * PATH MAPPING RULES (STRICT):
 * - Actors: world_model/actors/{country}/{actorId}
 * - Institutions: world_model/institutions/{country}/{institutionId}
 * - Factions: world_model/factions/{country}/{factionId}
 * - Role history: world_model/role_history/{country}/{actorId}/{timestamp}
 * 
 * @version 1.0.0
 */

import { ProposalConfidence } from './types-enums';

// ═══════════════════════════════════════════════════════════════════════════════
// ACTION TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export type PreparedActionType =
  | 'ADD_ACTOR'
  | 'UPDATE_ACTOR'
  | 'REMOVE_ACTOR'
  | 'ASSIGN_ROLE'
  | 'REVOKE_ROLE'
  | 'ADD_INSTITUTION'
  | 'UPDATE_INSTITUTION'
  | 'UPDATE_FACTION';

// ═══════════════════════════════════════════════════════════════════════════════
// BASE ACTION
// ═══════════════════════════════════════════════════════════════════════════════

export interface PreparedActionBase {
  action: PreparedActionType;
  
  /** Explicit target paths (REQUIRED for deterministic execution) */
  targetPaths: {
    primary: string;
    secondary?: string[];
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// ACTOR ACTIONS
// ═══════════════════════════════════════════════════════════════════════════════

export interface AddActorAction extends PreparedActionBase {
  action: 'ADD_ACTOR';
  actorId: string;
  data: {
    name: string;
    country: string;
    type?: 'individual' | 'group';
    faction?: string;
    influence?: string;
    notes?: string;
  };
}

export interface UpdateActorAction extends PreparedActionBase {
  action: 'UPDATE_ACTOR';
  actorId: string;
  updates: {
    role?: string;
    status?: 'active' | 'removed' | 'deceased';
    influence?: string;
    faction?: string;
    notes?: string;
  };
}

export interface RemoveActorAction extends PreparedActionBase {
  action: 'REMOVE_ACTOR';
  actorId: string;
  reason: string;
  effectiveDate: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// ROLE ACTIONS
// ═══════════════════════════════════════════════════════════════════════════════

export interface AssignRoleAction extends PreparedActionBase {
  action: 'ASSIGN_ROLE';
  actorId: string;
  organizationId: string;
  role: string;
  startDate: string;
  confidence: ProposalConfidence;
  isActing?: boolean;
}

export interface RevokeRoleAction extends PreparedActionBase {
  action: 'REVOKE_ROLE';
  actorId: string;
  organizationId: string;
  role: string;
  endDate: string;
  reason?: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// INSTITUTION/FACTION ACTIONS
// ═══════════════════════════════════════════════════════════════════════════════

export interface UpdateInstitutionAction extends PreparedActionBase {
  action: 'ADD_INSTITUTION' | 'UPDATE_INSTITUTION';
  institutionId: string;
  data: {
    name: string;
    fullName?: string;
    role?: string;
    head?: string;
    influence?: string;
    country: string;
  };
}

export interface UpdateFactionAction extends PreparedActionBase {
  action: 'UPDATE_FACTION';
  factionId: string;
  updates: {
    influence?: string;
    keyMembers?: string[];
    stance?: string;
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// UNION TYPE
// ═══════════════════════════════════════════════════════════════════════════════

export type PreparedAction =
  | AddActorAction
  | UpdateActorAction
  | RemoveActorAction
  | AssignRoleAction
  | RevokeRoleAction
  | UpdateInstitutionAction
  | UpdateFactionAction;
