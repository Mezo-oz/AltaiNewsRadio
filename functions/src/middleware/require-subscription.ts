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

import { getDatabase } from 'firebase-admin/database';
import { logger } from 'firebase-functions/v2';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

interface SubscriptionData {
  status: 'active' | 'inactive' | 'canceled' | 'past_due' | 'trialing' | 'free';
  plan?: 'monthly' | 'annual' | 'manual' | 'free';
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  currentPeriodEnd?: number;
  cancelAtPeriodEnd?: boolean;
}

interface SubscriptionCheckResult {
  authorized: boolean;
  status: string;
  reason?: string;
}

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
export async function checkActiveSubscription(uid: string): Promise<SubscriptionCheckResult> {
  const db = getDatabase();
  
  try {
    const snapshot = await db.ref(`users/${uid}/subscription`).once('value');
    const subscription = snapshot.val() as SubscriptionData | null;
    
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
      logger.warn('[Subscription] Malformed subscription object', { uid, subscription });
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
    
  } catch (error) {
    // Fail closed on any error
    logger.error('[Subscription] Error checking subscription', { uid, error });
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
export async function requireActiveSubscription(
  uid: string, 
  endpoint: string
): Promise<void> {
  const result = await checkActiveSubscription(uid);
  
  if (!result.authorized) {
    // ═══════════════════════════════════════════════════════════════════════════
    // AUDIT LOG: Denied access
    // This is critical for support and debugging subscription issues
    // ═══════════════════════════════════════════════════════════════════════════
    logger.warn('[Subscription] Pro access denied', {
      uid,
      endpoint,
      subscriptionStatus: result.status,
      reason: result.reason,
      timestamp: new Date().toISOString()
    });
    
    // Throw permission denied error
    // This will be caught by Cloud Functions and returned as 403
    const error = new Error('Active subscription required') as any;
    error.code = 'permission-denied';
    error.httpErrorCode = { status: 403 };
    throw error;
  }
  
  // ═══════════════════════════════════════════════════════════════════════════════
  // AUDIT LOG: Granted access (debug level, not always logged)
  // ═══════════════════════════════════════════════════════════════════════════════
  logger.debug('[Subscription] Pro access granted', {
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
export function withSubscriptionRequired(
  endpointName: string,
  handler: (req: any, res: any, uid: string) => Promise<void>
) {
  return async (req: any, res: any) => {
    // ═══════════════════════════════════════════════════════════════════════════
    // STEP 1: Verify Firebase Auth
    // ═══════════════════════════════════════════════════════════════════════════
    const authHeader = req.headers.authorization;
    
    if (!authHeader?.startsWith('Bearer ')) {
      logger.warn('[Subscription] Missing auth token', { endpoint: endpointName });
      res.status(401).json({ 
        error: 'Unauthorized',
        message: 'Missing or invalid authorization header'
      });
      return;
    }
    
    const token = authHeader.split('Bearer ')[1];
    
    let uid: string;
    try {
      const { getAuth } = await import('firebase-admin/auth');
      const decodedToken = await getAuth().verifyIdToken(token);
      uid = decodedToken.uid;
    } catch (error) {
      logger.warn('[Subscription] Invalid auth token', { endpoint: endpointName, error });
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
      logger.warn('[Subscription] Pro access denied', {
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
    } catch (error) {
      logger.error('[Subscription] Handler error', { endpoint: endpointName, uid, error });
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
export function withCallableSubscriptionRequired<T, R>(
  endpointName: string,
  handler: (data: T, context: any, uid: string) => Promise<R>
) {
  return async (data: T, context: any): Promise<R> => {
    // Verify auth
    if (!context.auth?.uid) {
      logger.warn('[Subscription] Unauthenticated callable', { endpoint: endpointName });
      throw new Error('Authentication required');
    }
    
    const uid = context.auth.uid;
    
    // Verify subscription (throws on failure)
    await requireActiveSubscription(uid, endpointName);
    
    // Proceed to handler
    return handler(data, context, uid);
  };
}