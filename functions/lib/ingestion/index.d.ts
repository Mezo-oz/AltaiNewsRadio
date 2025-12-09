/**
 * Ingestion Module Index
 *
 * Exports source registry, intel classifier, and HTTP endpoints.
 */
export { getRegionSources, getAllSourcesForRegion, getSourceById, getTierConfig, getTierReliability, getMaxAgeHours, getAvailableRegions, getSourcesByTier, getSourcesByType, getSourcesDueForScrape, calculateAggregateReliability, getRegistryStats, SourceRegistry, type SourceConfig, type SourceTier, type SourceType, type ScrapeFrequency } from './sourceRegistry';
export { classifyArticle, createIntelPacket, storeIntelPacket, storeIntelPacketsBatch, getRecentIntel, getIntelByEntity, getUrgentIntel, cleanupExpiredIntel, getIntelSummaryForRegion, type RawArticle, type IntelPacket, type IntelType, type ClassificationResult } from './classifyIntel';
export { getSourceRegistry, classifyAndStoreIntel, classifyAndStoreBatch, getIntel, getUrgentIntelEndpoint, getIntelSummary, cleanupIntel, calculateReliability } from './endpoints';
//# sourceMappingURL=index.d.ts.map