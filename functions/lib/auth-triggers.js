"use strict";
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
exports.onUserDeleted = exports.onUserCreated = void 0;
exports.syncPremiumStatus = syncPremiumStatus;
const functionsV1 = __importStar(require("firebase-functions/v1"));
const admin = __importStar(require("firebase-admin"));
const firestore_1 = require("firebase-admin/firestore");
const crypto = __importStar(require("crypto"));
// Use the anrai Firestore database (not default)
function getFirestoreDb() {
    return (0, firestore_1.getFirestore)(admin.app(), 'anrai');
}
function getRtdb() {
    return admin.database();
}
/**
 * On user creation - create Firestore mirror doc
 */
exports.onUserCreated = functionsV1.auth.user().onCreate(async (user) => {
    const uid = user.uid;
    const db = getFirestoreDb();
    console.log('[Auth] New user created:', uid);
    // Generate unsubscribe token
    const unsubscribeToken = crypto.randomUUID();
    // Create Firestore user doc with minimal fields
    await db.doc(`users/${uid}`).set({
        email: user.email || null,
        emailVerified: user.emailVerified || false,
        displayName: user.displayName || null,
        // Newsletter defaults to disabled
        newsletter: {
            enabled: false,
            frequency: 'weekly',
            regions: [],
            includeMapEvents: true,
            includeAssessments: false
        },
        // Premium status - synced from RTDB via webhook
        premiumActive: false,
        // Unsubscribe token for one-click unsubscribe
        unsubscribeToken,
        // Timestamps
        createdAt: firestore_1.Timestamp.now(),
        lastSeen: firestore_1.Timestamp.now()
    }, { merge: true });
    console.log('[Auth] Created Firestore mirror for:', uid);
});
/**
 * On user deletion - clean up Firestore mirror
 */
exports.onUserDeleted = functionsV1.auth.user().onDelete(async (user) => {
    const uid = user.uid;
    const db = getFirestoreDb();
    console.log('[Auth] User deleted:', uid);
    // Delete Firestore mirror
    await db.doc(`users/${uid}`).delete();
    console.log('[Auth] Deleted Firestore mirror for:', uid);
});
/**
 * Sync premium status from RTDB to Firestore
 * Call this from stripeWebhook after subscription updates
 */
async function syncPremiumStatus(uid) {
    const db = getFirestoreDb();
    const rtdb = getRtdb();
    try {
        // Read from RTDB (canonical source)
        const snapshot = await rtdb.ref(`users/${uid}/subscription`).once('value');
        const subscription = snapshot.val();
        const premiumActive = (subscription === null || subscription === void 0 ? void 0 : subscription.status) === 'active';
        // Update Firestore mirror with merge to preserve other fields
        await db.doc(`users/${uid}`).set({
            premiumActive,
            subscription: {
                status: (subscription === null || subscription === void 0 ? void 0 : subscription.status) || 'inactive',
                plan: (subscription === null || subscription === void 0 ? void 0 : subscription.plan) || null,
                currentPeriodEnd: (subscription === null || subscription === void 0 ? void 0 : subscription.currentPeriodEnd) || null
            },
            lastSyncedAt: firestore_1.Timestamp.now()
        }, { merge: true });
        console.log('[Sync] Premium status synced for:', uid, premiumActive);
    }
    catch (error) {
        console.error('[Sync] Failed to sync premium status:', error);
    }
}
//# sourceMappingURL=auth-triggers.js.map