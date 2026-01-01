"use strict";
/**
 * API Key User Endpoints
 *
 * - getNewApiKey: View newly minted key ONCE after purchase
 * - rotateApiKey: Revoke existing keys and get a new one
 *
 * v1 implementation - production-grade.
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
exports.rotateApiKey = exports.getNewApiKey = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const utils_1 = require("../../utils");
const getApiKeysDb_1 = require("../firestore/getApiKeysDb");
const keyUtils_1 = require("./keyUtils");
const scopesForApiTier_1 = require("./scopesForApiTier");
// Secret required for Firestore access
const API_KEYS_FIRESTORE_DB_ID = (0, params_1.defineSecret)('API_KEYS_FIRESTORE_DB_ID');
// Initialize admin if needed
if (!admin.apps.length) {
    admin.initializeApp();
}
// ═══════════════════════════════════════════════════════════════
// GET NEW API KEY (view once after purchase)
// ═══════════════════════════════════════════════════════════════
/**
 * POST /getNewApiKey
 *
 * After purchasing an API subscription, the plaintext key is stored
 * temporarily in RTDB. This endpoint returns it ONCE and deletes it.
 *
 * Requires Firebase Auth.
 */
exports.getNewApiKey = (0, https_1.onRequest)({
    cors: true,
    secrets: [API_KEYS_FIRESTORE_DB_ID],
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        // Require Firebase Auth
        const authHeader = req.headers.authorization;
        if (!(authHeader === null || authHeader === void 0 ? void 0 : authHeader.startsWith('Bearer '))) {
            res.status(401).json({ error: 'Authentication required' });
            return;
        }
        const token = authHeader.split('Bearer ')[1];
        const decodedToken = await admin.auth().verifyIdToken(token);
        const userId = decodedToken.uid;
        // Read pending key from RTDB
        const db = (0, utils_1.getDb)();
        const pendingRef = db.ref(`users/${userId}/apiKeyPending`);
        const pendingSnap = await pendingRef.once('value');
        const pending = pendingSnap.val();
        if (!pending || !pending.key) {
            res.status(404).json({
                error: 'No pending API key found',
                message: 'API key may have already been viewed, or no API subscription exists.'
            });
            return;
        }
        const apiKey = pending.key;
        // Delete immediately - one-time view only
        await pendingRef.remove();
        firebase_functions_1.logger.info(`API key retrieved and deleted for user ${userId}`);
        res.json({
            apiKey,
            warning: 'Copy this key now. You will not be able to view it again.',
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('getNewApiKey error:', error);
        res.status(500).json({ error: error.message });
    }
});
// ═══════════════════════════════════════════════════════════════
// ROTATE API KEY
// ═══════════════════════════════════════════════════════════════
/**
 * POST /rotateApiKey
 *
 * Revokes all active API keys for the user and mints a new one.
 * Returns the new key ONCE in the response.
 *
 * Requires Firebase Auth.
 * User must have an active API subscription.
 */
exports.rotateApiKey = (0, https_1.onRequest)({
    cors: true,
    secrets: [API_KEYS_FIRESTORE_DB_ID],
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        // Require Firebase Auth
        const authHeader = req.headers.authorization;
        if (!(authHeader === null || authHeader === void 0 ? void 0 : authHeader.startsWith('Bearer '))) {
            res.status(401).json({ error: 'Authentication required' });
            return;
        }
        const token = authHeader.split('Bearer ')[1];
        const decodedToken = await admin.auth().verifyIdToken(token);
        const userId = decodedToken.uid;
        const rtdb = (0, utils_1.getDb)();
        const firestoreDb = (0, getApiKeysDb_1.getApiKeysDb)();
        // Check user has active API subscription
        const apiSubSnap = await rtdb.ref(`users/${userId}/subscriptions/api`).once('value');
        const apiSub = apiSubSnap.val();
        if (!apiSub || apiSub.status !== 'active') {
            res.status(403).json({
                error: 'No active API subscription',
                message: 'You must have an active API subscription to rotate keys.'
            });
            return;
        }
        const tier = apiSub.tier || 'api_basic';
        // Step 1: Revoke all existing active keys for this user
        const existingKeysSnap = await firestoreDb
            .collection('api_keys')
            .where('userId', '==', userId)
            .where('status', '==', 'active')
            .get();
        const revokePromises = existingKeysSnap.docs.map(doc => doc.ref.update({
            status: 'revoked',
            revokedAt: new Date().toISOString(),
            revokedReason: 'key_rotation'
        }));
        await Promise.all(revokePromises);
        firebase_functions_1.logger.info(`Revoked ${existingKeysSnap.size} existing keys for user ${userId}`);
        // Step 2: Mint new key
        const { rawKey, keyHash } = (0, keyUtils_1.generateApiKey)('anr_live');
        // Step 3: Store hash in Firestore
        await firestoreDb.collection('api_keys').add({
            keyHash,
            userId,
            plan: tier,
            status: 'active',
            scopes: (0, scopesForApiTier_1.scopesForApiTier)(tier),
            createdAt: new Date().toISOString(),
        });
        firebase_functions_1.logger.info(`New API key minted for user ${userId} (rotation)`);
        // Return plaintext ONCE - do not store it
        res.json({
            apiKey: rawKey,
            warning: 'Copy this key now. You will not be able to view it again.',
            revokedKeys: existingKeysSnap.size,
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('rotateApiKey error:', error);
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=apiKeyEndpoints.js.map