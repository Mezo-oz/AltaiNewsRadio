/**
 * ADMIN API
 * 
 * Callable Cloud Functions for admin operations.
 * Promotion, config updates, manual triggers.
 * 
 * @version 1.0.0
 */

import * as functions from 'firebase-functions/v1';
import { logger } from 'firebase-functions';

import {
  promoteProposal,
  updateProposalStatus,
  getProposal,
  getPendingProposals
} from '../world-model-proposals';

import { updateConfig, getConfig } from '../core/config';
import { alertPromotionFailed, acknowledgeAlert } from '../core/alerting';
import { activatePromptVersion, listPromptVersions, createPromptVersion } from '../core/prompt-versioning';

// ═══════════════════════════════════════════════════════════════════════════════
// AUTH CHECK
// ═══════════════════════════════════════════════════════════════════════════════

function requireAdmin(context: functions.https.CallableContext): void {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
  }
  
  if (!context.auth.token.admin) {
    throw new functions.https.HttpsError('permission-denied', 'Admin role required');
  }
}

function requireOps(context: functions.https.CallableContext): void {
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
export const promoteProposalEndpoint = functions.https.onCall(async (data, context) => {
  requireAdmin(context);
  
  const { proposalPath } = data;
  
  if (!proposalPath) {
    throw new functions.https.HttpsError('invalid-argument', 'proposalPath required');
  }
  
  logger.info(`[AdminAPI] Promote request: ${proposalPath} by ${context.auth!.uid}`);
  
  try {
    const result = await promoteProposal(proposalPath, context.auth!.token.email || context.auth!.uid);
    
    if (!result.success && !result.errors.includes('Already promoted')) {
      await alertPromotionFailed(result.proposalId, result.errors.join('; '));
    }
    
    return result;
    
  } catch (error: any) {
    logger.error(`[AdminAPI] Promote failed: ${error.message}`);
    throw new functions.https.HttpsError('internal', error.message);
  }
});

/**
 * Approve a proposal (human validation).
 */
export const approveProposalEndpoint = functions.https.onCall(async (data, context) => {
  requireAdmin(context);
  
  const { proposalPath } = data;
  
  if (!proposalPath) {
    throw new functions.https.HttpsError('invalid-argument', 'proposalPath required');
  }
  
  const result = await updateProposalStatus(
    proposalPath,
    'approved',
    context.auth!.token.email || context.auth!.uid
  );
  
  return result;
});

/**
 * Reject a proposal.
 */
export const rejectProposalEndpoint = functions.https.onCall(async (data, context) => {
  requireAdmin(context);
  
  const { proposalPath, reason } = data;
  
  if (!proposalPath) {
    throw new functions.https.HttpsError('invalid-argument', 'proposalPath required');
  }
  
  const result = await updateProposalStatus(
    proposalPath,
    'rejected',
    context.auth!.token.email || context.auth!.uid
  );
  
  return result;
});

/**
 * Get pending proposals for review.
 */
export const getPendingProposalsEndpoint = functions.https.onCall(async (data, context) => {
  requireOps(context);
  
  const { country } = data;
  const proposals = await getPendingProposals(country);
  
  return { proposals, count: proposals.length };
});

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIG ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Get current config.
 */
export const getConfigEndpoint = functions.https.onCall(async (data, context) => {
  requireOps(context);
  
  const config = await getConfig();
  return config;
});

/**
 * Update config values.
 */
export const updateConfigEndpoint = functions.https.onCall(async (data, context) => {
  requireAdmin(context);
  
  const { updates } = data;
  
  if (!updates || typeof updates !== 'object') {
    throw new functions.https.HttpsError('invalid-argument', 'updates object required');
  }
  
  await updateConfig(updates);
  
  logger.info(`[AdminAPI] Config updated by ${context.auth!.uid}: ${Object.keys(updates).join(', ')}`);
  
  return { success: true };
});

// ═══════════════════════════════════════════════════════════════════════════════
// PROMPT ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Create a new prompt version.
 */
export const createPromptEndpoint = functions.https.onCall(async (data, context) => {
  requireAdmin(context);
  
  const { type, content, notes } = data;
  
  if (!type || !content) {
    throw new functions.https.HttpsError('invalid-argument', 'type and content required');
  }
  
  const version = await createPromptVersion(
    type,
    content,
    context.auth!.token.email || context.auth!.uid,
    notes
  );
  
  return version;
});

/**
 * Activate a prompt version.
 */
export const activatePromptEndpoint = functions.https.onCall(async (data, context) => {
  requireAdmin(context);
  
  const { type, versionId } = data;
  
  if (!type || !versionId) {
    throw new functions.https.HttpsError('invalid-argument', 'type and versionId required');
  }
  
  await activatePromptVersion(type, versionId);
  
  logger.info(`[AdminAPI] Prompt ${type} activated: ${versionId} by ${context.auth!.uid}`);
  
  return { success: true };
});

/**
 * List prompt versions.
 */
export const listPromptsEndpoint = functions.https.onCall(async (data, context) => {
  requireOps(context);
  
  const { type } = data;
  
  if (!type) {
    throw new functions.https.HttpsError('invalid-argument', 'type required');
  }
  
  const versions = await listPromptVersions(type);
  return { versions };
});

// ═══════════════════════════════════════════════════════════════════════════════
// ALERT ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Acknowledge an alert.
 */
export const acknowledgeAlertEndpoint = functions.https.onCall(async (data, context) => {
  requireOps(context);
  
  const { alertId } = data;
  
  if (!alertId) {
    throw new functions.https.HttpsError('invalid-argument', 'alertId required');
  }
  
  await acknowledgeAlert(alertId, context.auth!.token.email || context.auth!.uid);
  
  return { success: true };
});
