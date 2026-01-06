/**
 * PROMOTION STATE MACHINE
 * 
 * FIX #2: Exactly-once promotion with retry-safe state transitions.
 * No limbo states - claimed proposals are retryable.
 * 
 * States: none → claimed → applied
 * 
 * @version 1.1.0
 */

import { getDb } from '../../utils';
import { logger } from 'firebase-functions';
import * as crypto from 'crypto';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export type PromotionState = 'none' | 'claimed' | 'applied';

export interface PromotionRecord {
  state: PromotionState;
  promotionTxId?: string;
  claimedAt?: string;
  claimedBy?: string;
  appliedAt?: string;
  appliedBy?: string;
  error?: string;
}

export interface ClaimResult {
  success: boolean;
  alreadyApplied: boolean;
  promotionTxId: string;
  error?: string;
}

export interface ApplyResult {
  success: boolean;
  error?: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════

const CLAIM_TIMEOUT_MINUTES = 10;

function generateTxId(): string {
  return `tx_${Date.now().toString(36)}_${crypto.randomBytes(8).toString('hex')}`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CLAIM PHASE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Claim a proposal for promotion.
 * 
 * RTDB transaction ensures exactly-once claim.
 * Returns existing txId if already applied (idempotent).
 * Reclaims if previous claim timed out.
 */
export async function claimPromotion(
  proposalId: string,
  claimedBy: string
): Promise<ClaimResult> {
  const db = getDb();
  const adminRef = db.ref(`world_model_proposals_admin/${proposalId}/promotion`);
  
  const txId = generateTxId();
  const now = new Date().toISOString();
  
  try {
    const result = await adminRef.transaction((current: PromotionRecord | null) => {
      // No existing record - claim it
      if (!current || current.state === 'none') {
        return {
          state: 'claimed',
          promotionTxId: txId,
          claimedAt: now,
          claimedBy
        };
      }
      
      // Already applied - idempotent success
      if (current.state === 'applied') {
        return; // Abort transaction, return current
      }
      
      // Claimed but timed out - reclaim
      if (current.state === 'claimed' && current.claimedAt) {
        const claimedTime = new Date(current.claimedAt).getTime();
        const timeoutMs = CLAIM_TIMEOUT_MINUTES * 60 * 1000;
        
        if (Date.now() - claimedTime > timeoutMs) {
          logger.warn(`[PromotionStateMachine] Reclaiming stale promotion`, {
            proposalId: 'unknown',  // Not available in transaction
            staleTxId: current.promotionTxId,
            staleClaimedAt: current.claimedAt,
            staleAgeMinutes: Math.round((Date.now() - claimedTime) / 60000)
          });
          return {
            state: 'claimed',
            promotionTxId: txId,
            claimedAt: now,
            claimedBy,
            previousTxId: current.promotionTxId
          };
        }
      }
      
      // Claimed and not timed out - abort
      return;
    });
    
    if (!result.committed) {
      // Transaction aborted - check why
      const current = result.snapshot.val() as PromotionRecord;
      
      if (current?.state === 'applied') {
        return {
          success: true,
          alreadyApplied: true,
          promotionTxId: current.promotionTxId!
        };
      }
      
      return {
        success: false,
        alreadyApplied: false,
        promotionTxId: '',
        error: 'Promotion already in progress'
      };
    }
    
    logger.info(`[PromotionStateMachine] Claimed: ${proposalId} → ${txId}`);
    
    return {
      success: true,
      alreadyApplied: false,
      promotionTxId: txId
    };
    
  } catch (error: any) {
    logger.error(`[PromotionStateMachine] Claim failed: ${error.message}`);
    return {
      success: false,
      alreadyApplied: false,
      promotionTxId: '',
      error: error.message
    };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// APPLY PHASE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Mark promotion as applied after actions complete.
 * 
 * Must provide the txId from claim phase.
 * Fails if txId doesn't match (stale claim).
 */
export async function markPromotionApplied(
  proposalId: string,
  promotionTxId: string,
  appliedBy: string
): Promise<ApplyResult> {
  const db = getDb();
  const adminRef = db.ref(`world_model_proposals_admin/${proposalId}/promotion`);
  
  try {
    const result = await adminRef.transaction((current: PromotionRecord | null) => {
      // Must be in claimed state with matching txId
      if (!current || current.state !== 'claimed') {
        return; // Abort
      }
      
      if (current.promotionTxId !== promotionTxId) {
        return; // Abort - stale claim
      }
      
      return {
        ...current,
        state: 'applied',
        appliedAt: new Date().toISOString(),
        appliedBy
      };
    });
    
    if (!result.committed) {
      const current = result.snapshot.val() as PromotionRecord;
      
      if (current?.state === 'applied') {
        // Already applied - idempotent success
        return { success: true };
      }
      
      return {
        success: false,
        error: 'Claim expired or txId mismatch'
      };
    }
    
    logger.info(`[PromotionStateMachine] Applied: ${proposalId}`);
    return { success: true };
    
  } catch (error: any) {
    logger.error(`[PromotionStateMachine] Apply failed: ${error.message}`);
    return { success: false, error: error.message };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// ERROR HANDLING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Mark promotion as failed (releases claim).
 */
export async function markPromotionFailed(
  proposalId: string,
  promotionTxId: string,
  error: string
): Promise<void> {
  const db = getDb();
  
  try {
    await db.ref(`world_model_proposals_admin/${proposalId}/promotion`).transaction(
      (current: PromotionRecord | null) => {
        if (!current || current.promotionTxId !== promotionTxId) {
          return; // Not our claim
        }
        
        return {
          state: 'none',
          lastFailedTxId: promotionTxId,
          lastError: error,
          lastFailedAt: new Date().toISOString()
        };
      }
    );
    
    logger.warn(`[PromotionStateMachine] Failed: ${proposalId} - ${error}`);
    
  } catch (err: any) {
    logger.error(`[PromotionStateMachine] markFailed error: ${err.message}`);
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// QUERY
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Get current promotion state.
 */
export async function getPromotionState(proposalId: string): Promise<PromotionRecord | null> {
  const db = getDb();
  
  try {
    const snap = await db.ref(`world_model_proposals_admin/${proposalId}/promotion`).once('value');
    return snap.exists() ? snap.val() : null;
  } catch {
    return null;
  }
}

/**
 * Find stale claims (for recovery).
 */
export async function findStaleClaims(): Promise<string[]> {
  const db = getDb();
  const stale: string[] = [];
  const cutoff = Date.now() - (CLAIM_TIMEOUT_MINUTES * 60 * 1000);
  
  try {
    const snap = await db.ref('world_model_proposals_admin').once('value');
    
    snap.forEach((child: any) => {
      const promo = child.val()?.promotion as PromotionRecord;
      if (promo?.state === 'claimed' && promo.claimedAt) {
        if (new Date(promo.claimedAt).getTime() < cutoff) {
          stale.push(child.key);
        }
      }
    });
    
  } catch (error: any) {
    logger.error(`[PromotionStateMachine] findStaleClaims error: ${error.message}`);
  }
  
  return stale;
}
