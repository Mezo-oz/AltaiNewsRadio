"use strict";
/**
 * Newsletter Unsubscribe Endpoint
 *
 * One-click unsubscribe via token in email footer.
 *
 * Security:
 * - No auth required (must work from email)
 * - Token-based (unguessable)
 * - Idempotent (same result on re-click)
 * - No user enumeration (same response for invalid tokens)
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
exports.unsubscribe = void 0;
const https_1 = require("firebase-functions/v2/https");
const admin = __importStar(require("firebase-admin"));
const firestore_1 = require("firebase-admin/firestore");
// Use the anrai Firestore database (not default)
function getFirestoreDb() {
    return (0, firestore_1.getFirestore)(admin.app(), 'anrai');
}
exports.unsubscribe = (0, https_1.onRequest)({
    memory: '256MiB',
    timeoutSeconds: 30
}, async (req, res) => {
    const token = String(req.query.token || '').trim();
    // Validate token format
    if (!token || token.length < 10) {
        res.status(400).send(renderMessage('Invalid unsubscribe link', 'This unsubscribe link is invalid or incomplete.'));
        return;
    }
    // Find user by unsubscribeToken
    const snap = await getFirestoreDb()
        .collection('users')
        .where('unsubscribeToken', '==', token)
        .limit(1)
        .get();
    if (snap.empty) {
        // Idempotent: don't reveal whether token ever existed
        // Show success to prevent user enumeration
        res.status(200).send(renderMessage('You are unsubscribed', 'You will no longer receive newsletters from Altai.'));
        return;
    }
    const userDoc = snap.docs[0];
    // Disable newsletter
    await userDoc.ref.update({
        'newsletter.enabled': false,
        'newsletter.unsubscribedAt': firestore_1.Timestamp.now()
    });
    console.log('[Unsubscribe] User unsubscribed:', userDoc.id);
    res.status(200).send(renderMessage('You are unsubscribed', 'You will no longer receive newsletters from Altai.'));
});
/**
 * Render safe HTML response page
 */
function renderMessage(title, message) {
    const esc = (s) => s.replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${esc(title)} — Altai</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#0c1222; color:#e2e8f0; padding:32px; margin:0; min-height:100vh;">
  <div style="max-width:480px; margin:60px auto; background:#151d2e; border-radius:12px; padding:48px 32px; text-align:center; box-shadow: 0 4px 24px rgba(0,0,0,0.3);">
    <div style="font-size:48px; margin-bottom:16px;">✓</div>
    <h1 style="color:#00d4ff; margin-bottom:16px; font-size:24px;">${esc(title)}</h1>
    <p style="color:#cbd5e1; line-height:1.6; margin-bottom:32px;">${esc(message)}</p>
    <a href="https://altainewsrad.io" style="display:inline-block; background:#00d4ff; color:#0c1222; padding:12px 24px; border-radius:6px; text-decoration:none; font-weight:600;">
      Return to Altai
    </a>
  </div>
</body>
</html>
  `.trim();
}
//# sourceMappingURL=unsubscribe.js.map