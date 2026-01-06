/**
 * PHASE 2.4 - WORLD MODEL PROPOSAL GENERATION FROM SYNTHETIC OSINT
 * 
 * Type definitions for the isolated proposal generation pipeline.
 * 
 * ⚠️ HARD CONSTRAINTS:
 * - This module is COMPLETELY ISOLATED from assessment logic
 * - No imports from assessments, markets, or promotion modules
 * - Proposals are NEVER auto-applied
 * - Only synthetic OSINT packets are processed
 * 
 * @version 2.4.0
 * @phase 2.4
 */

// ═══════════════════════════════════════════════════════════════════════════════
// OSINT PACKET (INPUT)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * OSINT packet classification types.
 * Only STRUCTURAL_EVENT triggers proposal generation.
 */
export type OsintClassification = 
  | 'STRUCTURAL_EVENT'
  | 'TACTICAL_EVENT'
  | 'ROUTINE_UPDATE'
  | 'ANALYSIS'
  | 'UNKNOWN';

/**
 * Synthetic OSINT packet for Phase 2.4 proposal generation.
 * 
 * GATE REQUIREMENTS (ALL must be true):
 * 1. synthetic === true
 * 2. classification === 'STRUCTURAL_EVENT'
 * 3. headline contains allow-listed keyword
 */
export interface Phase24OsintPacket {
  /** Unique packet identifier */
  id: string;
  
  /** MUST be true for proposal generation */
  synthetic: boolean;
  
  /** MUST be 'STRUCTURAL_EVENT' for proposal generation */
  classification: OsintClassification;
  
  /** Headline text - checked against keyword allow-list */
  headline: string;
  
  /** Full text content (optional, for future use) */
  content?: string;
  
  /** ISO timestamp of packet creation */
  timestamp: string;
  
  /** Country/region code */
  country?: string;
  
  /** Source identifier */
  source?: string;
  
  /** Additional metadata */
  metadata?: {
    actorName?: string;
    role?: string;
    appointedBy?: string;
    effectiveDate?: string;
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROPOSAL SCHEMA (OUTPUT) - EXACT SPEC FROM PROMPT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Prepared action for role update.
 * EXACT structure from spec.
 */
export interface Phase24PreparedAction {
  actionType: 'UPDATE_ROLE';
  targetPath: string;  // e.g., "/world_model/<country>/actors/<actorId>"
  previousValue: null;
  proposedValue: {
    role: string;
    appointedBy: string;
    effectiveDate: string;  // YYYY-MM-DD
  };
}

/**
 * Auto-review flags for Phase 2.4 proposals.
 * EXACT structure from spec - all true for V1.
 */
export interface Phase24AutoReviewFlags {
  requiresHumanApproval: true;
  structuralChange: true;
  leadershipImpact: true;
  confidenceHigh: true;
}

/**
 * Phase 2.4 Proposal - EXACT schema from spec.
 * 
 * ⚠️ DO NOT add new fields
 * ⚠️ DO NOT add applied/approved states
 */
export interface Phase24Proposal {
  /** Format: "wm_prop_<timestamp>_<random>" */
  proposalId: string;
  
  /** Fixed to 'ACTOR_ROLE_CHANGE' for V1 */
  proposalType: 'ACTOR_ROLE_CHANGE';
  
  /** Reference to source packet */
  sourcePacketId: string;
  
  /** Pre-computed actions (never executed in Phase 2.4) */
  preparedActions: Phase24PreparedAction[];
  
  /** Advisory flags - all true for V1 */
  autoReviewFlags: Phase24AutoReviewFlags;
  
  /** ALWAYS 'pending' - no promotion in Phase 2.4 */
  status: 'pending';
  
  /** ISO timestamp */
  createdAt: string;
  
  /** MUST be true */
  synthetic: true;
  
  /** Version marker */
  phase: '2.4';
}

// ═══════════════════════════════════════════════════════════════════════════════
// RESULT TYPES
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Result of proposal generation attempt.
 */
export interface Phase24GenerationResult {
  success: boolean;
  proposal?: Phase24Proposal;
  skipped?: boolean;
  skipReason?: string;
}

/**
 * Result of proposal write operation.
 */
export interface Phase24WriteResult {
  success: boolean;
  path?: string;
  proposalId?: string;
  error?: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Storage path for Phase 2.4 generated proposals.
 * HARD BOUNDARY - no writes elsewhere.
 */
export const PHASE_24_STORAGE_PATH = 'world_model_proposals_generated';

/**
 * Phase identifier.
 */
export const PHASE_24_VERSION = '2.4' as const;
