// functions/admin-auth.js - Admin management and authentication functions
// Handles admin bootstrapping, listing, and setAdmin functionality

const { onRequest } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions");
const { 
  admin, 
  getDb, 
  db,
  setCorsHeaders, 
  requireAdminUser,
  isAdmin 
} = require('./utils');

// Cache for admin data (needs to be module-level for clearing)
let _adminCache = { emails: new Set(), uids: new Set(), lastFetch: 0 };

// ═══════════════════════════════════════════════════════════════
// AUTH GATE - Protect static files requiring authentication
// ═══════════════════════════════════════════════════════════════
const path = require('path');

exports.authGate = onRequest({
  minInstances: 1
}, async (req, res) => {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7)
      : null;

    if (!token) {
      return res.status(401).send("Unauthorized");
    }

    const decoded = await admin.auth().verifyIdToken(token).catch(() => null);
    if (!decoded) {
      return res.status(401).send("Unauthorized");
    }

    const requestedPath = req.path;
    const fullPath = path.join(__dirname, "../public", requestedPath);
    return res.sendFile(fullPath);

  } catch (err) {
    console.error("authGate error:", err);
    return res.status(401).send("Unauthorized");
  }
});

// ═══════════════════════════════════════════════════════════════
// SET ADMIN - Add or remove admin privileges
// ═══════════════════════════════════════════════════════════════
exports.setAdmin = onRequest(
  {
    secrets: [],   // Don't inherit other secrets
  },
  async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === "OPTIONS") return res.status(204).end();
    
    try {
      // Only allow existing admins to grant admin
      const caller = await requireAdminUser(req);
      if (!caller) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const { targetUid, targetEmail, remove } = req.body || {};
      
      // If no uid is provided, look it up by email or default to caller
      let uid = targetUid || (req.query && (req.query.uid || req.query.targetUid));
      
      if (!uid && targetEmail) {
        try {
          const userRecord = await admin.auth().getUserByEmail(targetEmail);
          uid = userRecord.uid;
        } catch (e) {
          return res.status(404).json({ error: `User not found: ${targetEmail}` });
        }
      }
      
      if (!uid) uid = caller.uid;

      if (remove) {
        // Remove admin
        await admin.auth().setCustomUserClaims(uid, { admin: false });
        await db.ref(`admins/${uid}`).remove();
        _adminCache = { emails: new Set(), uids: new Set(), lastFetch: 0 };
        logger.info(`Admin removed: ${uid} by ${caller.email}`);
        return res.json({ ok: true, removed: uid });
      }

      // Add admin
      await admin.auth().setCustomUserClaims(uid, { admin: true });
      
      // Also save to database
      const email = targetEmail || (await admin.auth().getUser(uid)).email || "";
      await db.ref(`admins/${uid}`).set({
        email: email,
        addedAt: Date.now(),
        addedBy: caller.uid
      });
      
      // Clear cache
      _adminCache = { emails: new Set(), uids: new Set(), lastFetch: 0 };

      logger.info(`Admin added: ${email} (${uid}) by ${caller.email}`);
      return res.json({ ok: true, uid: uid, email: email });
    } catch (err) {
      console.error("setAdmin error:", err);
      return res.status(500).json({ error: String(err) });
    }
  }
);

// ═══════════════════════════════════════════════════════════════
// BOOTSTRAP ADMIN - First-time admin setup (when no admins exist)
// ═══════════════════════════════════════════════════════════════
exports.bootstrapAdmin = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  
  try {
    // Check if any admins exist
    const adminsSnap = await db.ref("admins").once("value");
    if (adminsSnap.exists() && Object.keys(adminsSnap.val() || {}).length > 0) {
      return res.status(403).json({ 
        error: "Admins already exist. Use setAdmin endpoint with existing admin credentials." 
      });
    }
    
    // Get the authenticated user
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    
    if (!token) {
      return res.status(401).json({ error: "Authentication required. Include Bearer token." });
    }
    
    const decoded = await admin.auth().verifyIdToken(token);
    const uid = decoded.uid;
    const email = decoded.email || "";
    
    // Set this user as the first admin
    await db.ref(`admins/${uid}`).set({
      email: email,
      addedAt: Date.now(),
      addedBy: "bootstrap"
    });
    
    // Clear cache so new admin takes effect immediately
    _adminCache = { emails: new Set(), uids: new Set(), lastFetch: 0 };
    
    logger.info(`First admin bootstrapped: ${email} (${uid})`);
    
    res.json({ 
      success: true, 
      message: "You are now an admin",
      uid: uid,
      email: email
    });
    
  } catch (error) {
    logger.error("bootstrapAdmin failed:", error);
    res.status(500).json({ error: error.message });
  }
});

// ═══════════════════════════════════════════════════════════════
// LIST ADMINS - View all admin users
// ═══════════════════════════════════════════════════════════════
exports.listAdmins = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  
  const user = await requireAdminUser(req);
  if (!user) {
    return res.status(401).json({ error: "Admin access required" });
  }
  
  try {
    const snap = await db.ref("admins").once("value");
    const admins = snap.val() || {};
    
    const adminList = Object.entries(admins).map(([uid, data]) => ({
      uid,
      email: data.email || "(no email)",
      addedAt: data.addedAt,
      addedBy: data.addedBy
    }));
    
    res.json({ admins: adminList, count: adminList.length });
    
  } catch (error) {
    logger.error("listAdmins failed:", error);
    res.status(500).json({ error: error.message });
  }
});
