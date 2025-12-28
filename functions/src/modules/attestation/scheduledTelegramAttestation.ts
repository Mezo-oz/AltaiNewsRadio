import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';

import { writeTelegramDailyAttestation } from './telegramAttestation';

/**
 * Daily Telegram Attestation
 *
 * Runs AFTER all Telegram ingestion + health checks.
 * Writes one immutable attestation per day proving liveness.
 *
 * Schedule: 08:05 UTC
 */
export const scheduledTelegramAttestation = onSchedule(
  {
    schedule: '5 8 * * *',
    timeZone: 'UTC',
    memory: '256MiB',
    timeoutSeconds: 60
  },
  async () => {
    logger.info('[Attestation:Telegram] Daily attestation starting…');

    try {
      await writeTelegramDailyAttestation();
      logger.info('[Attestation:Telegram] Daily attestation complete');
    } catch (error: any) {
      logger.error('[Attestation:Telegram] FAILED', {
        message: error.message,
        stack: error.stack
      });
    }
  }
);
