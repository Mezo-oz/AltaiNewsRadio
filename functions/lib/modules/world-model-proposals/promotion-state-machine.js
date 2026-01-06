"use strict";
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
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.claimPromotion = claimPromotion;
exports.markPromotionApplied = markPromotionApplied;
exports.markPromotionFailed = markPromotionFailed;
exports.getPromotionState = getPromotionState;
exports.findStaleClaims = findStaleClaims;
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
const crypto = __importStar(require("crypto"));
// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════
const CLAIM_TIMEOUT_MINUTES = 10;
function generateTxId() {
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
async function claimPromotion(proposalId, claimedBy) {
    const db = (0, utils_1.getDb)();
    const adminRef = db.ref(`world_model_proposals_admin/${proposalId}/promotion`);
    const txId = generateTxId();
    const now = new Date().toISOString();
    try {
        const result = await adminRef.transaction((current) => {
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
                    firebase_functions_1.logger.warn(`[PromotionStateMachine] Reclaiming stale promotion`, {
                        proposalId: 'unknown', // Not available in transaction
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
            const current = result.snapshot.val();
            if ((current === null || current === void 0 ? void 0 : current.state) === 'applied') {
                return {
                    success: true,
                    alreadyApplied: true,
                    promotionTxId: current.promotionTxId
                };
            }
            return {
                success: false,
                alreadyApplied: false,
                promotionTxId: '',
                error: 'Promotion already in progress'
            };
        }
        firebase_functions_1.logger.info(`[PromotionStateMachine] Claimed: ${proposalId} → ${txId}`);
        return {
            success: true,
            alreadyApplied: false,
            promotionTxId: txId
        };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[PromotionStateMachine] Claim failed: ${error.message}`);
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
async function markPromotionApplied(proposalId, promotionTxId, appliedBy) {
    const db = (0, utils_1.getDb)();
    const adminRef = db.ref(`world_model_proposals_admin/${proposalId}/promotion`);
    try {
        const result = await adminRef.transaction((current) => {
            // Must be in claimed state with matching txId
            if (!current || current.state !== 'claimed') {
                return; // Abort
            }
            if (current.promotionTxId !== promotionTxId) {
                return; // Abort - stale claim
            }
            return Object.assign(Object.assign({}, current), { state: 'applied', appliedAt: new Date().toISOString(), appliedBy });
        });
        if (!result.committed) {
            const current = result.snapshot.val();
            if ((current === null || current === void 0 ? void 0 : current.state) === 'applied') {
                // Already applied - idempotent success
                return { success: true };
            }
            return {
                success: false,
                error: 'Claim expired or txId mismatch'
            };
        }
        firebase_functions_1.logger.info(`[PromotionStateMachine] Applied: ${proposalId}`);
        return { success: true };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[PromotionStateMachine] Apply failed: ${error.message}`);
        return { success: false, error: error.message };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// ERROR HANDLING
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Mark promotion as failed (releases claim).
 */
async function markPromotionFailed(proposalId, promotionTxId, error) {
    const db = (0, utils_1.getDb)();
    try {
        await db.ref(`world_model_proposals_admin/${proposalId}/promotion`).transaction((current) => {
            if (!current || current.promotionTxId !== promotionTxId) {
                return; // Not our claim
            }
            return {
                state: 'none',
                lastFailedTxId: promotionTxId,
                lastError: error,
                lastFailedAt: new Date().toISOString()
            };
        });
        firebase_functions_1.logger.warn(`[PromotionStateMachine] Failed: ${proposalId} - ${error}`);
    }
    catch (err) {
        firebase_functions_1.logger.error(`[PromotionStateMachine] markFailed error: ${err.message}`);
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// QUERY
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Get current promotion state.
 */
async function getPromotionState(proposalId) {
    const db = (0, utils_1.getDb)();
    try {
        const snap = await db.ref(`world_model_proposals_admin/${proposalId}/promotion`).once('value');
        return snap.exists() ? snap.val() : null;
    }
    catch (_a) {
        return null;
    }
}
/**
 * Find stale claims (for recovery).
 */
async function findStaleClaims() {
    const db = (0, utils_1.getDb)();
    const stale = [];
    const cutoff = Date.now() - (CLAIM_TIMEOUT_MINUTES * 60 * 1000);
    try {
        const snap = await db.ref('world_model_proposals_admin').once('value');
        snap.forEach((child) => {
            var _a;
            const promo = (_a = child.val()) === null || _a === void 0 ? void 0 : _a.promotion;
            if ((promo === null || promo === void 0 ? void 0 : promo.state) === 'claimed' && promo.claimedAt) {
                if (new Date(promo.claimedAt).getTime() < cutoff) {
                    stale.push(child.key);
                }
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error(`[PromotionStateMachine] findStaleClaims error: ${error.message}`);
    }
    return stale;
}
//# sourceMappingURL=promotion-state-machine.js.map