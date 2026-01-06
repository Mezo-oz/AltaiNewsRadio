"use strict";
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
exports.generatePromotionId = generatePromotionId;
exports.writePromotionLog = writePromotionLog;
exports.getPromotionLog = getPromotionLog;
exports.getPromotionHistoryForProposal = getPromotionHistoryForProposal;
exports.listRecentPromotions = listRecentPromotions;
exports.hasProposalBeenPromoted = hasProposalBeenPromoted;
const utils_1 = require("../../../utils");
const firebase_functions_1 = require("firebase-functions");
const crypto = __importStar(require("crypto"));
const types_1 = require("./types");
// ═══════════════════════════════════════════════════════════════════════════════
// ID GENERATION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Generate unique promotion ID.
 * Format: "promo_<timestamp>_<random>"
 */
function generatePromotionId() {
    const timestamp = Date.now();
    const random = crypto.randomBytes(4).toString('hex');
    return `promo_${timestamp}_${random}`;
}
// ═══════════════════════════════════════════════════════════════════════════════
// WRITE OPERATIONS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Write promotion audit log entry.
 *
 * MANDATORY - Every promotion MUST call this.
 * Records are immutable after creation.
 */
async function writePromotionLog(promotionId, proposalId, appliedActions, promotedBy, promotionNote) {
    try {
        const db = (0, utils_1.getDb)();
        const path = `${types_1.PHASE_25_PROMOTION_LOG_PATH}/${promotionId}`;
        // Build the log entry - EXACT schema from spec
        const entry = {
            promotionId,
            proposalId,
            appliedActions,
            promotedBy: {
                uid: promotedBy.uid,
                role: promotedBy.role
            },
            appliedAt: new Date().toISOString(),
            phase: types_1.PHASE_25_VERSION
        };
        // Add optional note
        if (promotionNote) {
            entry.promotionNote = promotionNote;
        }
        // Write to database
        await db.ref(path).set(entry);
        firebase_functions_1.logger.info(`[PHASE 2.5] Promotion logged: ${promotionId}`);
        return { success: true };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[PHASE 2.5] Failed to write promotion log: ${error.message}`);
        return { success: false, error: error.message };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// READ OPERATIONS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Get a promotion log entry by ID.
 */
async function getPromotionLog(promotionId) {
    try {
        const db = (0, utils_1.getDb)();
        const path = `${types_1.PHASE_25_PROMOTION_LOG_PATH}/${promotionId}`;
        const snapshot = await db.ref(path).once('value');
        if (!snapshot.exists()) {
            return null;
        }
        return snapshot.val();
    }
    catch (error) {
        firebase_functions_1.logger.error(`[PHASE 2.5] Failed to get promotion log: ${error.message}`);
        return null;
    }
}
/**
 * Get promotion history for a proposal.
 */
async function getPromotionHistoryForProposal(proposalId) {
    try {
        const db = (0, utils_1.getDb)();
        const snapshot = await db.ref(types_1.PHASE_25_PROMOTION_LOG_PATH)
            .orderByChild('proposalId')
            .equalTo(proposalId)
            .once('value');
        if (!snapshot.exists()) {
            return [];
        }
        const entries = [];
        snapshot.forEach((child) => {
            entries.push(child.val());
        });
        return entries.sort((a, b) => new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime());
    }
    catch (error) {
        firebase_functions_1.logger.error(`[PHASE 2.5] Failed to get promotion history: ${error.message}`);
        return [];
    }
}
/**
 * List recent promotions.
 */
async function listRecentPromotions(limit = 20) {
    try {
        const db = (0, utils_1.getDb)();
        const snapshot = await db.ref(types_1.PHASE_25_PROMOTION_LOG_PATH)
            .orderByChild('appliedAt')
            .limitToLast(limit)
            .once('value');
        if (!snapshot.exists()) {
            return [];
        }
        const entries = [];
        snapshot.forEach((child) => {
            entries.push(child.val());
        });
        // Sort by appliedAt descending (most recent first)
        return entries.sort((a, b) => new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime());
    }
    catch (error) {
        firebase_functions_1.logger.error(`[PHASE 2.5] Failed to list promotions: ${error.message}`);
        return [];
    }
}
/**
 * Check if a proposal has been promoted.
 */
async function hasProposalBeenPromoted(proposalId) {
    const history = await getPromotionHistoryForProposal(proposalId);
    return history.length > 0;
}
//# sourceMappingURL=promotion-audit.js.map