// sources/telegramRegistry.ts

export type SourceTier = 'tier1' | 'tier2' | 'tier3';
export type SourceBias = 'pro-west' | 'pro-russia' | 'neutral' | 'unknown';

export interface TelegramSourceConfig {
  description?: string;
  weight: number;
  tier: SourceTier;
  bias: SourceBias;
}

// NOTE:
// Unified Telegram ingestion is intentionally DISABLED.
// Telegram ingestion is handled via telegram-primary (MTProto relay).
// These registries are placeholders and must not be used unless populated.
export const TELEGRAM_SOURCES: Record<string, TelegramSourceConfig> = {};

export const TELEGRAM_CHANNELS: Record<
  string,
  {
    name: string;
    region: string;
    reliability: number;
    tier?: SourceTier;
    bias?: SourceBias;
  }
> = {};

/**
 * Call this ONLY inside unified Telegram schedulers / runners.
 * This prevents silent no-op ingestion while keeping deploys safe.
 */
export function assertTelegramRegistryEnabled(): void {
  if (Object.keys(TELEGRAM_SOURCES).length === 0) {
    throw new Error(
      '[FATAL] Unified Telegram ingestion is disabled. ' +
      'Telegram ingestion is handled via telegram-primary.'
    );
  }
}

export function getTelegramSourceConfig(
  channel: string
): TelegramSourceConfig | undefined {
  return TELEGRAM_SOURCES[channel];
}
