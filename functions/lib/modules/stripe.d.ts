/**
 * Stripe Module
 *
 * Handles payments, subscriptions, and customer portal.
 *
 * CRITICAL: Response field names MUST match original JS:
 * - isPremium (not subscribed)
 * - plan (not tier)
 * - status
 * - startedAt
 */
export declare const createCheckoutSession: import("firebase-functions/v2/https").HttpsFunction;
export declare const stripeWebhook: import("firebase-functions/v2/https").HttpsFunction;
export declare const checkSubscription: import("firebase-functions/v2/https").HttpsFunction;
export declare const createPortalSession: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=stripe.d.ts.map