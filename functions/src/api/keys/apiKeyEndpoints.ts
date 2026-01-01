/**
 * API Key User Endpoints
 * 
 * - getNewApiKey: View newly minted key ONCE after purchase
 * - rotateApiKey: Revoke existing keys and get a new one
 * 
 * v1 implementation - production-grade.
 */

import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';
import { getDb, setCorsHeaders } from '../../utils';
import { getApiKeysDb } from '../firestore/getApiKeysDb';
import { generateApiKey } from './keyUtils';
import { scopesForApiTier } from './scopesForApiTier';

// Secret required for Firestore access
const API_KEYS_FIRESTORE_DB_ID = defineSecret('API_KEYS_FIRESTORE_DB_ID');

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
export const getNewApiKey = onRequest({
  cors: true,
  secrets: [API_KEYS_FIRESTORE_DB_ID],
}, async (req, res) => {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  try {
    // Require Firebase Auth
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const token = authHeader.split('Bearer ')[1];
    const decodedToken = await admin.auth().verifyIdToken(token);
    const userId = decodedToken.uid;

    // Read pending key from RTDB
    const db = getDb();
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

    logger.info(`API key retrieved and deleted for user ${userId}`);

    res.json({
      apiKey,
      warning: 'Copy this key now. You will not be able to view it again.',
    });

  } catch (error: any) {
    logger.error('getNewApiKey error:', error);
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
export const rotateApiKey = onRequest({
  cors: true,
  secrets: [API_KEYS_FIRESTORE_DB_ID],
}, async (req, res) => {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  try {
    // Require Firebase Auth
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const token = authHeader.split('Bearer ')[1];
    const decodedToken = await admin.auth().verifyIdToken(token);
    const userId = decodedToken.uid;

    const rtdb = getDb();
    const firestoreDb = getApiKeysDb();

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

    const revokePromises = existingKeysSnap.docs.map(doc =>
      doc.ref.update({ 
        status: 'revoked',
        revokedAt: new Date().toISOString(),
        revokedReason: 'key_rotation'
      })
    );
    await Promise.all(revokePromises);

    logger.info(`Revoked ${existingKeysSnap.size} existing keys for user ${userId}`);

    // Step 2: Mint new key
    const { rawKey, keyHash } = generateApiKey('anr_live');

    // Step 3: Store hash in Firestore
    await firestoreDb.collection('api_keys').add({
      keyHash,
      userId,
      plan: tier,
      status: 'active',
      scopes: scopesForApiTier(tier),
      createdAt: new Date().toISOString(),
    });

    logger.info(`New API key minted for user ${userId} (rotation)`);

    // Return plaintext ONCE - do not store it
    res.json({
      apiKey: rawKey,
      warning: 'Copy this key now. You will not be able to view it again.',
      revokedKeys: existingKeysSnap.size,
    });

  } catch (error: any) {
    logger.error('rotateApiKey error:', error);
    res.status(500).json({ error: error.message });
  }
});
