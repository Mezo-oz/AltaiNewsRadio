/**
 * ADMIN API
 *
 * Callable Cloud Functions for admin operations.
 * Promotion, config updates, manual triggers.
 *
 * @version 1.0.0
 */
import * as functions from 'firebase-functions/v1';
/**
 * Promote a proposal to canonical world model.
 */
export declare const promoteProposalEndpoint: functions.HttpsFunction & functions.Runnable<any>;
/**
 * Approve a proposal (human validation).
 */
export declare const approveProposalEndpoint: functions.HttpsFunction & functions.Runnable<any>;
/**
 * Reject a proposal.
 */
export declare const rejectProposalEndpoint: functions.HttpsFunction & functions.Runnable<any>;
/**
 * Get pending proposals for review.
 */
export declare const getPendingProposalsEndpoint: functions.HttpsFunction & functions.Runnable<any>;
/**
 * Get current config.
 */
export declare const getConfigEndpoint: functions.HttpsFunction & functions.Runnable<any>;
/**
 * Update config values.
 */
export declare const updateConfigEndpoint: functions.HttpsFunction & functions.Runnable<any>;
/**
 * Create a new prompt version.
 */
export declare const createPromptEndpoint: functions.HttpsFunction & functions.Runnable<any>;
/**
 * Activate a prompt version.
 */
export declare const activatePromptEndpoint: functions.HttpsFunction & functions.Runnable<any>;
/**
 * List prompt versions.
 */
export declare const listPromptsEndpoint: functions.HttpsFunction & functions.Runnable<any>;
/**
 * Acknowledge an alert.
 */
export declare const acknowledgeAlertEndpoint: functions.HttpsFunction & functions.Runnable<any>;
//# sourceMappingURL=admin-api.d.ts.map