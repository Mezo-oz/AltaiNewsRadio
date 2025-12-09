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

import * as registryJson from '../data/_meta/sourceRegistry.json';

// ============================================================================
// TYPES
// ============================================================================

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
  lastScraped?: string;      // ISO timestamp
  lastError?: string;        // Last error message if any
  metadata?: {
    language?: string;
    requiresAuth?: boolean;
    rateLimit?: number;      // requests per minute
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

// ============================================================================
// REGISTRY ACCESS
// ============================================================================

// Type assertion for the imported JSON
const registry = registryJson as unknown as SourceRegistry;

/**
 * Get all sources for a specific region
 */
export function getRegionSources(region: string): SourceConfig[] {
  const regionData = registry[region.toLowerCase()];
  if (!regionData || !('sources' in regionData)) {
    return [];
  }
  return (regionData as RegionSources).sources.filter(s => s.enabled);
}

/**
 * Get all enabled sources for a region plus global sources
 */
export function getAllSourcesForRegion(region: string): SourceConfig[] {
  const regionSources = getRegionSources(region);
  const globalSources = getRegionSources('_global_sources');
  return [...regionSources, ...globalSources];
}

/**
 * Get a specific source by ID
 */
export function getSourceById(sourceId: string): SourceConfig | null {
  for (const key of Object.keys(registry)) {
    if (key === 'global') continue;
    const regionData = registry[key];
    if ('sources' in regionData) {
      const source = (regionData as RegionSources).sources.find(s => s.id === sourceId);
      if (source) return source;
    }
  }
  return null;
}

/**
 * Get tier configuration
 */
export function getTierConfig(tier: SourceTier): TierConfig {
  return registry.global.tiers[String(tier)];
}

/**
 * Get reliability score for a tier
 */
export function getTierReliability(tier: SourceTier): number {
  const config = getTierConfig(tier);
  return config?.reliability ?? 0.5;
}

/**
 * Get max age in hours before content is considered stale
 */
export function getMaxAgeHours(tier: SourceTier): number {
  return registry.global.maxAgeHours[String(tier)] ?? 168;
}

/**
 * Get all available regions
 */
export function getAvailableRegions(): string[] {
  return Object.keys(registry).filter(k => 
    k !== 'global' && k !== '_global_sources' && 'sources' in registry[k]
  );
}

/**
 * Get sources by tier across all regions
 */
export function getSourcesByTier(tier: SourceTier): SourceConfig[] {
  const sources: SourceConfig[] = [];
  for (const key of Object.keys(registry)) {
    if (key === 'global') continue;
    const regionData = registry[key];
    if ('sources' in regionData) {
      const tierSources = (regionData as RegionSources).sources.filter(
        s => s.tier === tier && s.enabled
      );
      sources.push(...tierSources);
    }
  }
  return sources;
}

/**
 * Get sources by type (html, rss, api, pdf)
 */
export function getSourcesByType(type: SourceType): SourceConfig[] {
  const sources: SourceConfig[] = [];
  for (const key of Object.keys(registry)) {
    if (key === 'global') continue;
    const regionData = registry[key];
    if ('sources' in regionData) {
      const typeSources = (regionData as RegionSources).sources.filter(
        s => s.type === type && s.enabled
      );
      sources.push(...typeSources);
    }
  }
  return sources;
}

/**
 * Get sources due for scraping based on frequency
 */
export function getSourcesDueForScrape(
  lastScrapeTimes: Record<string, string>
): SourceConfig[] {
  const now = Date.now();
  const dueSources: SourceConfig[] = [];
  
  const frequencyMs: Record<ScrapeFrequency, number> = {
    'hourly': 60 * 60 * 1000,
    'daily': 24 * 60 * 60 * 1000,
    'weekly': 7 * 24 * 60 * 60 * 1000,
    'monthly': 30 * 24 * 60 * 60 * 1000
  };
  
  for (const key of Object.keys(registry)) {
    if (key === 'global') continue;
    const regionData = registry[key];
    if ('sources' in regionData) {
      for (const source of (regionData as RegionSources).sources) {
        if (!source.enabled) continue;
        
        const lastScrape = lastScrapeTimes[source.id];
        const lastScrapeTime = lastScrape ? new Date(lastScrape).getTime() : 0;
        const interval = frequencyMs[source.scrapeFrequency];
        
        if (now - lastScrapeTime >= interval) {
          dueSources.push(source);
        }
      }
    }
  }
  
  return dueSources;
}

/**
 * Calculate weighted reliability for multiple sources
 * Used when aggregating intel from multiple sources on same topic
 */
export function calculateAggregateReliability(
  sourceIds: string[]
): { reliability: number; breakdown: Array<{ source: string; tier: number; reliability: number }> } {
  const breakdown: Array<{ source: string; tier: number; reliability: number }> = [];
  
  for (const id of sourceIds) {
    const source = getSourceById(id);
    if (source) {
      breakdown.push({
        source: source.name,
        tier: source.tier,
        reliability: getTierReliability(source.tier)
      });
    }
  }
  
  if (breakdown.length === 0) {
    return { reliability: 0.5, breakdown: [] };
  }
  
  // Weighted average with diminishing returns for corroboration
  // First source: full weight, additional sources add less
  let totalReliability = 0;
  let weight = 1.0;
  const sortedSources = breakdown.sort((a, b) => b.reliability - a.reliability);
  
  for (const src of sortedSources) {
    totalReliability += src.reliability * weight;
    weight *= 0.5; // Diminishing returns
  }
  
  // Normalize and cap at 0.95
  const reliability = Math.min(0.95, totalReliability / (2 - Math.pow(0.5, sortedSources.length)));
  
  return { reliability, breakdown };
}

/**
 * Get summary statistics for the registry
 */
export function getRegistryStats(): {
  totalSources: number;
  enabledSources: number;
  byTier: Record<number, number>;
  byType: Record<string, number>;
  byRegion: Record<string, number>;
} {
  const stats = {
    totalSources: 0,
    enabledSources: 0,
    byTier: { 1: 0, 2: 0, 3: 0, 4: 0 } as Record<number, number>,
    byType: {} as Record<string, number>,
    byRegion: {} as Record<string, number>
  };
  
  for (const key of Object.keys(registry)) {
    if (key === 'global') continue;
    const regionData = registry[key];
    if ('sources' in regionData) {
      const sources = (regionData as RegionSources).sources;
      stats.totalSources += sources.length;
      
      for (const source of sources) {
        if (source.enabled) stats.enabledSources++;
        stats.byTier[source.tier] = (stats.byTier[source.tier] || 0) + 1;
        stats.byType[source.type] = (stats.byType[source.type] || 0) + 1;
      }
      
      stats.byRegion[key] = sources.length;
    }
  }
  
  return stats;
}

// ============================================================================
// EXPORTS
// ============================================================================

export { registry as SourceRegistry };