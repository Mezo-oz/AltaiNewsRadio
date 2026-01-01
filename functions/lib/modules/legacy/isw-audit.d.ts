/**
 * ISW Audit & Verification System
 *
 * Ensures:
 * 1. No ISW reports are missed
 * 2. Full text is actually captured (not just snippets)
 * 3. All regions are covered
 *
 * Add to: functions/src/modules/isw-audit.ts
 */
export declare const auditISW: import("firebase-functions/v2/https").HttpsFunction;
export declare const backfillMissingISW: import("firebase-functions/v2/https").HttpsFunction;
export declare const verifyISWQuality: import("firebase-functions/v2/https").HttpsFunction;
export declare const cleanupBadISW: import("firebase-functions/v2/https").HttpsFunction;
export declare const fullBackfillISW: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=isw-audit.d.ts.map