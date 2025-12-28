/**
 * World Model Patch Pipeline
 *
 * Manages changes to world model JSONs (actors, indicators, timelines, scenarios)
 * with human-in-the-loop approval and full traceability.
 *
 * Flow:
 * 1. Intel or LLM proposes a patch (e.g., "election result changed")
 * 2. Patch stored in /worldModelPatches/pending/{patchId}
 * 3. Admin reviews and approves/rejects
 * 4. On approve: patch applied, moved to /applied, old version archived
 */
export type PatchOperation = 'set' | 'increment' | 'append' | 'remove' | 'delete';
export type PatchPriority = 'low' | 'medium' | 'high' | 'critical';
export type PatchStatus = 'pending' | 'approved' | 'rejected' | 'applied' | 'rolled_back';
export type WorldModelFile = 'actors' | 'indicators' | 'timelines' | 'scenarios' | 'config';
export interface WorldModelPatch {
    id: string;
    region: string;
    file: WorldModelFile;
    path: string;
    op: PatchOperation;
    oldValue: any;
    newValue: any;
    reason: string;
    sourcePacketIds: string[];
    sourceUrls: string[];
    proposedBy: 'llm' | 'human' | 'system';
    proposedByUserId?: string;
    priority: PatchPriority;
    status: PatchStatus;
    createdAt: string;
    reviewedAt?: string;
    reviewedBy?: string;
    reviewNotes?: string;
    appliedAt?: string;
    worldModelVersion?: number;
    previousVersionId?: string;
}
export interface WorldModelVersion {
    id: string;
    region: string;
    file: WorldModelFile;
    version: number;
    data: any;
    patchId?: string;
    createdAt: string;
    createdBy: string;
}
export interface PatchProposal {
    region: string;
    file: WorldModelFile;
    path: string;
    op: PatchOperation;
    newValue: any;
    reason: string;
    priority: PatchPriority;
    sourcePacketIds?: string[];
    sourceUrls?: string[];
}
/**
 * Create a new patch proposal
 */
export declare function createPatch(proposal: PatchProposal, proposedBy: 'llm' | 'human' | 'system', userId?: string): Promise<WorldModelPatch>;
/**
 * Get all pending patches
 */
export declare function getPendingPatches(region?: string, priority?: PatchPriority): Promise<WorldModelPatch[]>;
/**
 * Approve a patch
 */
export declare function approvePatch(patchId: string, reviewerId: string, notes?: string): Promise<{
    success: boolean;
    error?: string;
}>;
/**
 * Reject a patch
 */
export declare function rejectPatch(patchId: string, reviewerId: string, reason: string): Promise<{
    success: boolean;
    error?: string;
}>;
/**
 * Rollback a patch (restore previous version)
 */
export declare function rollbackPatch(patchId: string, rollbackBy: string): Promise<{
    success: boolean;
    error?: string;
}>;
/**
 * Get patch history for a region
 */
export declare function getPatchHistory(region: string, status?: PatchStatus, limit?: number): Promise<WorldModelPatch[]>;
/**
 * Use LLM to analyze intel and propose patches
 */
export declare function proposePatches(region: string, intelSummary: string, currentWorldModel: any): Promise<PatchProposal[]>;
/**
 * Create a patch proposal
 * POST: { region, file, path, op, newValue, reason, priority, sourceUrls? }
 */
export declare const createPatchEndpoint: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get pending patches
 * GET: /getPendingPatches?region=ukraine&priority=high
 */
export declare const getPendingPatchesEndpoint: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Approve a patch
 * POST: { patchId, notes? }
 */
export declare const approvePatchEndpoint: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Reject a patch
 * POST: { patchId, reason }
 */
export declare const rejectPatchEndpoint: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Rollback a patch
 * POST: { patchId }
 */
export declare const rollbackPatchEndpoint: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get patch history
 * GET: /getPatchHistory?region=ukraine&status=applied&limit=20
 */
export declare const getPatchHistoryEndpoint: import("firebase-functions/v2/https").HttpsFunction;
/**
 * LLM proposes patches based on intel
 * POST: { region, intelSummary? }
 */
export declare const proposePatchesEndpoint: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get or set world model data directly
 * GET: /worldModel?region=ukraine&file=indicators
 * POST: { region, file, data }
 */
export declare const worldModelEndpoint: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=patch-pipeline.d.ts.map