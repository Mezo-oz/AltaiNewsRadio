// sources/telegramRegistry.ts

export type SourceTier = 'tier1' | 'tier2' | 'tier3';
export type SourceBias = 'pro-west' | 'pro-russia' | 'neutral' | 'unknown';

export interface TelegramSourceConfig {
  description?: string;
  weight: number;
  tier: SourceTier;
  bias: SourceBias;
}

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

export function getTelegramSourceConfig(
  channel: string
): TelegramSourceConfig | undefined {
  return TELEGRAM_SOURCES[channel];
}
