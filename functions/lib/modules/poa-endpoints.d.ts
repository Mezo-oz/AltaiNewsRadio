/**
 * PoA Chain Endpoints
 *
 * HTTP endpoints for interacting with the PoA chain.
 * These provide a public "System Health Ledger" for transparency.
 *
 * Add to: functions/src/modules/poa-endpoints.ts
 */
/**
 * Public system health ledger
 * Shows receipt statistics, chain status, and any violations
 */
export declare const getSystemLedger: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Verify receipt chain integrity for a component
 */
export declare const verifyReceiptChainEndpoint: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Look up a specific receipt by hash
 */
export declare const getReceiptByHash: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get recent receipts for a component
 */
export declare const getRecentReceipts: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Emit system heartbeat every 15 minutes
 */
export declare const systemHeartbeat: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Manual heartbeat trigger for testing
 */
export declare const triggerHeartbeat: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Check for cadence violations and alert
 * Run every 30 minutes
 */
export declare const checkCadenceAlerts: import("firebase-functions/v2/scheduler").ScheduleFunction;
//# sourceMappingURL=poa-endpoints.d.ts.map