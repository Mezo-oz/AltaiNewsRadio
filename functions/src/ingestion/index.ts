/**
 * Ingestion Module Index
 * 
 * Exports source registry, intel classifier, and HTTP endpoints.
 */

// Source Registry
export {
  getRegionSources,
  getAllSourcesForRegion,
  getSourceById,
  getTierConfig,
  getTierReliability,
  getMaxAgeHours,
  getAvailableRegions,
  getSourcesByTier,
  getSourcesByType,
  getSourcesDueForScrape,
  calculateAggregateReliability,
  getRegistryStats,
  SourceRegistry,
  type SourceConfig,
  type SourceTier,
  type SourceType,
  type ScrapeFrequency
} from './sourceRegistry';

// Intel Classifier
export {
  classifyArticle,
  createIntelPacket,
  storeIntelPacket,
  storeIntelPacketsBatch,
  getRecentIntel,
  getIntelByEntity,
  getUrgentIntel,
  cleanupExpiredIntel,
  getIntelSummaryForRegion,
  type RawArticle,
  type IntelPacket,
  type IntelType,
  type ClassificationResult
} from './classifyIntel';

// HTTP Endpoints
export {
  getSourceRegistry,
  classifyAndStoreIntel,
  classifyAndStoreBatch,
  getIntel,
  getUrgentIntelEndpoint,
  getIntelSummary,
  cleanupIntel,
  calculateReliability
} from './endpoints';