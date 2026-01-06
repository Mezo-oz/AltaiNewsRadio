/**
 * PHASE 2.5 - MANUAL PROMOTION TYPES
 * 
 * Type definitions for the manual promotion system.
 * 
 * ⚠️ HARD CONSTRAINTS:
 * - NO automatic promotion
 * - NO proposal auto-application
 * - NO assessment triggers
 * - NO Polymarket interaction
 * 
 * @version 2.5.0
 * @phase 2.5
 */

// ═══════════════════════════════════════════════════════════════════════════════
// PROMOTER IDENTITY
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Identity of the user promoting a proposal.
 * MUST be admin or reviewer.
 */
export interface PromoterIdentity {
  uid: string;
  role: 'admin' | 'reviewer';
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROMOTION RESULT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Result of a promotion attempt.
 */
export interface Phase25PromotionResult {
  success: boolean;
  proposalId: string;
  promotionId?: string;
  actionsApplied: number;
  actionsFailed: number;
  errors: string[];
  appliedAt?: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROMOTION AUDIT LOG
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Applied action record for audit log.
 */
export interface AppliedActionRecord {
  actionType: string;
  targetPath: string;
  success: boolean;
  error?: string;
}

/**
 * Promotion audit log entry.
 * EXACT schema from spec.
 */
export interface Phase25PromotionLogEntry {
  promotionId: string;
  proposalId: string;
  appliedActions: AppliedActionRecord[];
  promotedBy: PromoterIdentity;
  promotionNote?: string;
  appliedAt: string;
  phase: '2.5';
}

// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Validation result for Phase 2.4 proposals.
 */
export interface Phase24ValidationResult {
  valid: boolean;
  errors: string[];
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Storage path for Phase 2.4 proposals (read source).
 */
export const PHASE_24_PROPOSALS_PATH = 'world_model_proposals_generated';

/**
 * Storage path for promotion audit log.
 */
export const PHASE_25_PROMOTION_LOG_PATH = 'world_model_promotion_log';

/**
 * Phase identifier.
 */
export const PHASE_25_VERSION = '2.5' as const;

/**
 * Valid proposal statuses for promotion.
 */
export const PROMOTABLE_STATUSES = ['pending', 'proposed'] as const;
