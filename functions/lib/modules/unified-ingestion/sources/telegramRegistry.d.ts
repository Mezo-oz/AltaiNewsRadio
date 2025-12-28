export type SourceTier = 'tier1' | 'tier2' | 'tier3';
export type SourceBias = 'pro-west' | 'pro-russia' | 'neutral' | 'unknown';
export interface TelegramSourceConfig {
    description?: string;
    weight: number;
    tier: SourceTier;
    bias: SourceBias;
}
export declare const TELEGRAM_SOURCES: Record<string, TelegramSourceConfig>;
export declare const TELEGRAM_CHANNELS: Record<string, {
    name: string;
    region: string;
    reliability: number;
    tier?: SourceTier;
    bias?: SourceBias;
}>;
/**
 * Call this ONLY inside unified Telegram schedulers / runners.
 * This prevents silent no-op ingestion while keeping deploys safe.
 */
export declare function assertTelegramRegistryEnabled(): void;
export declare function getTelegramSourceConfig(channel: string): TelegramSourceConfig | undefined;
//# sourceMappingURL=telegramRegistry.d.ts.map