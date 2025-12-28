import * as crypto from 'crypto';
import { getDb } from '../../utils';
import { logger } from 'firebase-functions';

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

/**
 * Write daily Telegram attestation
 * 
 * FIXED: Now reads from correct MTProto paths:
 * - system/ingestion/lastRunByCategory/telegram_mtproto (heartbeat)
 * - system/mtproto/usage/{YYYY-MM-DD} (daily totals)
 */
export async function writeTelegramDailyAttestation() {
  const db = getDb();
  const today = new Date().toISOString().split('T')[0];
  const now = Date.now();

  // ─────────────────────────────────────────────
  // READ FROM CORRECT PATHS (MTProto)
  // ─────────────────────────────────────────────
  
  // Heartbeat from scheduler
  const heartbeatSnap = await db
    .ref('system/ingestion/lastRunByCategory/telegram_mtproto')
    .once('value');
  const heartbeat = heartbeatSnap.val();

  // Daily usage totals
  const usageSnap = await db
    .ref(`system/mtproto/usage/${today}`)
    .once('value');
  const usage = usageSnap.val() || { totalArticles: 0, runs: 0 };

  // Channel count from registry (for channelsEnqueued)
  const channelSnap = await db
    .ref('mtproto_snapshots/telegram')
    .once('value');
  const channelData = channelSnap.val() || {};
  const channelsEnqueued = Object.keys(channelData).length;

  // Count channels that actually produced content today
  let channelsSeen = 0;
  for (const [channel, requests] of Object.entries<any>(channelData)) {
    for (const snapshot of Object.values<any>(requests || {})) {
      if (snapshot.ingestedAt && snapshot.ingestedCount > 0) {
        const ingestedDate = new Date(snapshot.ingestedAt).toISOString().split('T')[0];
        if (ingestedDate === today) {
          channelsSeen++;
          break; // Count channel once
        }
      }
    }
  }

  const articlesIngested = usage.totalArticles || 0;

  // ─────────────────────────────────────────────
  // BUILD ATTESTATION
  // ─────────────────────────────────────────────
  const attestationInput = {
    date: today,
    method: heartbeat?.method || 'mtproto_primary',
    runner: 'scheduledMtprotoIngestion',
    channelsEnqueued,
    channelsSeen,
    articlesIngested
  };

  const hash = sha256(JSON.stringify(attestationInput));

  // ─────────────────────────────────────────────
  // CORRECT STATUS LOGIC
  // ─────────────────────────────────────────────
  let status: 'success' | 'low_coverage' | 'failed';
  
  if (articlesIngested > 0) {
    status = 'success';
  } else if (channelsSeen > 0) {
    status = 'low_coverage';
  } else {
    status = 'failed';
  }

  // ─────────────────────────────────────────────
  // WRITE ATTESTATION
  // ─────────────────────────────────────────────
  await db
    .ref(`system/attestations/telegram/${today}`)
    .set({
      ...attestationInput,
      hash: `sha256:${hash}`,
      status,
      generatedAt: now
    });

  logger.info('[Attestation:Telegram] Written', {
    date: today,
    status,
    articlesIngested,
    channelsSeen,
    channelsEnqueued,
    hash: hash.slice(0, 12)
  });
}