/**
 * Multi-Provider Artifact Retrieval
 * 
 * Routes retrieval tasks to the correct provider per artifact type.
 * Provider selection is DETERMINISTIC and CODE-DEFINED — never LLM-driven.
 * 
 * PROVIDER CLASSES (8 total):
 * - DirectDataProvider (Tier A): Oil, gas, FX, commodities, shipping
 * - GovernmentFeedProvider (Tier A): Sanctions, trade data, economic indicators
 * - ISWProvider (Tier A): Authoritative battlefield analysis
 * - HumanitarianProvider (Tier A): UNHCR, IOM, OCHA data
 * - ExaProvider (Tier B): Semantic search for precedents, treaties
 * - NewsProvider (Tier B): Reuters, AP, FT for rhetoric, events
 * - ValyuProvider (Tier C): Optional, context-only, never quantitative
 * - LLMFallbackProvider (Tier D): Last resort, general_context only
 * 
 * NO GENERIC WEB SEARCH FALLBACK (NO BING).
 * If all providers fail → artifact = UNRETRIEVABLE → surfaced in missingData.
 * 
 * @module narrative/multi-provider-retrieval
 * @version 2.0
 */

// Types
export type {
  RetrievalProvider,
  ProviderResult,
  ProviderPriority,
  ProviderRoutingMap,
  RouterResult,
  BatchRouterResult,
  ArtifactEnvelopeType,
  MissingArtifactType,
  SourceTierType,
  GlobalFullSetArtifactTypeEnum,
  RetrievalTask,
  MarketContext
} from './types';

// Configuration
export {
  PROVIDER_MAP,
  VALYU_ALLOWED_ARTIFACTS,
  VALYU_FORBIDDEN_ARTIFACTS,
  VALYU_RATE_LIMIT_HOURLY,
  VALYU_RATE_LIMIT_DAILY,
  geminiApiKey,
  exaApiKey,
  valyuApiKey,
  newsApiKey
} from './config';

// Providers
export {
  DirectDataProvider,
  GovernmentFeedProvider,
  ISWProvider,
  HumanitarianProvider,
  ExaProvider,
  NewsProvider,
  ValyuProvider,
  LLMFallbackProvider,
  isValyuEnabled,
  logValyuUsage
} from './providers';

// Router
export {
  PROVIDERS,
  routeToProvider,
  executeAllTasksWithRouting
} from './router';

// Storage
export {
  storeArtifact,
  getCachedArtifact,
  logProviderAttempt
} from './storage';
