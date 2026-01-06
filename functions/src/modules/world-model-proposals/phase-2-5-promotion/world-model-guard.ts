/**
 * PHASE 2.5 - WORLD MODEL WRITE GUARD
 * 
 * ⚠️ HARD GUARDRAIL - MOST IMPORTANT FILE IN PHASE 2.5
 * 
 * This module enforces the invariant that /world_model/* can ONLY be written
 * through the promotion path. Any attempt to write outside this path throws.
 * 
 * After Phase 2.5, it is IMPOSSIBLE to mutate /world_model/* without
 * explicit proposal promotion.
 * 
 * @version 2.5.0
 * @phase 2.5
 */

import { getDb } from '../../../utils';
import { logger } from 'firebase-functions';

// ═══════════════════════════════════════════════════════════════════════════════
// GUARD STATE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Thread-local flag indicating we're in a promotion context.
 * Only set by the promotion entry point.
 */
let _promotionContextActive = false;
let _activePromotionId: string | null = null;

// ═══════════════════════════════════════════════════════════════════════════════
// CONTEXT MANAGEMENT (INTERNAL USE ONLY)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Enter promotion context.
 * INTERNAL - Only called by promoteWorldModelProposal.
 */
export function _enterPromotionContext(promotionId: string): void {
  if (_promotionContextActive) {
    throw new Error(
      `[PHASE 2.5 GUARD] Nested promotion context detected. ` +
      `Active: ${_activePromotionId}, Attempted: ${promotionId}`
    );
  }
  _promotionContextActive = true;
  _activePromotionId = promotionId;
}

/**
 * Exit promotion context.
 * INTERNAL - Only called by promoteWorldModelProposal.
 */
export function _exitPromotionContext(): void {
  _promotionContextActive = false;
  _activePromotionId = null;
}

/**
 * Check if we're currently in a promotion context.
 */
export function isInPromotionContext(): boolean {
  return _promotionContextActive;
}

/**
 * Get the active promotion ID (if in context).
 */
export function getActivePromotionId(): string | null {
  return _activePromotionId;
}

// ═══════════════════════════════════════════════════════════════════════════════
// GUARDED WRITE FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Write to world model - ONLY ALLOWED IN PROMOTION CONTEXT.
 * 
 * This is the ONLY function that should write to /world_model/*.
 * All other code paths must use this function.
 * 
 * @throws Error if called outside promotion context
 */
export async function guardedWorldModelWrite(
  path: string,
  data: any,
  operation: 'set' | 'update' = 'set'
): Promise<void> {
  // HARD GUARD: Must be in promotion context
  if (!_promotionContextActive) {
    const errorMessage = 
      `[PHASE 2.5 GUARD] ILLEGAL WRITE ATTEMPT to ${path}. ` +
      `World model writes are ONLY allowed through promoteWorldModelProposal(). ` +
      `This is a hard invariant violation.`;
    
    logger.error(errorMessage);
    throw new Error(errorMessage);
  }
  
  // HARD GUARD: Path must be under world_model/
  if (!path.startsWith('world_model/')) {
    const errorMessage = 
      `[PHASE 2.5 GUARD] Invalid path: ${path}. ` +
      `Expected path under world_model/`;
    
    logger.error(errorMessage);
    throw new Error(errorMessage);
  }
  
  // Execute the write
  const db = getDb();
  
  if (operation === 'set') {
    await db.ref(path).set(data);
  } else {
    await db.ref(path).update(data);
  }
  
  logger.info(`[PHASE 2.5 GUARD] Write permitted: ${path} (promotion: ${_activePromotionId})`);
}

// ═══════════════════════════════════════════════════════════════════════════════
// PATH VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Validate that a path is a valid world model path.
 */
export function isValidWorldModelPath(path: string): boolean {
  if (!path || typeof path !== 'string') {
    return false;
  }
  
  // Must start with world_model/
  if (!path.startsWith('world_model/') && !path.startsWith('/world_model/')) {
    return false;
  }
  
  // No parent directory traversal
  if (path.includes('..')) {
    return false;
  }
  
  return true;
}

/**
 * Normalize a world model path (remove leading slash, ensure prefix).
 */
export function normalizeWorldModelPath(path: string): string {
  let normalized = path;
  
  // Remove leading slash
  if (normalized.startsWith('/')) {
    normalized = normalized.substring(1);
  }
  
  // Ensure world_model prefix
  if (!normalized.startsWith('world_model/')) {
    normalized = `world_model/${normalized}`;
  }
  
  return normalized;
}

// ═══════════════════════════════════════════════════════════════════════════════
// GUARD ASSERTION (FOR TESTING)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Assert that a direct write to world_model would fail.
 * Used for testing the guard.
 */
export async function assertGuardActive(): Promise<boolean> {
  try {
    // This should throw
    await guardedWorldModelWrite('world_model/_guard_test', { test: true });
    // If we get here, guard is NOT active
    return false;
  } catch (error: any) {
    // Guard threw as expected
    return error.message.includes('ILLEGAL WRITE ATTEMPT');
  }
}
