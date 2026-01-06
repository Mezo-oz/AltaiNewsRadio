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
/**
 * Enter promotion context.
 * INTERNAL - Only called by promoteWorldModelProposal.
 */
export declare function _enterPromotionContext(promotionId: string): void;
/**
 * Exit promotion context.
 * INTERNAL - Only called by promoteWorldModelProposal.
 */
export declare function _exitPromotionContext(): void;
/**
 * Check if we're currently in a promotion context.
 */
export declare function isInPromotionContext(): boolean;
/**
 * Get the active promotion ID (if in context).
 */
export declare function getActivePromotionId(): string | null;
/**
 * Write to world model - ONLY ALLOWED IN PROMOTION CONTEXT.
 *
 * This is the ONLY function that should write to /world_model/*.
 * All other code paths must use this function.
 *
 * @throws Error if called outside promotion context
 */
export declare function guardedWorldModelWrite(path: string, data: any, operation?: 'set' | 'update'): Promise<void>;
/**
 * Validate that a path is a valid world model path.
 */
export declare function isValidWorldModelPath(path: string): boolean;
/**
 * Normalize a world model path (remove leading slash, ensure prefix).
 */
export declare function normalizeWorldModelPath(path: string): string;
/**
 * Assert that a direct write to world_model would fail.
 * Used for testing the guard.
 */
export declare function assertGuardActive(): Promise<boolean>;
//# sourceMappingURL=world-model-guard.d.ts.map