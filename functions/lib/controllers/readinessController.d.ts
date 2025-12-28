/**
 * System Readiness Controller (V1.1)
 *
 * Read-only controller that evaluates whether the system has
 * sufficient data and integrity to safely enable future capabilities
 * (learning, promotion, backtesting).
 *
 * IMPORTANT:
 * - This controller NEVER mutates state
 * - This controller NEVER enables features
 * - This controller is SAFE to expose to paid users
 */
export declare const getSystemReadiness: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=readinessController.d.ts.map