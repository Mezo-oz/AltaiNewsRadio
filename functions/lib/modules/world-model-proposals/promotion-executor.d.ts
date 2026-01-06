/**
 * WORLD MODEL - PROMOTION EXECUTOR
 *
 * ADMIN-ONLY function that applies promoted proposals to canonical world models.
 *
 * EXACTLY-ONCE GUARANTEE via RTDB transaction CAS pattern.
 *
 * @version 1.0.0
 */
export interface PromotionResult {
    success: boolean;
    proposalId: string;
    actionsExecuted: number;
    actionsFailed: number;
    errors: string[];
    worldModelPath?: string;
}
/**
 * Execute promotion with exactly-once guarantee.
 */
export declare function executePromotion(proposalPath: string, promotedBy: string): Promise<PromotionResult>;
/**
 * Main entry point for promotion.
 */
export declare function promoteProposal(proposalPath: string, promotedBy: string): Promise<PromotionResult>;
//# sourceMappingURL=promotion-executor.d.ts.map