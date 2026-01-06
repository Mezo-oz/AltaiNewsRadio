import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger, getDb, sleep } from "../context";
// V1 DISABLED: Non-authoritative Telegram attestation writer
// import { writeTelegramDailyAttestation } from "../../attestation/telegramAttestation";

import {
  ingestFromRSS,
  ingestFromList,
  ingestFromTelegram
} from "../runners";

import { ingestMtprotoSnapshots } from "../mtproto";

// NOTE:
// Telegram ingestion is handled via telegram-primary (MTProto relay).
// Unified Telegram ingestion is intentionally disabled.

/**
 * Scheduled MTProto snapshot processing - CANONICAL INGESTION
 * 
 * This is the PRIMARY ingestion executor for Telegram.
 * Runs every 10 minutes to:
 * 1. Expire stale requests (>30 min pending)
 * 2. Ingest completed snapshots from Pi
 * 
 * MTProto is PRIMARY - Pi fetches based on scheduled requests.
 */
export const scheduledMtprotoIngestion = onSchedule(
  { schedule: '*/10 * * * *', timeZone: 'UTC', memory: '1GiB', timeoutSeconds: 180 },
  async () => {
    logger.info('[Scheduled:MTProto] Processing snapshots (PRIMARY ingestion path)...');
    
    try {
      const { ingested, errors, expired, curated } = await ingestMtprotoSnapshots();
      
      logger.info(`[Scheduled:MTProto] Complete: ${ingested} articles (${curated} curated), ${expired} expired requests`);
      
      const db = getDb();
      await db.ref('system/ingestion/lastRunByCategory/telegram_mtproto').set({
        timestamp: Date.now(),
        articlesIngested: ingested,
        curatedIngested: curated,
        errors,
        expiredRequests: expired,
        method: 'mtproto_primary',
        status: errors === 0 ? 'success' : 'partial',
        expectedIntervalHours: 0.17,
        staleAfterMs: 20 * 60 * 1000
      });
      // V1 DISABLED: Non-authoritative attestation writer
      // await writeTelegramDailyAttestation();
    } catch (error: any) {
      logger.error('[Scheduled:MTProto] Failed:', error.message);
      
      const db = getDb();
      await db.ref('system/ingestion/lastRunByCategory/telegram_mtproto').set({
        timestamp: Date.now(),
        articlesIngested: 0,
        status: 'failed',
        lastError: error.message
      });
    }
  }
);