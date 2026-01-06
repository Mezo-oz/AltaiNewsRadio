"use strict";
/**
 * WORLD MODEL - PROMOTION EXECUTOR
 *
 * ADMIN-ONLY function that applies promoted proposals to canonical world models.
 *
 * EXACTLY-ONCE GUARANTEE via RTDB transaction CAS pattern.
 *
 * @version 1.0.0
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
exports.executePromotion = executePromotion;
exports.promoteProposal = promoteProposal;
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
const crypto = __importStar(require("crypto"));
const promotion_validation_1 = require("./promotion-validation");
const action_executors_1 = require("./action-executors");
const proposal_storage_1 = require("./proposal-storage");
function generatePromotionTxId() {
    return crypto.randomUUID();
}
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN EXECUTOR
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Execute promotion with exactly-once guarantee.
 */
async function executePromotion(proposalPath, promotedBy) {
    const db = (0, utils_1.getDb)();
    const promotionTxId = generatePromotionTxId();
    // STEP 1: Load and validate
    const proposal = await (0, proposal_storage_1.getProposal)(proposalPath);
    if (!proposal) {
        return {
            success: false,
            proposalId: 'unknown',
            actionsExecuted: 0,
            actionsFailed: 0,
            errors: [`Proposal not found at ${proposalPath}`]
        };
    }
    const validation = (0, promotion_validation_1.validateProposalForPromotion)(proposal);
    if (!validation.valid) {
        return {
            success: false,
            proposalId: proposal.proposalId,
            actionsExecuted: 0,
            actionsFailed: 0,
            errors: validation.errors
        };
    }
    // STEP 2: CAS CHECK - Exactly-once guarantee
    const promotionRef = db.ref(`${proposalPath}/promotion`);
    let alreadyPromoted = false;
    let existingTxId = null;
    try {
        await promotionRef.transaction((currentData) => {
            if (currentData && currentData.promotedAt) {
                alreadyPromoted = true;
                existingTxId = currentData.promotionTxId;
                return; // Abort
            }
            return {
                promotedAt: new Date().toISOString(),
                promotedBy,
                promotionTxId
            };
        });
    }
    catch (error) {
        return {
            success: false,
            proposalId: proposal.proposalId,
            actionsExecuted: 0,
            actionsFailed: 0,
            errors: [`CAS transaction failed: ${error.message}`]
        };
    }
    if (alreadyPromoted) {
        firebase_functions_1.logger.warn(`[Promotion] Already promoted: ${proposal.proposalId} (txId: ${existingTxId})`);
        return {
            success: true,
            proposalId: proposal.proposalId,
            actionsExecuted: 0,
            actionsFailed: 0,
            errors: [`Already promoted with txId: ${existingTxId}`]
        };
    }
    firebase_functions_1.logger.info(`[Promotion] Executing: ${proposal.proposalId} (txId: ${promotionTxId})`);
    // STEP 3: Create snapshot
    const snapshotPath = `world_model_snapshots/${proposal.country}/${proposal.proposalId}`;
    const worldModelPath = `world_model/actors/${proposal.country}`;
    try {
        const currentWorldModel = await db.ref(worldModelPath).once('value');
        if (currentWorldModel.exists()) {
            await db.ref(snapshotPath).set({
                snapshot: currentWorldModel.val(),
                proposalId: proposal.proposalId,
                createdAt: new Date().toISOString()
            });
        }
    }
    catch (error) {
        firebase_functions_1.logger.warn(`[Promotion] Snapshot failed: ${error.message}`);
    }
    // STEP 4: Execute actions
    const results = [];
    for (const action of proposal.preparedActions) {
        const result = await (0, action_executors_1.executeAction)(db, action, proposal.country);
        results.push(result);
        if (result.success) {
            firebase_functions_1.logger.info(`[Promotion] ✓ ${result.action}`);
        }
        else {
            firebase_functions_1.logger.error(`[Promotion] ✗ ${result.action}: ${result.error}`);
        }
    }
    // STEP 5: Record completion and lock
    const actionsExecuted = results.filter(r => r.success).length;
    const actionsFailed = results.filter(r => !r.success).length;
    const errors = results.filter(r => !r.success).map(r => r.error || 'Unknown error');
    await db.ref(proposalPath).update({
        promotionExecutedAt: new Date().toISOString(),
        promotionResults: { actionsExecuted, actionsFailed, errors },
        locked: true,
        lockedAt: new Date().toISOString(),
        lockedReason: 'Promotion executed - proposal is now immutable'
    });
    // Write audit log
    await db.ref(`world_model_audit_log/${proposal.proposalId}/${Date.now()}`).set({
        proposalId: proposal.proposalId,
        timestamp: new Date().toISOString(),
        action: 'promoted',
        notes: `Executed ${actionsExecuted}/${proposal.preparedActions.length} actions. Locked.`
    });
    firebase_functions_1.logger.info(`[Promotion] Complete: ${actionsExecuted} ok, ${actionsFailed} failed`);
    return {
        success: actionsFailed === 0,
        proposalId: proposal.proposalId,
        actionsExecuted,
        actionsFailed,
        errors,
        worldModelPath
    };
}
/**
 * Main entry point for promotion.
 */
async function promoteProposal(proposalPath, promotedBy) {
    const statusResult = await (0, proposal_storage_1.updateProposalStatus)(proposalPath, 'promoted', promotedBy);
    if (!statusResult.success) {
        return {
            success: false,
            proposalId: 'unknown',
            actionsExecuted: 0,
            actionsFailed: 0,
            errors: [statusResult.error || 'Failed to update status']
        };
    }
    return executePromotion(proposalPath, promotedBy);
}
//# sourceMappingURL=promotion-executor.js.map