/**
 * PHASE 2.4 - OSINT PROPOSAL WRITER
 *
 * Writes generated proposals to Firebase RTDB.
 *
 * ⚠️ HARD BOUNDARY - STORAGE PATH:
 * Proposals are ONLY written to: /world_model_proposals_generated/{proposalId}
 *
 * NO OTHER DATABASE WRITES ARE ALLOWED.
 *
 * @version 2.4.0
 * @phase 2.4
 */
import { Phase24Proposal, Phase24WriteResult } from './types';
/**
 * Write Phase 2.4 proposal to Firebase RTDB.
 *
 * HARD CONSTRAINTS:
 * - Only writes to world_model_proposals_generated/{proposalId}
 * - Never overwrites existing proposals
 * - Never writes to world_model (no mutation)
 * - Never writes to assessments
 * - Never writes to markets
 *
 * @param proposal - Validated Phase 2.4 proposal
 * @returns Write result
 */
export declare function writePhase24Proposal(proposal: Phase24Proposal): Promise<Phase24WriteResult>;
/**
 * Get a Phase 2.4 proposal by ID.
 * For testing/verification only.
 *
 * @param proposalId - Proposal identifier
 * @returns Proposal or null
 */
export declare function getPhase24Proposal(proposalId: string): Promise<Phase24Proposal | null>;
/**
 * List all Phase 2.4 proposals.
 * For testing/verification only.
 *
 * @param limit - Maximum number to return
 * @returns Array of proposals
 */
export declare function listPhase24Proposals(limit?: number): Promise<Phase24Proposal[]>;
//# sourceMappingURL=osint-proposal-writer.d.ts.map