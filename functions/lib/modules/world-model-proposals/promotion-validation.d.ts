/**
 * WORLD MODEL - PROMOTION VALIDATION
 *
 * Validates proposals before promotion execution.
 *
 * @version 1.0.0
 */
import { PreparedAction } from './types-actions';
import { WorldModelProposal } from './types-proposal';
export declare function validateProposalForPromotion(proposal: WorldModelProposal): {
    valid: boolean;
    errors: string[];
};
export declare function validatePreparedAction(action: PreparedAction, index: number): string[];
//# sourceMappingURL=promotion-validation.d.ts.map