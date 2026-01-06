import * as crypto from 'crypto';
import { getDb } from '../../utils';
import { logger } from 'firebase-functions';

import { sendDiscord } from '../../alerts/discord';

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

/**
 * Write daily Telegram attestation
 * 
 * Reads from MTProto forwarder output paths:
 * - system/mtproto/usage/{YYYY-MM-DD}         → daily totals (articlesIngested)
 * - system/mtproto/lastRequestByChannel       → per-channel last activity (channelsSeen)
 * - system/mtproto/channels                   → registered channel list (channelsEnqueued)
 * 
 * STATUS LOGIC (MTProto-aware):
 * - success:      articlesIngested > 0
 * - low_coverage: forwarder activity detected but no articles yet
 * - failed:       no indication that forwarder ran at all
 * 
 * NOTE:
 * MTProto is asynchronous. A run with 0 articles is NORMAL and must NOT
 * be classified as a failure if channels were enqueued or checked.
 */
export async function writeTelegramDailyAttestation() {
  const db = getDb();
  const today = new Date().toISOString().split('T')[0];
  const now = Date.now();

  // ─────────────────────────────────────────────
  // 1. ARTICLES INGESTED (daily usage totals)
  // ─────────────────────────────────────────────
  const usageSnap = await db
    .ref(`system/mtproto/usage/${today}`)
    .once('value');

  const usage = usageSnap.val() || {};

  const articlesIngested =
    usage.totalArticles ??
    usage.messagesForwarded ??
    usage.articlesIngested ??
    usage.count ??
    0;

  // ─────────────────────────────────────────────
  // 2. CHANNELS ENQUEUED (registered channels)
  // ─────────────────────────────────────────────
  let channelsEnqueued = 0;

  const channelListSnap = await db
    .ref('system/mtproto/channels')
    .once('value');

  const channelList = channelListSnap.val();

  if (channelList) {
    channelsEnqueued = Array.isArray(channelList)
      ? channelList.length
      : Object.keys(channelList).length;
  } else {
    // Fallback: snapshot registry
    const snapshotSnap = await db
      .ref('mtproto_snapshots/telegram')
      .once('value');

    const snapshotData = snapshotSnap.val();
    if (snapshotData) {
      channelsEnqueued = Object.keys(snapshotData).length;
    }
  }

  // ─────────────────────────────────────────────
  // 3. CHANNELS SEEN (activity today)
  // ─────────────────────────────────────────────
  let channelsSeen = 0;

  const lastRequestSnap = await db
    .ref('system/mtproto/lastRequestByChannel')
    .once('value');

  const lastRequestData = lastRequestSnap.val() || {};

  for (const [_channel, data] of Object.entries<any>(lastRequestData)) {
    if (!data) continue;

    const lastChecked =
      data.lastChecked ??
      data.lastRequest ??
      data.timestamp ??
      data.at;

    if (!lastChecked) continue;

    const checkedDate = new Date(lastChecked).toISOString().split('T')[0];
    if (checkedDate === today) {
      channelsSeen++;
    }
  }

  // Fallback: forwarder ran but per-channel data missing
  if (channelsSeen === 0 && usage.runs > 0) {
    channelsSeen =
      usage.channelsSeen ??
      usage.channelsChecked ??
      channelsEnqueued;
  }

  // Second fallback: snapshot timestamps
  if (channelsSeen === 0) {
    const snapshotSnap = await db
      .ref('mtproto_snapshots/telegram')
      .once('value');

    const snapshotData = snapshotSnap.val() || {};

    for (const [_channel, requests] of Object.entries<any>(snapshotData)) {
      if (!requests) continue;

      for (const snapshot of Object.values<any>(requests)) {
        if (!snapshot) continue;

        const timestamp =
          snapshot.ingestedAt ??
          snapshot.fetchedAt ??
          snapshot.timestamp ??
          snapshot.at;

        if (!timestamp) continue;

        const snapshotDate = new Date(timestamp).toISOString().split('T')[0];
        if (snapshotDate === today) {
          channelsSeen++;
          break;
        }
      }
    }
  }

  // ─────────────────────────────────────────────
  // 4. BUILD ATTESTATION INPUT (DETERMINISTIC)
  // ─────────────────────────────────────────────
  const attestationInput = {
    articlesIngested,
    channelsEnqueued,
    channelsSeen,
    date: today,
    method: 'telegram_mtproto',
    runner: 'firebase',
  };

  const sortedInput = Object.keys(attestationInput)
    .sort()
    .reduce((acc, key) => {
      acc[key] = (attestationInput as any)[key];
      return acc;
    }, {} as Record<string, any>);

  const hash = sha256(JSON.stringify(sortedInput));

  // ─────────────────────────────────────────────
  // 5. STATUS CLASSIFICATION (FIXED)
  // ─────────────────────────────────────────────
  let status: 'success' | 'low_coverage' | 'failed';

  if (articlesIngested > 0) {
    status = 'success';
  } else if (channelsSeen > 0 || channelsEnqueued > 0) {
    // MTProto async lag — expected, not a failure
    status = 'low_coverage';
  } else {
    // No signal that the forwarder ran at all
    status = 'failed';
  }


  // ─────────────────────────────────────────────
  // 6. WRITE ATTESTATION
  // ─────────────────────────────────────────────
  // ═══════════════════════════════════════════════════════════════════════════════
  // V1 DISABLED: Non-authoritative Telegram attestation writer
  // ═══════════════════════════════════════════════════════════════════════════════
  // This Cloud Function is NOT authoritative for Telegram ingestion metrics.
  // The RPi MTProto pipeline ingests Telegram data but writes to different paths.
  // Writing zeros or inferred values here is misleading.
  //
  // Telegram health is visible via heartbeats only until a proper
  // RPi-driven delta attestation is implemented.
  // ═══════════════════════════════════════════════════════════════════════════════
  const attestation = {
    ...attestationInput,
    generatedAt: now,
    hash: `sha256:${hash}`,
    status,
  };

  // V1 DISABLED: Do not write non-authoritative attestation
  // await db
  //   .ref(`system/attestations/telegram/${today}`)
  //   .set(attestation);

  logger.info('[Attestation:Telegram] SKIPPED (V1: non-authoritative writer disabled)', {
    date: today,
    status,
    articlesIngested,
    channelsSeen,
    channelsEnqueued,
    hash: hash.slice(0, 12),
  });

  // V1 DISABLED: Do not alert on non-authoritative data
  // await alertIfFailed('telegram', today, status);

  return attestation;

}

export async function alertIfFailed(
  source: string,
  date: string,
  status: string
) {
  if (status !== 'failed') return;

  const db = getDb();
  const cfg = (await db.ref('system/alerts/discord').once('value')).val();
  if (!cfg?.enabled || !cfg.webhookUrl) return;

  const msg = [
    '🚨 **INGESTION FAILURE**',
    `Source: **${source}**`,
    `Date: **${date}**`,
    'Check Ops Monitor for details.',
  ].join('\n');

  await sendDiscord(cfg.webhookUrl, msg);
}
