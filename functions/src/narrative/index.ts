/**
 * NARRATIVE LAYER — Global Full Set
 * 
 * Complete module exports for the Contextual Narrative & Artifact Retrieval Layer.
 * 
 * FEATURES:
 * - 30 event classes for market classification
 * - 30 typed artifact schemas with universal envelope
 * - 28 query templates for fact retrieval
 * - 8 provider classes (NO BING)
 * - RTDB-backed rate limiting for Valyu
 * - Hard runtime assertions for provider routing
 * - UI transparency badges for LLM fallback
 * - TTL-based freshness checking
 * - Forbidden language validation
 * - Red flag safeguards
 * 
 * USAGE:
 * This is the narrative module entry point.
 * Import from: functions/src/narrative/index.ts
 * 
 * For Firebase functions entry point, see: functions/src/index.ts
 * 
 * @version 2.1
 */

// ═══════════════════════════════════════════════════════════════════════════════
// EVENT CLASSIFICATION
// ═══════════════════════════════════════════════════════════════════════════════

export {
  classifyMarketEvent,
  mapEpistemicToNarrativeClass
} from './event-classifier';

export type {
  NarrativeEventClass,
  ClassificationResult
} from './event-classifier';

// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT SCHEMAS (Global Full Set)
// ═══════════════════════════════════════════════════════════════════════════════

export {
  // Core enums
  ArtifactScope,
  SourceProvider,
  SourceTier,
  ExtractionMethod,
  KnowledgeState,
  
  // UI Badge (for transparency indicators)
  UIBadge,
  
  // Envelope schemas
  ArtifactEnvelope,
  SourceMetadata,
  ExtractionMetadata,
  MissingArtifact,
  
  // Global macro artifacts
  OilPricesArtifact,
  GasPricesEuropeArtifact,
  CommodityPricesArtifact,
  FxRatesArtifact,
  ShippingRatesArtifact,
  GlobalRiskEventsTimelineArtifact,
  
  // Sanctions / trade artifacts
  SanctionsPolicyUpdateArtifact,
  TradeFlowSnapshotArtifact,
  EconomicPressureIndicatorsArtifact,
  
  // Diplomacy artifacts
  PeaceProcessStatusArtifact,
  MediatorActivityArtifact,
  OfficialStatementsArtifact,
  TreatyTextReferenceArtifact,
  DiplomaticEventsTimelineArtifact,
  
  // Conflict / military artifacts
  BattlefieldTrendSummaryArtifact,
  FrontlineSnapshotArtifact,
  ForceGenerationSignalsArtifact,
  WeaponsTransferStatusArtifact,
  StrikeCampaignSummaryArtifact,
  
  // Domestic stability artifacts
  DomesticUnrestSignalsArtifact,
  EliteFractureSignalsArtifact,
  ElectionCalendarArtifact,
  LegislativeActionsArtifact,
  
  // Humanitarian artifacts
  RefugeeFlowSnapshotArtifact,
  HumanitarianAccessStatusArtifact,
  CivilianHarmReportsSummaryArtifact,
  
  // Comparative / precedent artifacts
  HistoricalPrecedentSummaryArtifact,
  AnalogTimelineStatsArtifact,
  BaseRateDataArtifact,
  
  // General context (fallback only)
  GeneralContextArtifact,
  
  // Registry & helpers
  ARTIFACT_SCHEMAS_V2 as ARTIFACT_SCHEMAS,
  GlobalFullSetArtifactType,
  validateArtifactV2 as validateArtifact,
  isArtifactStaleV2 as isArtifactStale,
  getArtifactKey,
  createBlankEnvelope
} from './artifact-schemas';

export type {
  ArtifactScopeType,
  SourceProviderType,
  SourceTierType,
  ExtractionMethodType,
  KnowledgeStateType,
  ArtifactEnvelopeType,
  BaseArtifactType,  // backward-compatible alias
  SourceMetadataType,
  ExtractionMetadataType,
  MissingArtifactType,
  GlobalFullSetArtifactTypeEnum,
  UIBadgeType
} from './artifact-schemas';

// ═══════════════════════════════════════════════════════════════════════════════
// QUERY TEMPLATES
// ═══════════════════════════════════════════════════════════════════════════════

export {
  QUERY_TEMPLATES,
  getQueryTemplate,
  compileQuery,
  getTemplatesForArtifact,
  getRecommendedTemplatesForEventClass
} from './query-templates';

export type {
  QueryTemplate,
  QueryTemplateId,
  QueryTemplateParams
} from './query-templates';

// ═══════════════════════════════════════════════════════════════════════════════
// INFORMATION BLUEPRINTS
// ═══════════════════════════════════════════════════════════════════════════════

export {
  INFORMATION_BLUEPRINTS_V2 as INFORMATION_BLUEPRINTS,
  getBlueprintV2,
  getBlueprint,  // backward-compatible alias
  getRequiredTasks,
  getAllTasks,
  getAllArtifacts,  // backward-compatible alias
  createMarketContext
} from './information-blueprints';

export type {
  RetrievalTask,
  GatedRetrievalQuestion,  // backward-compatible alias
  MarketContext,
  InformationBlueprintV2,
  InformationBlueprint  // backward-compatible alias
} from './information-blueprints';

// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT AVAILABILITY
// ═══════════════════════════════════════════════════════════════════════════════

