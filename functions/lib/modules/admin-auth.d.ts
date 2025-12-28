/**
 * Admin Auth Module
 *
 * Handles admin bootstrapping, management, and authentication.
 */
/**
 * Auth Gate - Protect static files requiring authentication
 */
export declare const authGate: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Set Admin - Add or remove admin privileges
 */
export declare const setAdmin: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Bootstrap Admin - First-time admin setup
 */
export declare const bootstrapAdmin: import("firebase-functions/v2/https").HttpsFunction;
/**
 * List Admins - View all admin users
 */
export declare const listAdmins: import("firebase-functions/v2/https").HttpsFunction;
//# sourceMappingURL=admin-auth.d.ts.map