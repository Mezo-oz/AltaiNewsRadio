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
import { Phase25PromotionLogEntry, AppliedActionRecord, PromoterIdentity } from './types';
/**
 * Generate unique promotion ID.
 * Format: "promo_<timestamp>_<random>"
 */
export declare function generatePromotionId(): string;
/**
 * Write promotion audit log entry.
 *
 * MANDATORY - Every promotion MUST call this.
 * Records are immutable after creation.
 */
export declare function writePromotionLog(promotionId: string, proposalId: string, appliedActions: AppliedActionRecord[], promotedBy: PromoterIdentity, promotionNote?: string): Promise<{
    success: boolean;
    error?: string;
}>;
/**
 * Get a promotion log entry by ID.
 */
export declare function getPromotionLog(promotionId: string): Promise<Phase25PromotionLogEntry | null>;
/**
 * Get promotion history for a proposal.
 */
export declare function getPromotionHistoryForProposal(proposalId: string): Promise<Phase25PromotionLogEntry[]>;
/**
 * List recent promotions.
 */
export declare function listRecentPromotions(limit?: number): Promise<Phase25PromotionLogEntry[]>;
/**
 * Check if a proposal has been promoted.
 */
export declare function hasProposalBeenPromoted(proposalId: string): Promise<boolean>;
//# sourceMappingURL=promotion-audit.d.ts.map