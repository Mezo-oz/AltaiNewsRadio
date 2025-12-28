/**
 * Newsletter Unsubscribe Endpoint
 *
 * One-click unsubscribe via token in email footer.
 *
 * Security:
 * - No auth required (must work from email)
 * - Token-based (unguessable)
 * - Idempotent (same result on re-click)
 * - No user enumeration (same response for invalid tokens)
 */
export declare const unsubscribe: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=unsubscribe.d.ts.map