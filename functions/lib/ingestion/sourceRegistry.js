"use strict";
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
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.SourceRegistry = void 0;
exports.getRegionSources = getRegionSources;
exports.getAllSourcesForRegion = getAllSourcesForRegion;
exports.getSourceById = getSourceById;
exports.getTierConfig = getTierConfig;
exports.getTierReliability = getTierReliability;
exports.getMaxAgeHours = getMaxAgeHours;
exports.getAvailableRegions = getAvailableRegions;
exports.getSourcesByTier = getSourcesByTier;
exports.getSourcesByType = getSourcesByType;
exports.getSourcesDueForScrape = getSourcesDueForScrape;
exports.calculateAggregateReliability = calculateAggregateReliability;
exports.getRegistryStats = getRegistryStats;
const registryJson = __importStar(require("../data/_meta/sourceRegistry.json"));
// ============================================================================
// REGISTRY ACCESS
// ============================================================================
// Type assertion for the imported JSON
const registry = registryJson;
exports.SourceRegistry = registry;
/**
 * Get all sources for a specific region
 */
function getRegionSources(region) {
    const regionData = registry[region.toLowerCase()];
    if (!regionData || !('sources' in regionData)) {
        return [];
    }
    return regionData.sources.filter(s => s.enabled);
}
/**
 * Get all enabled sources for a region plus global sources
 */
function getAllSourcesForRegion(region) {
    const regionSources = getRegionSources(region);
    const globalSources = getRegionSources('_global_sources');
    return [...regionSources, ...globalSources];
}
/**
 * Get a specific source by ID
 */
function getSourceById(sourceId) {
    for (const key of Object.keys(registry)) {
        if (key === 'global')
            continue;
        const regionData = registry[key];
        if ('sources' in regionData) {
            const source = regionData.sources.find(s => s.id === sourceId);
            if (source)
                return source;
        }
    }
    return null;
}
/**
 * Get tier configuration
 */
function getTierConfig(tier) {
    return registry.global.tiers[String(tier)];
}
/**
 * Get reliability score for a tier
 */
function getTierReliability(tier) {
    var _a;
    const config = getTierConfig(tier);
    return (_a = config === null || config === void 0 ? void 0 : config.reliability) !== null && _a !== void 0 ? _a : 0.5;
}
/**
 * Get max age in hours before content is considered stale
 */
function getMaxAgeHours(tier) {
    var _a;
    return (_a = registry.global.maxAgeHours[String(tier)]) !== null && _a !== void 0 ? _a : 168;
}
/**
 * Get all available regions
 */
function getAvailableRegions() {
    return Object.keys(registry).filter(k => k !== 'global' && k !== '_global_sources' && 'sources' in registry[k]);
}
/**
 * Get sources by tier across all regions
 */
function getSourcesByTier(tier) {
    const sources = [];
    for (const key of Object.keys(registry)) {
        if (key === 'global')
            continue;
        const regionData = registry[key];
        if ('sources' in regionData) {
            const tierSources = regionData.sources.filter(s => s.tier === tier && s.enabled);
            sources.push(...tierSources);
        }
    }
    return sources;
}
/**
 * Get sources by type (html, rss, api, pdf)
 */
function getSourcesByType(type) {
    const sources = [];
    for (const key of Object.keys(registry)) {
        if (key === 'global')
            continue;
        const regionData = registry[key];
        if ('sources' in regionData) {
            const typeSources = regionData.sources.filter(s => s.type === type && s.enabled);
            sources.push(...typeSources);
        }
    }
    return sources;
}
/**
 * Get sources due for scraping based on frequency
 */
function getSourcesDueForScrape(lastScrapeTimes) {
    const now = Date.now();
    const dueSources = [];
    const frequencyMs = {
        'hourly': 60 * 60 * 1000,
        'daily': 24 * 60 * 60 * 1000,
        'weekly': 7 * 24 * 60 * 60 * 1000,
        'monthly': 30 * 24 * 60 * 60 * 1000
    };
    for (const key of Object.keys(registry)) {
        if (key === 'global')
            continue;
        const regionData = registry[key];
        if ('sources' in regionData) {
            for (const source of regionData.sources) {
                if (!source.enabled)
                    continue;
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
function calculateAggregateReliability(sourceIds) {
    const breakdown = [];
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
function getRegistryStats() {
    const stats = {
        totalSources: 0,
        enabledSources: 0,
        byTier: { 1: 0, 2: 0, 3: 0, 4: 0 },
        byType: {},
        byRegion: {}
    };
    for (const key of Object.keys(registry)) {
        if (key === 'global')
            continue;
        const regionData = registry[key];
        if ('sources' in regionData) {
            const sources = regionData.sources;
            stats.totalSources += sources.length;
            for (const source of sources) {
                if (source.enabled)
                    stats.enabledSources++;
                stats.byTier[source.tier] = (stats.byTier[source.tier] || 0) + 1;
                stats.byType[source.type] = (stats.byType[source.type] || 0) + 1;
            }
            stats.byRegion[key] = sources.length;
        }
    }
    return stats;
}
//# sourceMappingURL=sourceRegistry.js.map