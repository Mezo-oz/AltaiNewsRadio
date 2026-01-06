"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.executePhase24Action = executePhase24Action;
exports.executeAllPhase24Actions = executeAllPhase24Actions;
exports.allActionsSucceeded = allActionsSucceeded;
exports.countActionResults = countActionResults;
exports.getActionErrors = getActionErrors;
const firebase_functions_1 = require("firebase-functions");
const world_model_guard_1 = require("./world-model-guard");
// ═══════════════════════════════════════════════════════════════════════════════
// ACTION EXECUTION
// ═══════════════════════════════════════════════════════════════════════════════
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
async function executePhase24Action(action, index) {
    const startTime = Date.now();
    try {
        // Normalize the target path
        const normalizedPath = (0, world_model_guard_1.normalizeWorldModelPath)(action.targetPath);
        // Execute based on action type
        switch (action.actionType) {
            case 'UPDATE_ROLE':
                await executeUpdateRoleAction(normalizedPath, action);
                break;
            default:
                throw new Error(`Unknown action type: ${action.actionType}`);
        }
        const duration = Date.now() - startTime;
        firebase_functions_1.logger.info(`[PHASE 2.5] Action[${index}] ${action.actionType} completed in ${duration}ms`);
        return {
            actionType: action.actionType,
            targetPath: normalizedPath,
            success: true
        };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[PHASE 2.5] Action[${index}] ${action.actionType} failed: ${error.message}`);
        return {
            actionType: action.actionType,
            targetPath: action.targetPath,
            success: false,
            error: error.message
        };
    }
}
/**
 * Execute UPDATE_ROLE action.
 *
 * Sets the proposedValue at the target path.
 * VERBATIM - no merging with existing data.
 */
async function executeUpdateRoleAction(normalizedPath, action) {
    // Build the update data
    const updateData = Object.assign(Object.assign({}, action.proposedValue), { updatedAt: new Date().toISOString(), updatedBy: 'phase_2_5_promotion', promotionPhase: '2.5' });
    // Execute via guarded write
    await (0, world_model_guard_1.guardedWorldModelWrite)(normalizedPath, updateData, 'update');
}
// ═══════════════════════════════════════════════════════════════════════════════
// BATCH EXECUTION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Execute all prepared actions for a proposal.
 *
 * ATOMIC: All actions must succeed for promotion to be considered successful.
 * However, we execute all and report failures rather than stopping early.
 */
async function executeAllPhase24Actions(actions) {
    const results = [];
    for (let i = 0; i < actions.length; i++) {
        const result = await executePhase24Action(actions[i], i);
        results.push(result);
    }
    return results;
}
/**
 * Check if all actions succeeded.
 */
function allActionsSucceeded(results) {
    return results.every(r => r.success);
}
/**
 * Count successful/failed actions.
 */
function countActionResults(results) {
    return {
        succeeded: results.filter(r => r.success).length,
        failed: results.filter(r => !r.success).length
    };
}
/**
 * Get error messages from failed actions.
 */
function getActionErrors(results) {
    return results
        .filter(r => !r.success && r.error)
        .map(r => `${r.actionType}: ${r.error}`);
}
//# sourceMappingURL=phase24-action-executor.js.map