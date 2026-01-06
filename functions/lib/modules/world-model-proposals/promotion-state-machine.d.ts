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
/**
 * Claim a proposal for promotion.
 *
 * RTDB transaction ensures exactly-once claim.
 * Returns existing txId if already applied (idempotent).
 * Reclaims if previous claim timed out.
 */
export declare function claimPromotion(proposalId: string, claimedBy: string): Promise<ClaimResult>;
/**
 * Mark promotion as applied after actions complete.
 *
 * Must provide the txId from claim phase.
 * Fails if txId doesn't match (stale claim).
 */
export declare function markPromotionApplied(proposalId: string, promotionTxId: string, appliedBy: string): Promise<ApplyResult>;
/**
 * Mark promotion as failed (releases claim).
 */
export declare function markPromotionFailed(proposalId: string, promotionTxId: string, error: string): Promise<void>;
/**
 * Get current promotion state.
 */
export declare function getPromotionState(proposalId: string): Promise<PromotionRecord | null>;
/**
 * Find stale claims (for recovery).
 */
export declare function findStaleClaims(): Promise<string[]>;
//# sourceMappingURL=promotion-state-machine.d.ts.map