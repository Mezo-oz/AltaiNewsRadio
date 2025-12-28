/**
 * Authentication & Authorization Guards (Hardened v3)
 *
 * Server-side enforcement - NO frontend-only gating.
 *
 * Guards:
 * - requireAuth() - Must be logged in
 * - requirePremium() - Must have active premium subscription
 * - requireAdmin() - Must have admin custom claim
 *
 * Features:
 * - Single token verification per request (cached on req)
 * - App Check with enforcement flag
 * - Consistent error handling
 * - No timing/enumeration leakage
 * - authContext always populated
 * - DoS protection (oversized header guard)
 *
 * RULE: No endpoint should manually inspect headers or Firestore auth state.
 * All endpoints must use requireAuth, requirePremium, requireAdmin, or withSecurity().
 */
import { Request, Response } from 'express';
import * as admin from 'firebase-admin';
export interface AuthContext {
    uid: string;
    isPremium: boolean;
    isAdmin: boolean;
}
declare global {
    namespace Express {
        interface Request {
            decodedToken?: admin.auth.DecodedIdToken;
            authContext?: AuthContext;
        }
    }
}
interface GuardResult {
    authorized: boolean;
    uid?: string;
    error?: string;
    statusCode?: number;
}
/**
 * Require authenticated user
 *
 * ALWAYS populates req.authContext for downstream use.
 *
 * Usage:
 * ```
 * const auth = await requireAuth(req, res);
 * if (!auth) return;
 * // auth.uid and req.authContext are now available
 * ```
 */
export declare function requireAuth(req: Request, res: Response): Promise<GuardResult & {
    uid: string;
} | null>;
/**
 * Require premium subscription
 *
 * Builds on requireAuth() - uses cached token.
 * Checks Firestore for premium status with proper expiry logic.
 * Upgrades req.authContext.isPremium to true if valid.
 */
export declare function requirePremium(req: Request, res: Response): Promise<GuardResult & {
    uid: string;
} | null>;
/**
 * Require admin custom claim
 *
 * Builds on requireAuth() - uses cached token.
 * Admin claim must be set via Admin SDK:
 * admin.auth().setCustomUserClaims(uid, { admin: true })
 */
export declare function requireAdmin(req: Request, res: Response): Promise<GuardResult & {
    uid: string;
} | null>;
/**
 * Require authentication with App Check
 *
 * For high-security endpoints.
 * App Check enforcement controlled by ENFORCE_APP_CHECK flag.
 */
export declare function requireAuthWithAppCheck(req: Request, res: Response): Promise<GuardResult & {
    uid: string;
} | null>;
/**
 * Extract UID from request without sending error response
 *
 * Useful for public endpoints that behave differently for logged-in users.
 * Returns null if not authenticated (no error sent).
 * Populates authContext if authenticated.
 */
export declare function getOptionalAuth(req: Request): Promise<string | null>;
/**
 * Check if a user has premium status
 * Does NOT send response - use for conditional logic
 */
export declare function checkPremiumStatus(uid: string): Promise<boolean>;
/**
 * Security configuration for withSecurity wrapper
 * TODO: Implement as single entry point for all security checks
 */
export interface SecurityConfig {
    auth: 'required' | 'optional' | 'admin';
    premium?: boolean;
    appCheck?: 'log' | 'enforce';
    rateLimit?: 'public' | 'auth' | 'llm';
}
export {};
/**
 * Placeholder for unified security wrapper
 * Will combine all guards into single entry point
 *
 * Usage (future):
 * ```
 * export const myEndpoint = withSecurity(
 *   { auth: 'required', premium: true, rateLimit: 'auth' },
 *   async (req, res, context) => {
 *     // context.uid, context.isPremium, context.isAdmin available
 *   }
 * );
 * ```
 */
//# sourceMappingURL=auth-guard.d.ts.map