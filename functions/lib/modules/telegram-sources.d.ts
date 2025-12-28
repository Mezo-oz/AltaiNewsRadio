/**
 * TELEGRAM SOURCE REGISTRY
 *
 * Tiered trust system with explicit bias labeling.
 * This is NOT about neutrality - it's about transparency.
 *
 * Tiers:
 *   1 = High-signal, reliable, bypass quarantine, weight 1.2-1.3
 *   2 = High-volume, bias flagged, bypass quarantine, weight 0.8-1.0
 *   3 = State/official signaling, bypass quarantine, weight 0.6-0.7
 *
 * Rules:
 *   - Tier 1 can anchor assessments
 *   - Tier 2 can support assessments (requires corroboration)
 *   - Tier 3 can inform claims only, never conclusions
 *
 * Weight caps in assessments:
 *   - Tier 1 max contribution: ~50%
 *   - Tier 2 max contribution: ~35%
 *   - Tier 3 max contribution: ~15%
 */
export type SourceBias = 'independent' | 'independent_osint' | 'western_public' | 'russian_milblog' | 'ukrainian_official' | 'russian_official' | 'state_media' | 'nationalist' | 'aggregator' | 'tabloid' | 'unknown';
export type SourceTier = 1 | 2 | 3;
export interface TelegramSourceConfig {
    tier: SourceTier;
    bias: SourceBias;
    languages: string[];
    description?: string;
    /** Skip letter-ratio check entirely */
    bypassQuarantine: boolean;
    /** Weight multiplier for evidence scoring */
    weight: number;
}
export declare const TELEGRAM_SOURCES: Record<string, TelegramSourceConfig>;
/**
 * Get source config by channel name (handles variations)
 */
export declare function getTelegramSourceConfig(channelName: string): TelegramSourceConfig | null;
/**
 * Check if a channel should bypass quarantine
 */
export declare function shouldBypassQuarantine(channelName: string): boolean;
/**
 * Get evidence weight for a source
 */
export declare function getSourceWeight(channelName: string): number;
/**
 * Get source tier
 */
export declare function getSourceTier(channelName: string): SourceTier | null;
/**
 * Get bias label for display
 */
export declare function getBiasLabel(channelName: string): string | null;
/**
 * Get all sources by tier
 */
export declare function getSourcesByTier(tier: SourceTier): string[];
/**
 * Get tier 1 sources (for assessment anchoring)
 */
export declare function getTier1Sources(): string[];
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
 * (e.g., both Rybar AND DeepStateUA report same thing)
 */
export declare function checkCrossBiasCorroboration(sources: string[]): {
    corroborated: boolean;
    opposingBiases: string[];
    biasGroups: number;
};
/**
 * Calculate weighted evidence score from sources
 * Respects tier contribution caps
 */
export declare function calculateWeightedScore(sources: string[]): {
    totalWeight: number;
    tierContributions: Record<SourceTier, number>;
    cappedScore: number;
};
/**
 * Get all registered channel names
 */
export declare function getAllChannelNames(): string[];
/**
 * Check if a channel is registered
 */
export declare function isRegisteredChannel(channelName: string): boolean;
//# sourceMappingURL=telegram-sources.d.ts.map