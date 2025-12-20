/**
 * Weekly Newsletter Scheduler
 * 
 * Runs every Monday 09:00 UTC
 * Sends personalized newsletter to opted-in users
 * 
 * Features:
 * - Duplicate send prevention (per user per week)
 * - Region filtering
 * - Premium-only assessment content
 * - Delivery logging
 * - Unsubscribe link
 * 
 * NO LLM - deterministic content aggregation only
 */

import { onSchedule } from 'firebase-functions/v2/scheduler';
import * as admin from 'firebase-admin';
import { getFirestore as getFs, Timestamp } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import { getISOWeek, daysAgo } from '../utils/date';
import { sendNewsletterEmail } from '../utils/email';

// Use the anrai Firestore database (not default)
function getFirestoreDb() {
  return getFs(admin.app(), 'anrai');
}

// Hard cap to prevent timeout on large user bases
const MAX_USERS_PER_RUN = 500;

// ============================================================
// MAIN SCHEDULER
// ============================================================

export const weeklyNewsletter = onSchedule(
  {
    schedule: 'every monday 09:00',
    timeZone: 'UTC',
    memory: '512MiB',
    timeoutSeconds: 540, // 9 minutes max
    secrets: [defineSecret('SENDGRID_API_KEY')]
  },
  async () => {
    const week = getISOWeek();
    console.log('[Newsletter] Running weekly newsletter for', week);

    // Fetch eligible users
    const usersSnap = await getFirestoreDb()
      .collection('users')
      .where('newsletter.enabled', '==', true)
      .where('newsletter.frequency', '==', 'weekly')
      .get();

    console.log('[Newsletter] Found', usersSnap.size, 'subscribed users');

    const total = usersSnap.size;
    let sent = 0;
    let skipped = 0;
    let failed = 0;

    // Process up to MAX_USERS_PER_RUN to prevent timeout
    const usersToProcess = usersSnap.docs.slice(0, MAX_USERS_PER_RUN);
    
    if (usersSnap.size > MAX_USERS_PER_RUN) {
      console.log('[Newsletter] Warning: processing', MAX_USERS_PER_RUN, 'of', usersSnap.size, 'users');
    }

    for (const userDoc of usersToProcess) {
      const user = userDoc.data();
      const uid = userDoc.id;

      // Safety checks
      if (!user.email) {
        console.log('[Newsletter] Skipping', uid, '- no email');
        skipped++;
        continue;
      }

      if (!user.emailVerified) {
        console.log('[Newsletter] Skipping', uid, '- email not verified');
        skipped++;
        continue;
      }

      // Prevent duplicate sends
      const alreadySent = await getFirestoreDb()
        .collection('newsletter_logs')
        .where('uid', '==', uid)
        .where('week', '==', week)
        .limit(1)
        .get();

      if (!alreadySent.empty) {
        console.log('[Newsletter] Skipping', uid, '- already sent this week');
        skipped++;
        continue;
      }

      try {
        // Get user regions - explicit check, no silent defaults
        const regions = Array.isArray(user.newsletter?.regions) && user.newsletter.regions.length > 0
          ? user.newsletter.regions
          : [];
        
        // Skip if no regions configured
        if (regions.length === 0) {
          console.log('[Newsletter] Skipping', uid, '- no regions configured');
          skipped++;
          continue;
        }

        // Aggregate content based on user preferences
        const content = await buildNewsletterContent({
          regions,
          includeMapEvents: user.newsletter?.includeMapEvents !== false,
          includeAssessments: user.premiumActive && user.newsletter?.includeAssessments
        });

        // Skip if no content
        if (content.sections.length === 0) {
          console.log('[Newsletter] Skipping', uid, '- no content for regions');
          skipped++;
          continue;
        }

        // Send email
        await sendNewsletterEmail({
          to: user.email,
          subject: `Altai Weekly Brief — Week ${week}`,
          html: renderNewsletterHTML(content, user.unsubscribeToken || uid)
        });

        // Log success
        await getFirestoreDb().collection('newsletter_logs').add({
          uid,
          email: user.email,
          week,
          sentAt: Timestamp.now(),
          success: true,
          sectionsIncluded: content.sections.map(s => s.title)
        });

        // Update lastSentAt
        await userDoc.ref.update({
          'newsletter.lastSentAt': Timestamp.now()
        });

        sent++;
        console.log('[Newsletter] Sent to', user.email);

      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error('[Newsletter] Failed for', uid, errorMessage);

        await getFirestoreDb().collection('newsletter_logs').add({
          uid,
          email: user.email,
          week,
          sentAt: Timestamp.now(),
          success: false,
          error: errorMessage
        });

        failed++;
      }
    }

    console.log('[Newsletter] Completed weekly run:', { total, sent, skipped, failed });
  }
);

