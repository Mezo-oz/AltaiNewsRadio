/**
 * OPS-ONLY ASSESSMENT TRIGGER
 *
 * This endpoint is ops-only and intentionally bypasses user auth.
 * It is part of the CONTROL PLANE, not the DATA PLANE.
 *
 * Authorization: X-Ops-Key header must match OPS_SECRET
 *
 * Does NOT use:
 * - Firebase Auth
 * - API keys
 * - Subscriptions
 * - Authorization header
 */
export declare const opsRunAssessments: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=opsRunAssessments.d.ts.map