export {
  checkArtifactAvailabilityV2 as checkArtifactAvailability,
  checkAllArtifactsV2 as checkAllArtifacts,
  checkGlobalBuckets,
  getGlobalArtifact,
  getLatestGlobalArtifact,
  getGlobalArtifactHistory,
  formatMissingDataForNarrative,
  getMarketArtifactsV2 as getMarketArtifacts,
  clearMarketArtifactsV2 as clearMarketArtifacts
} from './artifact-availability';

export type {
  ArtifactAvailabilityResultV2 as ArtifactAvailabilityResult,
  AvailabilityCheckResultV2 as AvailabilityCheckResult
} from './artifact-availability';

// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT RETRIEVER
// ═══════════════════════════════════════════════════════════════════════════════

export {
  executeTask,
  executeAllTasks,
  retrieveArtifacts,  // backward-compatible alias
  storeArtifactV2 as storeArtifact,
  getCachedArtifact,
  getProvider,
  LLMRetrievalProvider,
  ValyuRetrievalProvider,
  ManualDataProvider
} from './artifact-retriever';

export type {
  RetrievalProvider,
  RetrievalConstraints,
  RetrievalResponse,
  SourceDocument,
  TaskResult,
  BatchRetrievalResultV2 as BatchRetrievalResult,
  RetrievalContext  // backward-compatible alias
} from './artifact-retriever';

// ═══════════════════════════════════════════════════════════════════════════════
// RED FLAG GUARDS
// ═══════════════════════════════════════════════════════════════════════════════

export {
  FRESHNESS_LANGUAGE,
  NARRATOR_FACT_GROUNDING_RULES,
  QUERY_FORBIDDEN_WORDS,
  QUERY_TEMPLATE_RULES,
  ARTIFACT_FACTUAL_FIELDS,
  ARTIFACT_CAREFUL_FIELDS,
  ARTIFACT_VALUE_RULES,
  MISSINGDATA_RULES,
  validateQueryNoPrediction,
  validateMissingDataEntry,
  checkRedFlags
} from './red-flag-guards';

export type {
  RedFlagCheckResult
} from './red-flag-guards';

// ═══════════════════════════════════════════════════════════════════════════════
// CRITIC GAP CHECK
// ═══════════════════════════════════════════════════════════════════════════════

export {
  analyzeGapsDeterministic,
  detectContradictions,
  runFullGapCheck,
  getDomainIndicatorMap
} from './critic-gap-check';

export type {
  ArtifactGap,
  ArtifactContradiction,
  MissingIndicatorFamily,
  GapCheckResult
} from './critic-gap-check';

// ═══════════════════════════════════════════════════════════════════════════════
// FORBIDDEN LANGUAGE VALIDATOR
// ═══════════════════════════════════════════════════════════════════════════════

export {
  validateTextField,
  validateNarrative,
  containsForbiddenContent,
  sanitizeText,
  logValidationResult
} from './forbidden-language-validator';

export type {
  ValidationViolation,
  ValidationResult
} from './forbidden-language-validator';

// ═══════════════════════════════════════════════════════════════════════════════
// CONTEXTUAL NARRATOR
// ═══════════════════════════════════════════════════════════════════════════════

export {
  generateContextualNarrative,
  storeNarrative,
  getNarrative
} from './contextual-narrator';

export type {
  NarratorInput,
  ContextualNarrative,
  NarratorResult
} from './contextual-narrator';

// ═══════════════════════════════════════════════════════════════════════════════
// MULTI-PROVIDER RETRIEVAL
// ═══════════════════════════════════════════════════════════════════════════════

export {
  // Provider classes (8 total - NO BING)
  DirectDataProvider,
  GovernmentFeedProvider,
  ISWProvider,
  HumanitarianProvider,
  ExaProvider,
  NewsProvider,
  ValyuProvider,
  LLMFallbackProvider,
  
  // Registry & Map
  PROVIDERS,
  PROVIDER_MAP,
  VALYU_ALLOWED_ARTIFACTS,
  VALYU_FORBIDDEN_ARTIFACTS,
  
  // Valyu controls
  isValyuEnabled,
  logValyuUsage,
  
  // Router
  routeToProvider,
  executeAllTasksWithRouting,
  
  // Cache helpers
  storeArtifact as storeProviderArtifact,
  getCachedArtifact as getCachedProviderArtifact
} from './multi-provider-retrieval';

export type {
  ProviderResult,
  ProviderPriority,
  ProviderRoutingMap,
  RouterResult,
  BatchRouterResult
} from './multi-provider-retrieval';

// Note: RetrievalProvider type is already exported from artifact-retriever
// Use the one from multi-provider-retrieval for the new provider interface

// ═══════════════════════════════════════════════════════════════════════════════
// PIPELINE ORCHESTRATOR
// ═══════════════════════════════════════════════════════════════════════════════

export {
  generateNarrativePipeline,
  generateNarrative,
  generateNarrativesForRegion
} from './generateNarrativePipeline';

export type {
  PipelineInput,
  PipelineResult,
  AuditRecord
} from './generateNarrativePipeline';

// ═══════════════════════════════════════════════════════════════════════════════
// RTDB UTILITIES
// ═══════════════════════════════════════════════════════════════════════════════

export {
  stripUndefinedDeep,
  safeArray,
  safeObject,
  safeString,
  safeNumber,
  buildArtifactEnvelope,
  buildAuditRecord,
  buildTelemetryEntry
} from './rtdb-utils';
