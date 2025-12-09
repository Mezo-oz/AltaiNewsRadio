/**
 * Patch Types and Utilities for Safe JSON Updates
 * Ensures atomic, auditable, reversible changes to structured intelligence data
 */
export interface PatchOperation {
    file: string;
    operation: 'update' | 'append' | 'remove' | 'append_event' | 'update_indicator';
    path: string;
    oldValue?: any;
    newValue: any;
    reason: string;
    sources: string[];
    confidence: 'high' | 'medium' | 'low';
    eventDate?: string;
}
export interface PatchBatch {
    region: string;
    timestamp: string;
    patches: PatchOperation[];
    overallConfidence: 'high' | 'medium' | 'low';
}
export interface PatchResult {
    success: boolean;
    patchId: string;
    appliedAt: string;
    errors?: string[];
    archivedVersion?: string;
}
export interface UpdateLog {
    id: string;
    timestamp: string;
    region: string;
    file: string;
    operation: string;
    path: string;
    oldValue: any;
    newValue: any;
    reason: string;
    sources: string[];
    confidence: string;
    status: 'applied' | 'rejected' | 'pending_review';
    reviewedBy?: string;
    reviewedAt?: string;
}
/**
 * Safely get a nested value from an object using a path string
 * e.g., "leaders[0].name" or "political.regimeStability.score"
 */
export declare function getValueAtPath(obj: any, pathStr: string): any;
/**
 * Safely set a nested value in an object using a path string
 */
export declare function setValueAtPath(obj: any, pathStr: string, value: any): void;
/**
 * Deep clone an object
 */
export declare function deepClone<T>(obj: T): T;
/**
 * Apply a single patch operation to a JSON object
 */
export declare function applyPatch(data: any, patch: PatchOperation): {
    success: boolean;
    error?: string;
};
/**
 * Archive the current version of a file before applying updates
 */
export declare function archiveVersion(region: string, fileType: string, currentData: any): Promise<string>;
/**
 * Get the previous version of a file
 */
export declare function getPreviousVersion(region: string, fileType: string): Promise<any | null>;
/**
 * Rollback to a previous version
 */
export declare function rollbackToVersion(archiveId: string): Promise<any | null>;
/**
 * Log an update for audit trail
 */
export declare function logUpdate(patch: PatchOperation, region: string, status: 'applied' | 'rejected' | 'pending_review', error?: string): Promise<string>;
/**
 * Get recent update logs for a region
 */
export declare function getUpdateLogs(region: string, limit?: number): Promise<UpdateLog[]>;
/**
 * Mark an update as reviewed
 */
export declare function reviewUpdate(logId: string, reviewedBy: string, approved: boolean): Promise<void>;
/**
 * Generate a unique patch batch ID
 */
export declare function generatePatchBatchId(): string;
/**
 * Save a pending patch batch for review
 */
export declare function savePendingPatchBatch(batch: PatchBatch): Promise<string>;
/**
 * Get all pending patch batches
 */
export declare function getPendingPatches(): Promise<(PatchBatch & {
    batchId: string;
})[]>;
/**
 * Approve or reject a pending patch batch
 */
export declare function resolvePatchBatch(batchId: string, approved: boolean, reviewedBy: string): Promise<void>;
//# sourceMappingURL=patch-utils.d.ts.map