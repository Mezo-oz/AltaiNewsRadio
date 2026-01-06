/**
 * PHASE 2.5 - PROMOTION AUDIT LOG
 * 
 * MANDATORY audit logging for all promotions.
 * Every promotion appends an immutable record.
 * 
 * Storage: /world_model_promotion_log/{promotionId}
 * 
 * @version 2.5.0
 * @phase 2.5
 */

import { getDb } from '../../../utils';
import { logger } from 'firebase-functions';
import * as crypto from 'crypto';
import {
  Phase25PromotionLogEntry,
  AppliedActionRecord,
  PromoterIdentity,
  PHASE_25_PROMOTION_LOG_PATH,
  PHASE_25_VERSION
} from './types';

// ═══════════════════════════════════════════════════════════════════════════════
// ID GENERATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Generate unique promotion ID.
 * Format: "promo_<timestamp>_<random>"
 */
export function generatePromotionId(): string {
  const timestamp = Date.now();
  const random = crypto.randomBytes(4).toString('hex');
  return `promo_${timestamp}_${random}`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// WRITE OPERATIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Write promotion audit log entry.
 * 
 * MANDATORY - Every promotion MUST call this.
 * Records are immutable after creation.
 */
export async function writePromotionLog(
  promotionId: string,
  proposalId: string,
  appliedActions: AppliedActionRecord[],
  promotedBy: PromoterIdentity,
  promotionNote?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const db = getDb();
    const path = `${PHASE_25_PROMOTION_LOG_PATH}/${promotionId}`;
    
    // Build the log entry - EXACT schema from spec
    const entry: Phase25PromotionLogEntry = {
      promotionId,
      proposalId,
      appliedActions,
      promotedBy: {
        uid: promotedBy.uid,
        role: promotedBy.role
      },
      appliedAt: new Date().toISOString(),
      phase: PHASE_25_VERSION
    };
    
    // Add optional note
    if (promotionNote) {
      entry.promotionNote = promotionNote;
    }
    
    // Write to database
    await db.ref(path).set(entry);
    
    logger.info(`[PHASE 2.5] Promotion logged: ${promotionId}`);
    
    return { success: true };
    
  } catch (error: any) {
    logger.error(`[PHASE 2.5] Failed to write promotion log: ${error.message}`);
    return { success: false, error: error.message };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// READ OPERATIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Get a promotion log entry by ID.
 */
export async function getPromotionLog(
  promotionId: string
): Promise<Phase25PromotionLogEntry | null> {
  try {
    const db = getDb();
    const path = `${PHASE_25_PROMOTION_LOG_PATH}/${promotionId}`;
    
    const snapshot = await db.ref(path).once('value');
    
    if (!snapshot.exists()) {
      return null;
    }
    
    return snapshot.val() as Phase25PromotionLogEntry;
    
  } catch (error: any) {
    logger.error(`[PHASE 2.5] Failed to get promotion log: ${error.message}`);
    return null;
  }
}

/**
 * Get promotion history for a proposal.
 */
export async function getPromotionHistoryForProposal(
  proposalId: string
): Promise<Phase25PromotionLogEntry[]> {
  try {
    const db = getDb();
    const snapshot = await db.ref(PHASE_25_PROMOTION_LOG_PATH)
      .orderByChild('proposalId')
      .equalTo(proposalId)
      .once('value');
    
    if (!snapshot.exists()) {
      return [];
    }
    
    const entries: Phase25PromotionLogEntry[] = [];
    snapshot.forEach((child) => {
      entries.push(child.val() as Phase25PromotionLogEntry);
    });
    
    return entries.sort((a, b) => 
      new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime()
    );
    
  } catch (error: any) {
    logger.error(`[PHASE 2.5] Failed to get promotion history: ${error.message}`);
    return [];
  }
}

/**
 * List recent promotions.
 */
export async function listRecentPromotions(
  limit: number = 20
): Promise<Phase25PromotionLogEntry[]> {
  try {
    const db = getDb();
    const snapshot = await db.ref(PHASE_25_PROMOTION_LOG_PATH)
      .orderByChild('appliedAt')
      .limitToLast(limit)
      .once('value');
    
    if (!snapshot.exists()) {
      return [];
    }
    
    const entries: Phase25PromotionLogEntry[] = [];
    snapshot.forEach((child) => {
      entries.push(child.val() as Phase25PromotionLogEntry);
    });
    
    // Sort by appliedAt descending (most recent first)
    return entries.sort((a, b) => 
      new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime()
    );
    
  } catch (error: any) {
    logger.error(`[PHASE 2.5] Failed to list promotions: ${error.message}`);
    return [];
  }
}

/**
 * Check if a proposal has been promoted.
 */
export async function hasProposalBeenPromoted(
  proposalId: string
): Promise<boolean> {
  const history = await getPromotionHistoryForProposal(proposalId);
  return history.length > 0;
}
