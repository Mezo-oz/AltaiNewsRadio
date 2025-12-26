import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger, getDb } from "../context";

import {
  ingestFromRSS,
  ingestFromList,
  ingestFromTelegram
} from "../runners";

import { TELEGRAM_CHANNELS } from "../sources/telegramRegistry";

import { getTelegramSourceConfig } from "../sources/telegramRegistry";
import { requestMtprotoIngestion } from "../mtproto";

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
 * Telegram Channels - MTProto PRIMARY
 * 
 * This scheduler enqueues MTProto requests for ALL registered channels.
 * MTProto is the PRIMARY ingestion path.
 * Web scraping is NOT used as the primary path.
 */
export const scheduledTelegramIngestion = onSchedule(
  { schedule: '*/15 * * * *', timeZone: 'UTC', memory: '512MiB', timeoutSeconds: 120 },
  async () => {
    logger.info('[Scheduled:Telegram] Enqueuing MTProto requests for all channels (PRIMARY path)...');
    
    const db = getDb();
    const channelList = Object.keys(TELEGRAM_CHANNELS);
    let enqueued = 0;
    let skipped = 0;
    
    try {
      for (const channel of channelList) {
        const sourceConfig = getTelegramSourceConfig(channel);
        const tier = tierToNumber(sourceConfig?.tier);
        
        try {
          await requestMtprotoIngestion(channel, tier, 'scheduled_primary');
          enqueued++;
        } catch (error: any) {
          logger.warn(`[Scheduled:Telegram] Failed to enqueue ${channel}: ${error.message}`);
          skipped++;
        }
      }
      
      logger.info(`[Scheduled:Telegram] Enqueued ${enqueued} channels, skipped ${skipped} (rate limited)`);
      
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
      logger.error('[Scheduled:Telegram] Failed:', error.message);
      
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