"use strict";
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
exports.requireAuth = requireAuth;
exports.requirePremium = requirePremium;
exports.requireAdmin = requireAdmin;
exports.requireAuthWithAppCheck = requireAuthWithAppCheck;
exports.getOptionalAuth = getOptionalAuth;
exports.checkPremiumStatus = checkPremiumStatus;
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const firestore_1 = require("firebase-admin/firestore");
const firestore = (0, firestore_1.getFirestore)();
// ============================================================
// CONFIGURATION FLAGS
// ============================================================
// Set to 'true' in production when ready to enforce App Check
const ENFORCE_APP_CHECK = process.env.ENFORCE_APP_CHECK === 'true';
// Policy: Admins automatically have premium access
// Set to false if you want to track admin/premium separately for auditing
const ADMINS_ARE_PREMIUM = true;
// Maximum token length to prevent header-bomb DoS attacks
const MAX_TOKEN_LENGTH = 5000;
// ============================================================
// CORE TOKEN VERIFICATION (cached)
// ============================================================
/**
 * Verify Firebase ID token from Authorization header
 * Caches decoded token on request to avoid multiple verifications
 */
async function verifyToken(req) {
    // Return cached result if already verified
    if (req.decodedToken) {
        return {
            authorized: true,
            uid: req.decodedToken.uid
        };
    }
    const authHeader = req.headers.authorization;
    if (!(authHeader === null || authHeader === void 0 ? void 0 : authHeader.startsWith('Bearer '))) {
        return {
            authorized: false,
            error: 'Authentication required',
            statusCode: 401
        };
    }
    const token = authHeader.split('Bearer ')[1];
    // Guard against oversized tokens (DoS protection)
    if (token.length > MAX_TOKEN_LENGTH) {
        firebase_functions_1.logger.warn('[Auth] Oversized token rejected');
        return {
            authorized: false,
            error: 'Authentication required',
            statusCode: 401
        };
    }
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        // Cache on request object - single verification per request
        req.decodedToken = decoded;
        return {
            authorized: true,
            uid: decoded.uid
        };
    }
    catch (error) {
        // Generic error message to prevent enumeration
        firebase_functions_1.logger.warn('[Auth] Token verification failed:', error.code || error.message);
        return {
            authorized: false,
            error: 'Authentication required',
            statusCode: 401
        };
    }
}
// ============================================================
// APP CHECK VERIFICATION
// ============================================================
/**
 * Verify App Check token
 * Returns { valid, reason } for composability
 * Logging done at guard level, not here
 */
async function verifyAppCheck(req) {
    const appCheckToken = req.headers['x-firebase-appcheck'];
    if (!appCheckToken) {
        return { valid: false, reason: 'no_token' };
    }
    try {
        await admin.appCheck().verifyToken(appCheckToken);
        return { valid: true };
    }
    catch (error) {
        return { valid: false, reason: error.message };
    }
}
// ============================================================
// PUBLIC GUARDS
// ============================================================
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
async function requireAuth(req, res) {
    var _a;
    const result = await verifyToken(req);
    if (!result.authorized) {
        res.status(result.statusCode || 401).json({
            error: result.error,
            code: 'UNAUTHORIZED'
        });
        return null;
    }
    // ALWAYS populate authContext with base values
    // Premium/Admin guards will upgrade these as needed
    req.authContext = {
        uid: result.uid,
        isPremium: false,
        isAdmin: ((_a = req.decodedToken) === null || _a === void 0 ? void 0 : _a.admin) === true
    };
    return result;
}
/**
 * Require premium subscription
 *
 * Builds on requireAuth() - uses cached token.
 * Checks Firestore for premium status with proper expiry logic.
 * Upgrades req.authContext.isPremium to true if valid.
 */
async function requirePremium(req, res) {
    var _a;
    // First, require auth (uses cached token if available, populates authContext)
    const auth = await requireAuth(req, res);
    if (!auth)
        return null;
    try {
        const userDoc = await firestore.doc(`users/${auth.uid}`).get();
        if (!userDoc.exists) {
            // Generic message - don't reveal user doesn't exist
            firebase_functions_1.logger.info(`[Auth] Premium check: user profile not found for ${auth.uid}`);
            res.status(403).json({
                error: 'Premium subscription required',
                code: 'PREMIUM_REQUIRED',
                upgradeUrl: '/pricing'
            });
            return null;
        }
        const userData = userDoc.data();
        const now = Date.now();
        // Hardened premium check:
        // - premiumActive must be explicitly true
        // - If premiumExpiresAt exists, it must be in the future
        // - plan field is informational only, not authoritative
        const isPremium = (userData === null || userData === void 0 ? void 0 : userData.premiumActive) === true &&
            (!(userData === null || userData === void 0 ? void 0 : userData.premiumExpiresAt) ||
                userData.premiumExpiresAt.toMillis() > now);
        if (!isPremium) {
            // Generic message - same for "not premium" and "expired"
            firebase_functions_1.logger.info(`[Auth] Premium required for ${auth.uid}, access denied`);
            res.status(403).json({
                error: 'Premium subscription required',
                code: 'PREMIUM_REQUIRED',
                upgradeUrl: '/pricing'
            });
            return null;
        }
        // Upgrade authContext with premium status
        req.authContext = {
            uid: auth.uid,
            isPremium: true,
            isAdmin: ((_a = req.decodedToken) === null || _a === void 0 ? void 0 : _a.admin) === true
        };
        return auth;
    }
    catch (error) {
        firebase_functions_1.logger.error('[Auth] Premium check failed:', error.message);
        // Generic error - don't leak internal details
        res.status(500).json({
            error: 'Authorization check failed',
            code: 'AUTH_ERROR'
        });
        return null;
    }
}
/**
 * Require admin custom claim
 *
 * Builds on requireAuth() - uses cached token.
 * Admin claim must be set via Admin SDK:
 * admin.auth().setCustomUserClaims(uid, { admin: true })
 */
