"use strict";
/**
 * Admin endpoint to backfill existing RTDB users to Firestore (anrai)
 * Run once after deploying auth triggers
 *
 * Requires admin custom claim to execute.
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
exports.backfillUsersToFirestore = void 0;
const https_1 = require("firebase-functions/v2/https");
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
exports.backfillUsersToFirestore = (0, https_1.onRequest)({
    memory: '512MiB',
    timeoutSeconds: 540
}, async (req, res) => {
    var _a;
    // Verify admin token
    const authHeader = req.headers.authorization;
    if (!(authHeader === null || authHeader === void 0 ? void 0 : authHeader.startsWith('Bearer '))) {
        res.status(401).json({ error: 'Missing authorization header' });
        return;
    }
    const token = authHeader.split('Bearer ')[1];
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        if (!decoded.admin) {
            res.status(403).json({ error: 'Admin only - requires admin custom claim' });
            return;
        }
        console.log('[Backfill] Started by admin:', decoded.uid);
    }
    catch (error) {
        res.status(401).json({ error: 'Invalid token' });
        return;
    }
    const db = getFirestoreDb();
    const rtdb = getRtdb();
    console.log('[Backfill] Starting user backfill to Firestore (anrai)...');
    try {
        const usersSnapshot = await rtdb.ref('users').once('value');
        const users = usersSnapshot.val() || {};
        let created = 0;
        let skipped = 0;
        let errors = 0;
        for (const [uid, userData] of Object.entries(users)) {
            try {
                // Check if Firestore doc already exists
                const existingDoc = await db.doc(`users/${uid}`).get();
                if (existingDoc.exists) {
                    skipped++;
                    continue;
                }
                // Create Firestore mirror
                await db.doc(`users/${uid}`).set({
                    email: userData.email || null,
                    emailVerified: userData.emailVerified || false,
                    displayName: userData.displayName || null,
                    newsletter: {
                        enabled: false,
                        frequency: 'weekly',
                        regions: [],
                        includeMapEvents: true,
                        includeAssessments: false
                    },
                    premiumActive: ((_a = userData.subscription) === null || _a === void 0 ? void 0 : _a.status) === 'active',
                    unsubscribeToken: crypto.randomUUID(),
                    createdAt: firestore_1.Timestamp.now(),
                    backfilledAt: firestore_1.Timestamp.now()
                });
                created++;
            }
            catch (error) {
                console.error('[Backfill] Error for user:', uid, error);
                errors++;
            }
        }
        const result = {
            total: Object.keys(users).length,
            created,
            skipped,
            errors
        };
        console.log('[Backfill] Complete:', result);
        res.json(Object.assign({ success: true }, result));
    }
    catch (error) {
        console.error('[Backfill] Failed:', error);
        res.status(500).json({ error: 'Backfill failed' });
    }
});
//# sourceMappingURL=backfill-users.js.map