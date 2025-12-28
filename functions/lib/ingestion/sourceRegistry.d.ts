/**
 * Source Registry Module
 *
 * Manages tiered intelligence sources with reliability ratings.
 * Sources are organized by region and tier (1-4).
 *
 * Tier 1: Strategic Analysis (0.90) - Think tanks, research institutes
 * Tier 2: Quality Journalism (0.75) - Major outlets with editorial standards
 * Tier 3: Institutional Data (0.85) - Government/IO releases, official stats
 * Tier 4: High-Noise OSINT (0.35) - Social media, unverified reports
 */
export type SourceTier = 1 | 2 | 3 | 4;
export type SourceType = 'html' | 'rss' | 'pdf' | 'api';
export type ScrapeFrequency = 'hourly' | 'daily' | 'weekly' | 'monthly';
export interface SourceConfig {
    id: string;
    name: string;
    tier: SourceTier;
    type: SourceType;
    baseUrl?: string;
    paths?: string[];
    rssUrl?: string;
    apiEndpoint?: string;
    scrapeFrequency: ScrapeFrequency;
    enabled: boolean;
    lastScraped?: string;
    lastError?: string;
    metadata?: {
        language?: string;
        requiresAuth?: boolean;
        rateLimit?: number;
        notes?: string;
    };
}
export interface TierConfig {
    label: string;
    reliability: number;
    description: string;
}
export interface GlobalConfig {
    tiers: Record<string, TierConfig>;
    defaultScrapeFrequency: ScrapeFrequency;
    maxAgeHours: Record<string, number>;
}
export interface RegionSources {
    sources: SourceConfig[];
    description?: string;
}
export interface SourceRegistry {
    global: GlobalConfig;
    [region: string]: GlobalConfig | RegionSources;
}
declare const registry: SourceRegistry;
/**
 * Get all sources for a specific region
 */
export declare function getRegionSources(region: string): SourceConfig[];
/**
 * Get all enabled sources for a region plus global sources
 */
export declare function getAllSourcesForRegion(region: string): SourceConfig[];
/**
 * Get a specific source by ID
 */
export declare function getSourceById(sourceId: string): SourceConfig | null;
/**
 * Get tier configuration
 */
export declare function getTierConfig(tier: SourceTier): TierConfig;
/**
 * Get reliability score for a tier
 */
export declare function getTierReliability(tier: SourceTier): number;
/**
 * Get max age in hours before content is considered stale
 */
export declare function getMaxAgeHours(tier: SourceTier): number;
/**
 * Get all available regions
 */
export declare function getAvailableRegions(): string[];
/**
 * Get sources by tier across all regions
 */
export declare function getSourcesByTier(tier: SourceTier): SourceConfig[];
/**
 * Get sources by type (html, rss, api, pdf)
 */
export declare function getSourcesByType(type: SourceType): SourceConfig[];
/**
 * Get sources due for scraping based on frequency
 */
export declare function getSourcesDueForScrape(lastScrapeTimes: Record<string, string>): SourceConfig[];
/**
 * Calculate weighted reliability for multiple sources
 * Used when aggregating intel from multiple sources on same topic
 */
export declare function calculateAggregateReliability(sourceIds: string[]): {
    reliability: number;
    breakdown: Array<{
        source: string;
        tier: number;
        reliability: number;
    }>;
};
/**
 * Get summary statistics for the registry
 */
export declare function getRegistryStats(): {
    totalSources: number;
    enabledSources: number;
    byTier: Record<number, number>;
    byType: Record<string, number>;
    byRegion: Record<string, number>;
};
export { registry as SourceRegistry };
//# sourceMappingURL=sourceRegistry.d.ts.map