// ============================================================
// CONTENT AGGREGATION (deterministic)
// ============================================================

interface NewsletterContent {
  headline: string;
  sections: Array<{ title: string; bullets: string[] }>;
}

async function buildNewsletterContent(params: {
  regions: string[];
  includeMapEvents: boolean;
  includeAssessments: boolean;
}): Promise<NewsletterContent> {
  const since = Timestamp.fromDate(daysAgo(7));
  const sections: Array<{ title: string; bullets: string[] }> = [];

  // Map events
  if (params.includeMapEvents && params.regions.length > 0) {
    // Firestore 'in' queries support max 30 values
    const regionsToQuery = params.regions.slice(0, 30);
    
    const snap = await getFirestoreDb()
      .collection('map_features')
      .where('region', 'in', regionsToQuery)
      .where('lastUpdated', '>=', since)
      .orderBy('lastUpdated', 'desc')
      .limit(10)
      .get();

    const bullets = snap.docs.map(d => {
      const data = d.data();
      return `${data.title} (${data.region})`;
    });

    if (bullets.length) {
      sections.push({ title: 'Recent Map Events', bullets });
    }
  }

  // Assessments (premium only)
  if (params.includeAssessments && params.regions.length > 0) {
    const regionsToQuery = params.regions.slice(0, 30);
    
    const snap = await getFirestoreDb()
      .collection('assessments')
      .where('region', 'in', regionsToQuery)
      .where('updatedAt', '>=', since)
      .orderBy('updatedAt', 'desc')
      .limit(5)
      .get();

    const bullets = snap.docs.map(d => {
      const data = d.data();
      return `${data.title}`;
    });

    if (bullets.length) {
      sections.push({ title: 'Intelligence Assessments', bullets });
    }
  }

  return {
    headline: 'Your Weekly Intelligence Brief',
    sections
  };
}

// ============================================================
// HTML RENDERER (safe, no user input in structure)
// ============================================================

function renderNewsletterHTML(
  content: NewsletterContent,
  unsubscribeToken: string
): string {
  // Escape function for safety
  const esc = (s: string) => s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const sectionsHtml = content.sections.map(s => `
    <h2 style="color: #00d4ff; font-size: 18px; margin-top: 24px;">${esc(s.title)}</h2>
    <ul style="padding-left: 20px;">
      ${s.bullets.map(b => `<li style="margin: 8px 0;">${esc(b)}</li>`).join('')}
    </ul>
  `).join('');

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0c1222; color: #e2e8f0; padding: 24px; margin: 0;">
  <div style="max-width: 600px; margin: 0 auto; background: #151d2e; border-radius: 8px; padding: 32px;">
    <div style="text-align: center; margin-bottom: 24px;">
      <h1 style="color: #00d4ff; font-size: 24px; margin: 0;">ALTAI</h1>
      <p style="color: #64748b; margin: 4px 0;">Intelligence Brief</p>
    </div>
    
    <h1 style="color: #e2e8f0; font-size: 22px; border-bottom: 1px solid #2a3548; padding-bottom: 12px;">
      ${esc(content.headline)}
    </h1>
    
    ${sectionsHtml}
    
    <hr style="border: none; border-top: 1px solid #2a3548; margin: 32px 0;" />
    
    <p style="color: #64748b; font-size: 12px; text-align: center;">
      <a href="https://altainewsrad.io" style="color: #00d4ff; text-decoration: none;">View Map</a>
      &nbsp;•&nbsp;
      <a href="https://altainewsrad.io/unsubscribe?token=${esc(unsubscribeToken)}" style="color: #64748b; text-decoration: underline;">
        Unsubscribe
      </a>
    </p>
    
    <p style="color: #475569; font-size: 11px; text-align: center; margin-top: 16px;">
      Altai Intelligence • altainewsrad.io
    </p>
  </div>
</body>
</html>
  `.trim();
}