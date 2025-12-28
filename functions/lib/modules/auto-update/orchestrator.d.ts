/**
 * Auto-Update World Model Orchestrator
 * Main Cloud Function that monitors world events and updates structured data
 */
/**
 * Scheduled function to check for world updates every 3 hours
 */
export declare const autoUpdateWorldModel: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * HTTP function to manually trigger update check for a region
 */
export declare const manualUpdateCheck: import("firebase-functions/v2/https").HttpsFunction;
/**
 * HTTP function to get pending patches for review
 */
export declare const getPendingPatches: import("firebase-functions/v2/https").HttpsFunction;
/**
 * HTTP function to approve or reject a patch batch
 */
export declare const reviewPatchBatch: import("firebase-functions/v2/https").HttpsFunction;
/**
 * HTTP function to get update history
 */
export declare const getUpdateHistory: import("firebase-functions/v2/https").HttpsFunction;
/**
 * HTTP function to run integrity check on structured data
 */
export declare const checkDataIntegrity: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=orchestrator.d.ts.map