"use strict";
/**
 * Admin Auth Module
 *
 * Handles admin bootstrapping, management, and authentication.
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
exports.listAdmins = exports.bootstrapAdmin = exports.setAdmin = exports.authGate = void 0;
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const path = __importStar(require("path"));
const utils_1 = require("../utils");
// Admin cache
let _adminCache = { emails: new Set(), uids: new Set(), lastFetch: 0 };
/**
 * Auth Gate - Protect static files requiring authentication
 */
exports.authGate = (0, https_1.onRequest)({ minInstances: 1 }, async (req, res) => {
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
    }
    catch (err) {
        firebase_functions_1.logger.error('authGate error:', err);
        res.status(401).send('Unauthorized');
    }
});
/**
 * Set Admin - Add or remove admin privileges
 */
exports.setAdmin = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    var _a, _b;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const caller = await (0, utils_1.requireAdminUser)(req);
        if (!caller) {
            res.status(401).json({ error: 'Unauthorized' });
            return;
        }
        const { targetUid, targetEmail, remove } = req.body || {};
        const db = (0, utils_1.getDb)();
        let uid = targetUid || ((_a = req.query) === null || _a === void 0 ? void 0 : _a.uid) || ((_b = req.query) === null || _b === void 0 ? void 0 : _b.targetUid);
        if (!uid && targetEmail) {
            try {
                const userRecord = await admin.auth().getUserByEmail(targetEmail);
                uid = userRecord.uid;
            }
            catch (_c) {
                res.status(404).json({ error: `User not found: ${targetEmail}` });
                return;
            }
        }
        if (!uid)
            uid = caller.uid;
        if (remove) {
            await admin.auth().setCustomUserClaims(uid, { admin: false });
            await db.ref(`admins/${uid}`).remove();
            _adminCache = { emails: new Set(), uids: new Set(), lastFetch: 0 };
            firebase_functions_1.logger.info(`Admin removed: ${uid} by ${caller.email}`);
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
        firebase_functions_1.logger.info(`Admin added: ${email} (${uid}) by ${caller.email}`);
        res.json({ ok: true, uid, email });
    }
    catch (err) {
        firebase_functions_1.logger.error('setAdmin error:', err);
        res.status(500).json({ error: String(err) });
    }
});
/**
 * Bootstrap Admin - First-time admin setup
 */
exports.bootstrapAdmin = (0, https_1.onRequest)({ cors: true, timeoutSeconds: 30 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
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
        firebase_functions_1.logger.info(`First admin bootstrapped: ${email} (${uid})`);
        res.json({
            success: true,
            message: 'You are now an admin',
            uid,
            email
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('bootstrapAdmin failed:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * List Admins - View all admin users
 */
exports.listAdmins = (0, https_1.onRequest)({ cors: true, timeoutSeconds: 30 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Admin access required' });
        return;
    }
    try {
        const db = (0, utils_1.getDb)();
        const snap = await db.ref('admins').once('value');
        const admins = snap.val() || {};
        const adminList = Object.entries(admins).map(([uid, data]) => ({
            uid,
            email: data.email || '(no email)',
            addedAt: data.addedAt,
            addedBy: data.addedBy
        }));
        res.json({ admins: adminList, count: adminList.length });
    }
    catch (error) {
        firebase_functions_1.logger.error('listAdmins failed:', error);
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=admin-auth.js.map