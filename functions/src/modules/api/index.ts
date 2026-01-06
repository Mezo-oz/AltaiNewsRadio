/**
 * ADMIN API
 * 
 * Callable Cloud Functions for admin/ops operations.
 * 
 * @version 1.0.0
 */

export {
  // Proposals
  promoteProposalEndpoint,
  approveProposalEndpoint,
  rejectProposalEndpoint,
  getPendingProposalsEndpoint,
  
  // Config
  getConfigEndpoint,
  updateConfigEndpoint,
  
  // Prompts
  createPromptEndpoint,
  activatePromptEndpoint,
  listPromptsEndpoint,
  
  // Alerts
  acknowledgeAlertEndpoint
} from './admin-api';
