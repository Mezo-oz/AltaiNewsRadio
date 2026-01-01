import { onSchedule } from 'firebase-functions/v2/scheduler';
import { getDb } from '../utils';
import { sendDiscord } from './discord';

export const dailyAttestationSummary = onSchedule(
  {
    schedule: '0 9 * * *', // 09:00 UTC daily
    timeZone: 'UTC',
  },
  async () => {
    const db = getDb();
    const today = new Date().toISOString().split('T')[0];

    const cfgSnap = await db.ref('system/alerts/discord').once('value');
    const cfg = cfgSnap.val();

    if (!cfg?.enabled || !cfg.webhookUrl) {
      return;
    }

    const sources = ['telegram', 'isw'];
    const lines: string[] = [
      '📊 **Daily Ingestion Summary**',
      `Date: **${today}**`,
      '',
    ];

    for (const source of sources) {
      const snap = await db
        .ref(`system/attestations/${source}/${today}`)
        .once('value');

      const att = snap.val();

      if (!att) {
        lines.push(`• **${source}**: ⚠️ MISSING`);
        continue;
      }

      const status = String(att.status || 'unknown').toUpperCase();
      const articles =
        typeof att.articlesIngested === 'number'
          ? ` — articles: ${att.articlesIngested}`
          : '';

      lines.push(`• **${source}**: **${status}**${articles}`);
    }

    await sendDiscord(cfg.webhookUrl, lines.join('\n'));
  }
);
