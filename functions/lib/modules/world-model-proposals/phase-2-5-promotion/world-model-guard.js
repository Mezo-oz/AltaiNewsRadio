"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports._enterPromotionContext = _enterPromotionContext;
exports._exitPromotionContext = _exitPromotionContext;
exports.isInPromotionContext = isInPromotionContext;
exports.getActivePromotionId = getActivePromotionId;
exports.guardedWorldModelWrite = guardedWorldModelWrite;
exports.isValidWorldModelPath = isValidWorldModelPath;
exports.normalizeWorldModelPath = normalizeWorldModelPath;
exports.assertGuardActive = assertGuardActive;
const utils_1 = require("../../../utils");
const firebase_functions_1 = require("firebase-functions");
// ═══════════════════════════════════════════════════════════════════════════════
// GUARD STATE
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Thread-local flag indicating we're in a promotion context.
 * Only set by the promotion entry point.
 */
let _promotionContextActive = false;
let _activePromotionId = null;
// ═══════════════════════════════════════════════════════════════════════════════
// CONTEXT MANAGEMENT (INTERNAL USE ONLY)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Enter promotion context.
 * INTERNAL - Only called by promoteWorldModelProposal.
 */
function _enterPromotionContext(promotionId) {
    if (_promotionContextActive) {
        throw new Error(`[PHASE 2.5 GUARD] Nested promotion context detected. ` +
            `Active: ${_activePromotionId}, Attempted: ${promotionId}`);
    }
    _promotionContextActive = true;
    _activePromotionId = promotionId;
}
/**
 * Exit promotion context.
 * INTERNAL - Only called by promoteWorldModelProposal.
 */
function _exitPromotionContext() {
    _promotionContextActive = false;
    _activePromotionId = null;
}
/**
 * Check if we're currently in a promotion context.
 */
function isInPromotionContext() {
    return _promotionContextActive;
}
/**
 * Get the active promotion ID (if in context).
 */
function getActivePromotionId() {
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
async function guardedWorldModelWrite(path, data, operation = 'set') {
    // HARD GUARD: Must be in promotion context
    if (!_promotionContextActive) {
        const errorMessage = `[PHASE 2.5 GUARD] ILLEGAL WRITE ATTEMPT to ${path}. ` +
            `World model writes are ONLY allowed through promoteWorldModelProposal(). ` +
            `This is a hard invariant violation.`;
        firebase_functions_1.logger.error(errorMessage);
        throw new Error(errorMessage);
    }
    // HARD GUARD: Path must be under world_model/
    if (!path.startsWith('world_model/')) {
        const errorMessage = `[PHASE 2.5 GUARD] Invalid path: ${path}. ` +
            `Expected path under world_model/`;
        firebase_functions_1.logger.error(errorMessage);
        throw new Error(errorMessage);
    }
    // Execute the write
    const db = (0, utils_1.getDb)();
    if (operation === 'set') {
        await db.ref(path).set(data);
    }
    else {
        await db.ref(path).update(data);
    }
    firebase_functions_1.logger.info(`[PHASE 2.5 GUARD] Write permitted: ${path} (promotion: ${_activePromotionId})`);
}
// ═══════════════════════════════════════════════════════════════════════════════
// PATH VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Validate that a path is a valid world model path.
 */
function isValidWorldModelPath(path) {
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
function normalizeWorldModelPath(path) {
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
async function assertGuardActive() {
    try {
        // This should throw
        await guardedWorldModelWrite('world_model/_guard_test', { test: true });
        // If we get here, guard is NOT active
        return false;
    }
    catch (error) {
        // Guard threw as expected
        return error.message.includes('ILLEGAL WRITE ATTEMPT');
    }
}
//# sourceMappingURL=world-model-guard.js.map