async function requireAdmin(req, res) {
    var _a;
    // First, require auth (uses cached token, populates authContext)
    const auth = await requireAuth(req, res);
    if (!auth)
        return null;
    // Check admin claim from cached token
    if (!((_a = req.decodedToken) === null || _a === void 0 ? void 0 : _a.admin)) {
        firebase_functions_1.logger.warn(`[Auth] Admin required for ${auth.uid}, no admin claim`);
        res.status(403).json({
            error: 'Admin access required',
            code: 'ADMIN_REQUIRED'
        });
        return null;
    }
    // Upgrade authContext with admin status
    // ADMINS_ARE_PREMIUM controls whether admins get premium access
    req.authContext = {
        uid: auth.uid,
        isPremium: ADMINS_ARE_PREMIUM,
        isAdmin: true
    };
    return auth;
}
/**
 * Require authentication with App Check
 *
 * For high-security endpoints.
 * App Check enforcement controlled by ENFORCE_APP_CHECK flag.
 */
async function requireAuthWithAppCheck(req, res) {
    // Verify App Check first
    const appCheck = await verifyAppCheck(req);
    // Log at guard level (verifyAppCheck is side-effect free)
    if (!appCheck.valid) {
        if (ENFORCE_APP_CHECK) {
            firebase_functions_1.logger.warn(`[Auth] Request rejected - App Check failed: ${appCheck.reason}`);
            res.status(403).json({
                error: 'Invalid application',
                code: 'APP_CHECK_FAILED'
            });
            return null;
        }
        else {
            firebase_functions_1.logger.debug(`[Auth] App Check failed (${appCheck.reason}) - allowing (enforcement disabled)`);
        }
    }
    // Then verify auth (will use cached token if available)
    return requireAuth(req, res);
}
// ============================================================
// OPTIONAL AUTH (for public endpoints with user context)
// ============================================================
/**
 * Extract UID from request without sending error response
 *
 * Useful for public endpoints that behave differently for logged-in users.
 * Returns null if not authenticated (no error sent).
 * Populates authContext if authenticated.
 */
async function getOptionalAuth(req) {
    // Use cached token if available
    if (req.decodedToken) {
        // Ensure authContext is populated
        if (!req.authContext) {
            req.authContext = {
                uid: req.decodedToken.uid,
                isPremium: false,
                isAdmin: req.decodedToken.admin === true
            };
        }
        return req.decodedToken.uid;
    }
    const authHeader = req.headers.authorization;
    if (!(authHeader === null || authHeader === void 0 ? void 0 : authHeader.startsWith('Bearer '))) {
        return null;
    }
    const token = authHeader.split('Bearer ')[1];
    // DoS protection
    if (token.length > MAX_TOKEN_LENGTH) {
        return null;
    }
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        req.decodedToken = decoded; // Cache for potential later use
        // Populate authContext
        req.authContext = {
            uid: decoded.uid,
            isPremium: false,
            isAdmin: decoded.admin === true
        };
        return decoded.uid;
    }
    catch (_a) {
        return null;
    }
}
// ============================================================
// UTILITY: Check if user is premium (no response sent)
// ============================================================
/**
 * Check if a user has premium status
 * Does NOT send response - use for conditional logic
 */
async function checkPremiumStatus(uid) {
    try {
        const userDoc = await firestore.doc(`users/${uid}`).get();
        if (!userDoc.exists)
            return false;
        const userData = userDoc.data();
        const now = Date.now();
        return ((userData === null || userData === void 0 ? void 0 : userData.premiumActive) === true &&
            (!(userData === null || userData === void 0 ? void 0 : userData.premiumExpiresAt) ||
                userData.premiumExpiresAt.toMillis() > now));
    }
    catch (_a) {
        return false;
    }
}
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
// export function withSecurity(config: SecurityConfig, handler: Function) {
//   return async (req: Request, res: Response) => {
//     // Implementation coming in next iteration
//   };
// }
//# sourceMappingURL=auth-guard.js.map