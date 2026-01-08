"use strict";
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
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkActiveSubscription = checkActiveSubscription;
exports.requireActiveSubscription = requireActiveSubscription;
exports.withSubscriptionRequired = withSubscriptionRequired;
exports.withCallableSubscriptionRequired = withCallableSubscriptionRequired;
const database_1 = require("firebase-admin/database");
const v2_1 = require("firebase-functions/v2");
// ═══════════════════════════════════════════════════════════════════════════════
// AUTHORITATIVE SUBSCRIPTION CHECK
// ═══════════════════════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════════════════
// V1 AUTHORITATIVE RULE:
// A user is PRO if and only if subscription.status is in ALLOWED_STATUSES
// 
// Using explicit Set prevents future ambiguity if Stripe adds new states
// ═══════════════════════════════════════════════════════════════════════════════
const ALLOWED_STATUSES = new Set(['active', 'trialing']);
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
async function checkActiveSubscription(uid) {
    const db = (0, database_1.getDatabase)();
    try {
        const snapshot = await db.ref(`users/${uid}/subscription`).once('value');
        const subscription = snapshot.val();
        // ═══════════════════════════════════════════════════════════════════════════
        // GUARD: No subscription node at all
        // ═══════════════════════════════════════════════════════════════════════════
        if (!subscription) {
            return {
                authorized: false,
                status: 'none',
                reason: 'No subscription record found'
            };
        }
        // ═══════════════════════════════════════════════════════════════════════════
        // GUARD: Malformed subscription object (partial writes, legacy users)
        // ═══════════════════════════════════════════════════════════════════════════
        if (typeof subscription.status !== 'string') {
            v2_1.logger.warn('[Subscription] Malformed subscription object', { uid, subscription });
            return {
                authorized: false,
                status: 'malformed',
                reason: 'Subscription record is malformed'
            };
        }
        // ═══════════════════════════════════════════════════════════════════════════
        // CHECK: Status must be in allowed set
        // ═══════════════════════════════════════════════════════════════════════════
        if (ALLOWED_STATUSES.has(subscription.status)) {
            return {
                authorized: true,
                status: subscription.status
            };
        }
        // All other statuses are NOT authorized
        return {
            authorized: false,
            status: subscription.status,
            reason: `Subscription status is "${subscription.status}"`
        };
    }
    catch (error) {
        // Fail closed on any error
        v2_1.logger.error('[Subscription] Error checking subscription', { uid, error });
        return {
            authorized: false,
            status: 'error',
            reason: 'Failed to verify subscription status'
        };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// ENFORCEMENT FUNCTION (THROWS ON FAILURE)
// ═══════════════════════════════════════════════════════════════════════════════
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
async function requireActiveSubscription(uid, endpoint) {
    const result = await checkActiveSubscription(uid);
    if (!result.authorized) {
        // ═══════════════════════════════════════════════════════════════════════════
        // AUDIT LOG: Denied access
        // This is critical for support and debugging subscription issues
        // ═══════════════════════════════════════════════════════════════════════════
        v2_1.logger.warn('[Subscription] Pro access denied', {
            uid,
            endpoint,
            subscriptionStatus: result.status,
            reason: result.reason,
            timestamp: new Date().toISOString()
        });
        // Throw permission denied error
        // This will be caught by Cloud Functions and returned as 403
        const error = new Error('Active subscription required');
        error.code = 'permission-denied';
        error.httpErrorCode = { status: 403 };
        throw error;
    }
    // ═══════════════════════════════════════════════════════════════════════════════
    // AUDIT LOG: Granted access (debug level, not always logged)
    // ═══════════════════════════════════════════════════════════════════════════════
    v2_1.logger.debug('[Subscription] Pro access granted', {
        uid,
        endpoint,
        subscriptionStatus: result.status
    });
}
// ═══════════════════════════════════════════════════════════════════════════════
// EXPRESS/ONREQUEST MIDDLEWARE WRAPPER
// ═══════════════════════════════════════════════════════════════════════════════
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
function withSubscriptionRequired(endpointName, handler) {
    return async (req, res) => {
        // ═══════════════════════════════════════════════════════════════════════════
        // STEP 1: Verify Firebase Auth
        // ═══════════════════════════════════════════════════════════════════════════
        const authHeader = req.headers.authorization;
        if (!(authHeader === null || authHeader === void 0 ? void 0 : authHeader.startsWith('Bearer '))) {
            v2_1.logger.warn('[Subscription] Missing auth token', { endpoint: endpointName });
            res.status(401).json({
                error: 'Unauthorized',
                message: 'Missing or invalid authorization header'
            });
            return;
        }
        const token = authHeader.split('Bearer ')[1];
        let uid;
        try {
            const { getAuth } = await Promise.resolve().then(() => __importStar(require('firebase-admin/auth')));
            const decodedToken = await getAuth().verifyIdToken(token);
            uid = decodedToken.uid;
        }
        catch (error) {
            v2_1.logger.warn('[Subscription] Invalid auth token', { endpoint: endpointName, error });
            res.status(401).json({
                error: 'Unauthorized',
                message: 'Invalid or expired token'
            });
            return;
        }
        // ═══════════════════════════════════════════════════════════════════════════
        // STEP 2: Verify Active Subscription (AUTHORITATIVE)
        // ═══════════════════════════════════════════════════════════════════════════
        const subscriptionCheck = await checkActiveSubscription(uid);
        if (!subscriptionCheck.authorized) {
            v2_1.logger.warn('[Subscription] Pro access denied', {
                uid,
                endpoint: endpointName,
                subscriptionStatus: subscriptionCheck.status,
                reason: subscriptionCheck.reason
            });
            res.status(403).json({
                error: 'Forbidden',
                message: 'Active subscription required',
                subscriptionStatus: subscriptionCheck.status
            });
            return;
        }
        // ═══════════════════════════════════════════════════════════════════════════
        // STEP 3: Authorized - proceed to handler
        // ═══════════════════════════════════════════════════════════════════════════
        try {
            await handler(req, res, uid);
        }
        catch (error) {
            v2_1.logger.error('[Subscription] Handler error', { endpoint: endpointName, uid, error });
            res.status(500).json({
                error: 'Internal Server Error',
                message: 'An unexpected error occurred'
            });
        }
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// CALLABLE FUNCTION WRAPPER
// ═══════════════════════════════════════════════════════════════════════════════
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
function withCallableSubscriptionRequired(endpointName, handler) {
    return async (data, context) => {
        var _a;
        // Verify auth
        if (!((_a = context.auth) === null || _a === void 0 ? void 0 : _a.uid)) {
            v2_1.logger.warn('[Subscription] Unauthenticated callable', { endpoint: endpointName });
            throw new Error('Authentication required');
        }
        const uid = context.auth.uid;
        // Verify subscription (throws on failure)
        await requireActiveSubscription(uid, endpointName);
        // Proceed to handler
        return handler(data, context, uid);
    };
}
//# sourceMappingURL=require-subscription.js.map