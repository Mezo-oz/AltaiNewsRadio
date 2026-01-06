/**
 * PHASE 2.5 - PHASE 2.4 ACTION EXECUTOR
 *
 * Executes Phase 2.4 prepared actions using the guarded write path.
 *
 * EXECUTION RULES (STRICT):
 * - Apply only the proposal's preparedActions
 * - No inference
 * - No merging
 * - No recomputation
 * - No side effects
 * - No additional writes
 *
 * Each action is executed VERBATIM.
 *
 * @version 2.5.0
 * @phase 2.5
 */
import { Phase24PreparedAction } from '../phase-2-4-osint/types';
import { AppliedActionRecord } from './types';
/**
 * Execute a single Phase 2.4 prepared action.
 *
 * Uses the guarded write path - will throw if not in promotion context.
 *
 * VERBATIM EXECUTION:
 * - No inference
 * - No merging
 * - No recomputation
 * - Exactly what the action specifies
 */
export declare function executePhase24Action(action: Phase24PreparedAction, index: number): Promise<AppliedActionRecord>;
/**
 * Execute all prepared actions for a proposal.
 *
 * ATOMIC: All actions must succeed for promotion to be considered successful.
 * However, we execute all and report failures rather than stopping early.
 */
export declare function executeAllPhase24Actions(actions: Phase24PreparedAction[]): Promise<AppliedActionRecord[]>;
/**
 * Check if all actions succeeded.
 */
export declare function allActionsSucceeded(results: AppliedActionRecord[]): boolean;
/**
 * Count successful/failed actions.
 */
export declare function countActionResults(results: AppliedActionRecord[]): {
    succeeded: number;
    failed: number;
};
/**
 * Get error messages from failed actions.
 */
export declare function getActionErrors(results: AppliedActionRecord[]): string[];
//# sourceMappingURL=phase24-action-executor.d.ts.map