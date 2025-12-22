/**
 * Discord Alerts for Cloud Functions
 * 
 * Add this file to functions/src/modules/discord-alerts.ts
 * Then import and use in unified-ingestion.ts
 */

import { logger } from 'firebase-functions';

// Get webhook from environment
const DISCORD_WEBHOOK = process.env.DISCORD_WEBHOOK_INGESTION || '';

/**
 * Post alert to Discord
 */
export async function postDiscordAlert(
  title: string, 
  message: string, 
  color: number = 0xFF0000  // Red by default
): Promise<void> {
  if (!DISCORD_WEBHOOK) {
    logger.debug('[Discord] No webhook configured, skipping alert');
    return;
  }

  try {
    const response = await fetch(DISCORD_WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        embeds: [{
          title,
          description: message.slice(0, 4000),  // Discord limit
          color,
          timestamp: new Date().toISOString(),
          footer: { text: 'ALTAI Cloud Alert' }
        }]
      })
    });

    if (!response.ok) {
      logger.warn('[Discord] Alert failed:', response.status);
    }
  } catch (error: any) {
    logger.error('[Discord] Alert error:', error.message);
  }
}

/**
 * Alert colors
 */
export const AlertColor = {
  RED: 0xFF0000,      // Critical/Error
  ORANGE: 0xFF8C00,   // Warning
  GREEN: 0x00FF00,    // Success
  BLUE: 0x0099FF,     // Info
};

/**
 * Pre-formatted alert helpers
 */
export async function alertCritical(title: string, details: object): Promise<void> {
  await postDiscordAlert(
    `🚨 ${title}`,
    '```json\n' + JSON.stringify(details, null, 2).slice(0, 3500) + '\n```',
    AlertColor.RED
  );
}

export async function alertWarning(title: string, details: object): Promise<void> {
  await postDiscordAlert(
    `⚠️ ${title}`,
    '```json\n' + JSON.stringify(details, null, 2).slice(0, 3500) + '\n```',
    AlertColor.ORANGE
  );
}

export async function alertSuccess(title: string, message: string): Promise<void> {
  await postDiscordAlert(`✅ ${title}`, message, AlertColor.GREEN);
}