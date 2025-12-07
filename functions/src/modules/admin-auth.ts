/**
 * Admin Auth Module
 * 
 * Handles admin bootstrapping, management, and authentication.
 */

import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';
import * as path from 'path';
import { getDb, handleCors, requireAdminUser } from '../utils';

// Admin cache
let _adminCache = { emails: new Set<string>(), uids: new Set<string>(), lastFetch: 0 };

/**
 * Auth Gate - Protect static files requiring authentication
 */
export const authGate = onRequest(
  { minInstances: 1 },
  async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

      if (!token) {
        res.status(401).send('Unauthorized');
        return;
      }

      const decoded = await admin.auth().verifyIdToken(token).catch(() => null);
      if (!decoded) {
        res.status(401).send('Unauthorized');
        return;
      }

      const requestedPath = req.path;
      const fullPath = path.join(__dirname, '../../public', requestedPath);
      res.sendFile(fullPath);
    } catch (err) {
      logger.error('authGate error:', err);
      res.status(401).send('Unauthorized');
    }
  }
);

/**
 * Set Admin - Add or remove admin privileges
 */
export const setAdmin = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      const caller = await requireAdminUser(req);
      if (!caller) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const { targetUid, targetEmail, remove } = req.body || {};
      const db = getDb();

      let uid = targetUid || (req.query?.uid as string) || (req.query?.targetUid as string);

      if (!uid && targetEmail) {
        try {
          const userRecord = await admin.auth().getUserByEmail(targetEmail);
          uid = userRecord.uid;
        } catch {
          res.status(404).json({ error: `User not found: ${targetEmail}` });
          return;
        }
      }

      if (!uid) uid = caller.uid;

      if (remove) {
        await admin.auth().setCustomUserClaims(uid, { admin: false });
        await db.ref(`admins/${uid}`).remove();
        _adminCache = { emails: new Set(), uids: new Set(), lastFetch: 0 };
        logger.info(`Admin removed: ${uid} by ${caller.email}`);
        res.json({ ok: true, removed: uid });
        return;
      }

      await admin.auth().setCustomUserClaims(uid, { admin: true });

      const email = targetEmail || (await admin.auth().getUser(uid)).email || '';
      await db.ref(`admins/${uid}`).set({
        email,
        addedAt: Date.now(),
        addedBy: caller.uid
      });

      _adminCache = { emails: new Set(), uids: new Set(), lastFetch: 0 };

      logger.info(`Admin added: ${email} (${uid}) by ${caller.email}`);
      res.json({ ok: true, uid, email });
    } catch (err) {
      logger.error('setAdmin error:', err);
      res.status(500).json({ error: String(err) });
    }
  }
);

/**
 * Bootstrap Admin - First-time admin setup
 */
export const bootstrapAdmin = onRequest(
  { cors: true, timeoutSeconds: 30 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      const db = getDb();
      const adminsSnap = await db.ref('admins').once('value');
      
      if (adminsSnap.exists() && Object.keys(adminsSnap.val() || {}).length > 0) {
        res.status(403).json({
          error: 'Admins already exist. Use setAdmin endpoint with existing admin credentials.'
        });
        return;
      }

      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

      if (!token) {
        res.status(401).json({ error: 'Authentication required. Include Bearer token.' });
        return;
      }

      const decoded = await admin.auth().verifyIdToken(token);
      const uid = decoded.uid;
      const email = decoded.email || '';

      await db.ref(`admins/${uid}`).set({
        email,
        addedAt: Date.now(),
        addedBy: 'bootstrap'
      });

      _adminCache = { emails: new Set(), uids: new Set(), lastFetch: 0 };

      logger.info(`First admin bootstrapped: ${email} (${uid})`);

      res.json({
        success: true,
        message: 'You are now an admin',
        uid,
        email
      });
    } catch (error) {
      logger.error('bootstrapAdmin failed:', error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

/**
 * List Admins - View all admin users
 */
export const listAdmins = onRequest(
  { cors: true, timeoutSeconds: 30 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    const user = await requireAdminUser(req);
    if (!user) {
      res.status(401).json({ error: 'Admin access required' });
      return;
    }

    try {
      const db = getDb();
      const snap = await db.ref('admins').once('value');
      const admins = snap.val() || {};

      const adminList = Object.entries(admins).map(([uid, data]: [string, any]) => ({
        uid,
        email: data.email || '(no email)',
        addedAt: data.addedAt,
        addedBy: data.addedBy
      }));

      res.json({ admins: adminList, count: adminList.length });
    } catch (error) {
      logger.error('listAdmins failed:', error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);
