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

import { onRequest } from 'firebase-functions/v2/https';
import * as admin from 'firebase-admin';
import { getFirestore as getFs, Timestamp } from 'firebase-admin/firestore';

// Use the anrai Firestore database (not default)
function getFirestoreDb() {
  return getFs(admin.app(), 'anrai');
}

export const unsubscribe = onRequest(
  {
    memory: '256MiB',
    timeoutSeconds: 30
  },
  async (req, res) => {
    const token = String(req.query.token || '').trim();

    // Validate token format
    if (!token || token.length < 10) {
      res.status(400).send(renderMessage(
        'Invalid unsubscribe link',
        'This unsubscribe link is invalid or incomplete.'
      ));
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
      res.status(200).send(renderMessage(
        'You are unsubscribed',
        'You will no longer receive newsletters from Altai.'
      ));
      return;
    }

    const userDoc = snap.docs[0];

    // Disable newsletter
    await userDoc.ref.update({
      'newsletter.enabled': false,
      'newsletter.unsubscribedAt': Timestamp.now()
    });

    console.log('[Unsubscribe] User unsubscribed:', userDoc.id);

    res.status(200).send(renderMessage(
      'You are unsubscribed',
      'You will no longer receive newsletters from Altai.'
    ));
  }
);

/**
 * Render safe HTML response page
 */
function renderMessage(title: string, message: string): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;')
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