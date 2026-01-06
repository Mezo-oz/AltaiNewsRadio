"use strict";
/**
 * ADMIN API
 *
 * Callable Cloud Functions for admin operations.
 * Promotion, config updates, manual triggers.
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
exports.acknowledgeAlertEndpoint = exports.listPromptsEndpoint = exports.activatePromptEndpoint = exports.createPromptEndpoint = exports.updateConfigEndpoint = exports.getConfigEndpoint = exports.getPendingProposalsEndpoint = exports.rejectProposalEndpoint = exports.approveProposalEndpoint = exports.promoteProposalEndpoint = void 0;
const functions = __importStar(require("firebase-functions/v1"));
const firebase_functions_1 = require("firebase-functions");
const world_model_proposals_1 = require("../world-model-proposals");
const config_1 = require("../core/config");
const alerting_1 = require("../core/alerting");
const prompt_versioning_1 = require("../core/prompt-versioning");
// ═══════════════════════════════════════════════════════════════════════════════
// AUTH CHECK
// ═══════════════════════════════════════════════════════════════════════════════
function requireAdmin(context) {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
    }
    if (!context.auth.token.admin) {
        throw new functions.https.HttpsError('permission-denied', 'Admin role required');
    }
}
function requireOps(context) {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
    }
    if (!context.auth.token.admin && !context.auth.token.ops) {
        throw new functions.https.HttpsError('permission-denied', 'Ops or Admin role required');
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// PROPOSAL ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Promote a proposal to canonical world model.
 */
exports.promoteProposalEndpoint = functions.https.onCall(async (data, context) => {
    requireAdmin(context);
    const { proposalPath } = data;
    if (!proposalPath) {
        throw new functions.https.HttpsError('invalid-argument', 'proposalPath required');
    }
    firebase_functions_1.logger.info(`[AdminAPI] Promote request: ${proposalPath} by ${context.auth.uid}`);
    try {
        const result = await (0, world_model_proposals_1.promoteProposal)(proposalPath, context.auth.token.email || context.auth.uid);
        if (!result.success && !result.errors.includes('Already promoted')) {
            await (0, alerting_1.alertPromotionFailed)(result.proposalId, result.errors.join('; '));
        }
        return result;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[AdminAPI] Promote failed: ${error.message}`);
        throw new functions.https.HttpsError('internal', error.message);
    }
});
/**
 * Approve a proposal (human validation).
 */
exports.approveProposalEndpoint = functions.https.onCall(async (data, context) => {
    requireAdmin(context);
    const { proposalPath } = data;
    if (!proposalPath) {
        throw new functions.https.HttpsError('invalid-argument', 'proposalPath required');
    }
    const result = await (0, world_model_proposals_1.updateProposalStatus)(proposalPath, 'approved', context.auth.token.email || context.auth.uid);
    return result;
});
/**
 * Reject a proposal.
 */
exports.rejectProposalEndpoint = functions.https.onCall(async (data, context) => {
    requireAdmin(context);
    const { proposalPath, reason } = data;
    if (!proposalPath) {
        throw new functions.https.HttpsError('invalid-argument', 'proposalPath required');
    }
    const result = await (0, world_model_proposals_1.updateProposalStatus)(proposalPath, 'rejected', context.auth.token.email || context.auth.uid);
    return result;
});
/**
 * Get pending proposals for review.
 */
exports.getPendingProposalsEndpoint = functions.https.onCall(async (data, context) => {
    requireOps(context);
    const { country } = data;
    const proposals = await (0, world_model_proposals_1.getPendingProposals)(country);
    return { proposals, count: proposals.length };
});
// ═══════════════════════════════════════════════════════════════════════════════
// CONFIG ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Get current config.
 */
exports.getConfigEndpoint = functions.https.onCall(async (data, context) => {
    requireOps(context);
    const config = await (0, config_1.getConfig)();
    return config;
});
/**
 * Update config values.
 */
exports.updateConfigEndpoint = functions.https.onCall(async (data, context) => {
    requireAdmin(context);
    const { updates } = data;
    if (!updates || typeof updates !== 'object') {
        throw new functions.https.HttpsError('invalid-argument', 'updates object required');
    }
    await (0, config_1.updateConfig)(updates);
    firebase_functions_1.logger.info(`[AdminAPI] Config updated by ${context.auth.uid}: ${Object.keys(updates).join(', ')}`);
    return { success: true };
});
// ═══════════════════════════════════════════════════════════════════════════════
// PROMPT ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Create a new prompt version.
 */
exports.createPromptEndpoint = functions.https.onCall(async (data, context) => {
    requireAdmin(context);
    const { type, content, notes } = data;
    if (!type || !content) {
        throw new functions.https.HttpsError('invalid-argument', 'type and content required');
    }
    const version = await (0, prompt_versioning_1.createPromptVersion)(type, content, context.auth.token.email || context.auth.uid, notes);
    return version;
});
/**
 * Activate a prompt version.
 */
exports.activatePromptEndpoint = functions.https.onCall(async (data, context) => {
    requireAdmin(context);
    const { type, versionId } = data;
    if (!type || !versionId) {
        throw new functions.https.HttpsError('invalid-argument', 'type and versionId required');
    }
    await (0, prompt_versioning_1.activatePromptVersion)(type, versionId);
    firebase_functions_1.logger.info(`[AdminAPI] Prompt ${type} activated: ${versionId} by ${context.auth.uid}`);
    return { success: true };
});
/**
 * List prompt versions.
 */
exports.listPromptsEndpoint = functions.https.onCall(async (data, context) => {
    requireOps(context);
    const { type } = data;
    if (!type) {
        throw new functions.https.HttpsError('invalid-argument', 'type required');
    }
    const versions = await (0, prompt_versioning_1.listPromptVersions)(type);
    return { versions };
});
// ═══════════════════════════════════════════════════════════════════════════════
// ALERT ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Acknowledge an alert.
 */
exports.acknowledgeAlertEndpoint = functions.https.onCall(async (data, context) => {
    requireOps(context);
    const { alertId } = data;
    if (!alertId) {
        throw new functions.https.HttpsError('invalid-argument', 'alertId required');
    }
    await (0, alerting_1.acknowledgeAlert)(alertId, context.auth.token.email || context.auth.uid);
    return { success: true };
});
//# sourceMappingURL=admin-api.js.map