/**
 * PHASE 2.4 - OSINT PROPOSAL GENERATOR
 * 
 * Generates world model proposals from synthetic structural OSINT packets.
 * 
 * ⚠️ HARD CONSTRAINTS (ENFORCED):
 * - ONLY processes synthetic packets (packet.synthetic === true)
 * - ONLY processes STRUCTURAL_EVENT classification
 * - ONLY emits proposals to designated storage path
 * - NEVER triggers assessments
 * - NEVER mutates world models
 * - NEVER auto-applies proposals
 * 
 * @version 2.4.0
 * @phase 2.4
 */

import { logger } from 'firebase-functions';
import {
  Phase24OsintPacket,
  Phase24Proposal,
  Phase24PreparedAction,
  Phase24AutoReviewFlags,
  Phase24GenerationResult,
  PHASE_24_VERSION
} from './types';
import {
  containsStructuralKeyword,
  getMatchedKeyword,
  detectRoleType
} from './structural-keywords';

// ═══════════════════════════════════════════════════════════════════════════════
// ID GENERATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Generate unique proposal ID.
 * Format: "wm_prop_<timestamp>_<random>"
 */
export function generateProposalId(): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 10);
  return `wm_prop_${timestamp}_${random}`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// GATE CHECKS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Gate 1: Synthetic check.
 * HARD REQUIREMENT: packet.synthetic === true
 */
function passesSyntheticGate(packet: Phase24OsintPacket): boolean {
  return packet.synthetic === true;
}

/**
 * Gate 2: Classification check.
 * HARD REQUIREMENT: packet.classification === 'STRUCTURAL_EVENT'
 */
function passesClassificationGate(packet: Phase24OsintPacket): boolean {
  return packet.classification === 'STRUCTURAL_EVENT';
}

/**
 * Gate 3: Keyword check.
 * HARD REQUIREMENT: headline contains allow-listed keyword
 */
function passesKeywordGate(packet: Phase24OsintPacket): boolean {
  return containsStructuralKeyword(packet.headline);
}

// ═══════════════════════════════════════════════════════════════════════════════
// PREPARED ACTION GENERATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Generate prepared action from packet metadata.
 * EXACT schema from spec.
 */
function generatePreparedAction(packet: Phase24OsintPacket): Phase24PreparedAction {
  const country = packet.country || 'unknown';
  const actorId = packet.metadata?.actorName 
    ? packet.metadata.actorName.toLowerCase().replace(/\s+/g, '_')
    : `actor_${Date.now()}`;
  
  const role = packet.metadata?.role || detectRoleType(getMatchedKeyword(packet.headline) || '');
  const appointedBy = packet.metadata?.appointedBy || 'unknown';
  const effectiveDate = packet.metadata?.effectiveDate || new Date().toISOString().split('T')[0];
  
  return {
    actionType: 'UPDATE_ROLE',
    targetPath: `/world_model/${country}/actors/${actorId}`,
    previousValue: null,
    proposedValue: {
      role,
      appointedBy,
      effectiveDate
    }
  };
}

/**
 * Generate auto-review flags.
 * All true for Phase 2.4 V1.
 */
function generateAutoReviewFlags(): Phase24AutoReviewFlags {
  return {
    requiresHumanApproval: true,
    structuralChange: true,
    leadershipImpact: true,
    confidenceHigh: true
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN GENERATOR
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Generate world model proposal from synthetic OSINT packet.
 * 
 * ALL THREE GATES MUST PASS:
 * 1. packet.synthetic === true
 * 2. packet.classification === 'STRUCTURAL_EVENT'
 * 3. headline contains allow-listed keyword
 * 
 * If any gate fails → returns silently (no error, no log spam)
 * 
 * @param packet - Synthetic OSINT packet
 * @returns Generation result with proposal or skip reason
 */
export function generateWorldModelProposalFromOsint(
  packet: Phase24OsintPacket
): Phase24GenerationResult {
  
  // ═══════════════════════════ GATE 1: SYNTHETIC ═══════════════════════════
  if (!passesSyntheticGate(packet)) {
    // Silent return - non-synthetic packets are ignored
    return {
      success: false,
      skipped: true,
      skipReason: 'non_synthetic'
    };
  }
  
  // ═══════════════════════════ GATE 2: CLASSIFICATION ═══════════════════════════
  if (!passesClassificationGate(packet)) {
    // Silent return - non-structural events are ignored
    return {
      success: false,
      skipped: true,
      skipReason: 'non_structural_classification'
    };
  }
  
  // ═══════════════════════════ GATE 3: KEYWORD ═══════════════════════════
  if (!passesKeywordGate(packet)) {
    // Silent return - no structural keyword found
    return {
      success: false,
      skipped: true,
      skipReason: 'no_structural_keyword'
    };
  }
  
  // ═══════════════════════════ ALL GATES PASSED ═══════════════════════════
  
  // LOG: Structural OSINT detected (synthetic)
  logger.info('[PHASE 2.4] Structural OSINT detected (synthetic)');
  
  // Generate proposal ID
  const proposalId = generateProposalId();
  
  // Build proposal - EXACT schema from spec
  const proposal: Phase24Proposal = {
    proposalId,
    proposalType: 'ACTOR_ROLE_CHANGE',
    sourcePacketId: packet.id,
    preparedActions: [generatePreparedAction(packet)],
    autoReviewFlags: generateAutoReviewFlags(),
    status: 'pending',
    createdAt: new Date().toISOString(),
    synthetic: true,
    phase: PHASE_24_VERSION
  };
  
  return {
    success: true,
    proposal
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Validate packet structure before processing.
 * Returns error message or null if valid.
 */
export function validatePacket(packet: unknown): string | null {
  if (!packet || typeof packet !== 'object') {
    return 'Invalid packet: not an object';
  }
  
  const p = packet as Partial<Phase24OsintPacket>;
  
  if (!p.id || typeof p.id !== 'string') {
    return 'Invalid packet: missing or invalid id';
  }
  
  if (typeof p.synthetic !== 'boolean') {
    return 'Invalid packet: missing or invalid synthetic flag';
  }
  
  if (!p.classification || typeof p.classification !== 'string') {
    return 'Invalid packet: missing or invalid classification';
  }
  
  if (!p.headline || typeof p.headline !== 'string') {
    return 'Invalid packet: missing or invalid headline';
  }
  
  if (!p.timestamp || typeof p.timestamp !== 'string') {
    return 'Invalid packet: missing or invalid timestamp';
  }
  
  return null;
}
