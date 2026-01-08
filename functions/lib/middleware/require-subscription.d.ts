/**
 * SUBSCRIPTION ENFORCEMENT MIDDLEWARE
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 BACKEND-AUTHORITATIVE PRO ENFORCEMENT
 *
 * Stripe is the source of truth. A user is PRO if and only if:
 *   users/{uid}/subscription.status === "active"
 *
 * DO NOT rely on:
 *   - role === "pro" (informational only)
 *   - Frontend checks (can be bypassed)
 *   - Client-provided flags
 *
 * This middleware MUST be used by all Pro-only backend paths.
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * @module middleware/require-subscription
 */
interface SubscriptionCheckResult {
    authorized: boolean;
    status: string;
    reason?: string;
}
/**
 * Check if a user has an active subscription.
 *
 * Allowed statuses:
 *   - "active"   = paid and current
 *   - "trialing" = in trial period (still has access)
 *
 * Denied statuses:
 *   - "inactive", "canceled", "past_due", "free", missing, malformed
 */
export declare function checkActiveSubscription(uid: string): Promise<SubscriptionCheckResult>;
/**
 * Require an active subscription or throw.
 *
 * Use this in Pro-only endpoints:
 *
 *   await requireActiveSubscription(uid, 'deep-assessment');
 *   // ... proceed with Pro-only logic
 *
 * Throws HttpsError with code 'permission-denied' if not authorized.
 */
export declare function requireActiveSubscription(uid: string, endpoint: string): Promise<void>;
/**
 * Express-style middleware for onRequest handlers.
 *
 * Usage in Cloud Functions v2:
 *
 *   export const proOnlyEndpoint = onRequest({
 *     cors: true
 *   }, withSubscriptionRequired('pro-endpoint', async (req, res, uid) => {
 *     // uid is guaranteed to have active subscription
 *     res.json({ data: 'premium content' });
 *   }));
 */
export declare function withSubscriptionRequired(endpointName: string, handler: (req: any, res: any, uid: string) => Promise<void>): (req: any, res: any) => Promise<void>;
/**
 * Wrapper for Firebase Callable Functions (onCall).
 *
 * Usage:
 *
 *   export const premiumFeature = onCall(
 *     withCallableSubscriptionRequired('premium-feature', async (data, context, uid) => {
 *       // uid is guaranteed to have active subscription
 *       return { result: 'premium data' };
 *     })
 *   );
 */
export declare function withCallableSubscriptionRequired<T, R>(endpointName: string, handler: (data: T, context: any, uid: string) => Promise<R>): (data: T, context: any) => Promise<R>;
export {};
//# sourceMappingURL=require-subscription.d.ts.map