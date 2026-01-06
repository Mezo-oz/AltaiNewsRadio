/**
 * TELEGRAM SOURCE REGISTRY - VERIFIED IDENTIFIERS
 *
 * CRITICAL: Each entry MUST have a valid Telegram identifier.
 *
 * Rules:
 * - telegramUsername: The EXACT Telegram channel username (without @)
 * - telegramId: Numeric channel ID (preferred, more stable)
 * - Object key: Internal reference only, NEVER used for fetching
 *
 * MTProto will fetch using: telegramId ?? telegramUsername
 *
 * Tiers:
 *   1 = High-signal, reliable, weight 1.2-1.3
 *   2 = High-volume, bias flagged, weight 0.8-1.0
 *   3 = State/official signaling, weight 0.6-0.7
 *
 * @version 3.0 - Explicit telegramUsername/telegramId separation
 */
export type SourceBias = 'independent' | 'independent_osint' | 'western_public' | 'russian_milblog' | 'ukrainian_official' | 'russian_official' | 'state_media' | 'nationalist' | 'aggregator' | 'tabloid' | 'unknown';
export type SourceTier = 1 | 2 | 3;
export interface TelegramSourceConfig {
    /**
     * REQUIRED: Exact Telegram username (without @)
     * This is what MTProto uses to fetch if telegramId not set.
     */
    telegramUsername: string;
    /**
     * PREFERRED: Numeric channel ID (-100...)
     * More stable than username. Used for fetching if available.
     */
    telegramId?: number;
    tier: SourceTier;
    bias: SourceBias;
    languages: string[];
    description?: string;
    bypassQuarantine: boolean;
    weight: number;
    region?: string;
}
/**
 * Get the MTProto fetch target for a source config
 * Prefers telegramId, falls back to telegramUsername
 */
export declare function getTelegramTarget(config: TelegramSourceConfig): string | number;
/**
 * VERIFIED TELEGRAM SOURCES
 *
 * Each telegramUsername has been verified to exist on Telegram.
 * Object keys are INTERNAL ONLY and must NEVER be sent to MTProto.
 */
export declare const TELEGRAM_SOURCES: Record<string, TelegramSourceConfig>;
/**
 * Get source config by internal key OR by telegramUsername
 */
export declare function getTelegramSourceConfig(keyOrUsername: string): TelegramSourceConfig | null;
/**
 * Get all Telegram usernames for MTProto fetching
 */
export declare function getAllTelegramUsernames(): string[];
/**
 * Check if a username is in our registry
 */
export declare function isRegisteredChannel(username: string): boolean;
/**
 * Get source tier
 */
export declare function getSourceTier(username: string): SourceTier | null;
/**
 * Get source weight
 */
export declare function getSourceWeight(username: string): number;
/**
 * Check if should bypass quarantine
 */
export declare function shouldBypassQuarantine(username: string): boolean;
/**
 * Get sources by tier (returns telegramUsernames)
 */
export declare function getSourcesByTier(tier: SourceTier): string[];
/**
 * Get tier 1 sources
 */
export declare function getTier1Sources(): string[];
/**
 * Get bias label for display
 */
export declare function getBiasLabel(username: string): string | null;
/**
 * Check if sources include at least one Tier 1
 */
export declare function hasTier1Source(sources: string[]): boolean;
/**
 * Get bias distribution from a list of sources
 */
export declare function getBiasDistribution(sources: string[]): Record<SourceBias, number>;
/**
 * Check if claim is corroborated across bias lines
 */
export declare function checkCrossBiasCorroboration(sources: string[]): {
    corroborated: boolean;
    opposingBiases: string[];
    biasGroups: number;
};
/**
 * Calculate weighted evidence score from sources
 */
export declare function calculateWeightedScore(sources: string[]): {
    totalWeight: number;
    tierContributions: Record<SourceTier, number>;
    cappedScore: number;
};
//# sourceMappingURL=telegram-sources.d.ts.map