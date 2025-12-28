import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger, getDb } from "../context";

import { requestMtprotoIngestion } from "../mtproto";

// ✅ PRIMARY Telegram source of truth
import { TELEGRAM_SOURCES } from "../../telegram-sources";

// NOTE:
// Telegram ingestion is handled via telegram-primary (MTProto relay).
// Unified Telegram ingestion is intentionally disabled.

/**
 * Convert tier string to number
 */
function tierToNumber(tier: string | number | undefined): number {
  if (typeof tier === 'number') return tier;
  if (tier === 'tier1') return 1;
  if (tier === 'tier2') return 2;
  if (tier === 'tier3') return 3;
  return 2; // default
}

/**
 * Telegram Channels — MTProto PRIMARY
 *
 * Enqueues MTProto requests for ALL registered Telegram channels.
 * This is the ONLY active Telegram ingestion scheduler.
 */
export const scheduledTelegramIngestion = onSchedule(
  { schedule: '*/15 * * * *', timeZone: 'UTC', memory: '512MiB', timeoutSeconds: 120 },
  async () => {
    logger.info('[Scheduled:Telegram] Enqueuing MTProto requests (PRIMARY path)…');

    const db = getDb();
    const channelList = Object.keys(TELEGRAM_SOURCES);

    let enqueued = 0;
    let skipped = 0;

    try {
      for (const channel of channelList) {
        const sourceConfig = TELEGRAM_SOURCES[channel];
        const tier = tierToNumber(sourceConfig?.tier);

        try {
          await requestMtprotoIngestion(channel, tier, 'scheduled_primary');
          enqueued++;
        } catch (error: any) {
          logger.warn(`[Scheduled:Telegram] Failed to enqueue ${channel}: ${error.message}`);
          skipped++;
        }
      }

      logger.info(`[Scheduled:Telegram] Enqueued ${enqueued}/${channelList.length} channels`);

      await db.ref(`ingestion_runs/scheduled/telegram/${new Date().toISOString().split('T')[0]}`).set({
        completedAt: Date.now(),
        category: 'telegram',
        method: 'mtproto_primary',
        channelsEnqueued: enqueued,
        channelsSkipped: skipped,
        totalChannels: channelList.length
      });

      // HEARTBEAT
      await db.ref('system/ingestion/lastRunByCategory/telegram').set({
        timestamp: Date.now(),
        channelsEnqueued: enqueued,
        channelsSkipped: skipped,
        totalChannels: channelList.length,
        method: 'mtproto_primary',
        status: enqueued > 0 ? 'success' : 'rate_limited',
        expectedIntervalHours: 0.25,
        staleAfterMs: 30 * 60 * 1000,
        lastError: null
      });

    } catch (error: any) {
      logger.error('[Scheduled:Telegram] Fatal failure:', error.message);

      await db.ref('system/ingestion/lastRunByCategory/telegram').set({
        timestamp: Date.now(),
        channelsEnqueued: 0,
        status: 'failed',
        expectedIntervalHours: 0.25,
        staleAfterMs: 30 * 60 * 1000,
        lastError: error.message
      });
    }
  }
);
