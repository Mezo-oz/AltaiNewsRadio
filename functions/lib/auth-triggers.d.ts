/**
 * Auth Triggers - User Mirroring
 *
 * Mirrors user data from RTDB (canonical) to Firestore (derived)
 * for use by newsletter scheduler and other backend workflows.
 *
 * Uses v1 auth triggers (v2 doesn't support auth triggers yet)
 *
 * RTDB remains the source of truth for:
 * - User accounts
 * - Subscriptions
 * - Stripe data
 *
 * Firestore (anrai) is used for:
 * - Newsletter preferences
 * - Audit logs
 * - Scheduled job queries
 */
import * as functionsV1 from 'firebase-functions/v1';
/**
 * On user creation - create Firestore mirror doc
 */
export declare const onUserCreated: functionsV1.CloudFunction<import("firebase-admin/auth").UserRecord>;
/**
 * On user deletion - clean up Firestore mirror
 */
export declare const onUserDeleted: functionsV1.CloudFunction<import("firebase-admin/auth").UserRecord>;
/**
 * Sync premium status from RTDB to Firestore
 * Call this from stripeWebhook after subscription updates
 */
export declare function syncPremiumStatus(uid: string): Promise<void>;
//# sourceMappingURL=auth-triggers.d.ts.map