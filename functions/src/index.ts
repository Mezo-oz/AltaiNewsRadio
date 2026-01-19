/**
 * MAIN INDEX.TS - Firebase Functions Entry Point
 * 
 * ⚠️  V1 DEPLOY-SAFE VERSION
 * 
 * This file has been trimmed to ONLY export the minimum functions needed
 * for v1 deploy. All other exports are commented out to prevent Firebase
 * from loading the entire dependency graph at cold start.
 * 
 * RE-ENABLE EXPORTS POST-V1 ONCE DEPLOY IS STABLE.
 */

// ============================================================
// HEALTH MODULE (SAFE - lightweight, read-only)
// ============================================================
export {
  getSystemHealth,
  getPipelineAudit,
  recordHeartbeat
} from './modules/health';

// ============================================================
// TELEGRAM PARSE PROXY (thin proxy, no hardening imports)
// ============================================================
export { parseTelegramProxy } from './parse-telegram-proxy';
// ============================================================
// TELEGRAM WEBHOOK (Bot receives forwarded messages)
// ============================================================
export { telegramWebhook } from './telegram-webhook';
// ============================================================
// TELEGRAM POST PARSER (Parses t.me links for map editor)
// ============================================================
export { parsePostHandler } from './parse-post';
// ============================================================
// SCHEDULED MARKER CLEANUP (Daily TTL enforcement)
// ============================================================
export { scheduledMarkerCleanup } from './scheduled-marker-cleanup';

// ============================================================
// TIER-1 REPLAY & OBSERVABILITY MODULE
// Observe-only backtesting, drift monitoring, and evaluation
// ============================================================
export {
  // Scheduled jobs
  aggregateDailyMetrics,
  weeklyEvaluation,
  triggerDailyMetrics,
  testRecordRun,
  // Drift monitoring
  recordAssessmentRun,
  // Evaluation
  runEvaluation,
  // Outcome store
  resolveMarketOutcome,
  getMarketOutcome,
  // Replay engine
  runReplay,
  runReplayBatch,
} from './modules/replay';

// ============================================================
// SCRAPERS MODULE - Daily ISW/Intel Ingestion
// ============================================================
export {
  scheduledMtprotoIngestion
} from './modules/unified-ingestion/schedulers/scheduledMtprotoIngestion';

// ============================================================
// TELEGRAM REQUEST SCHEDULER — CRITICAL FOR MTPROTO INGESTION
// This enqueues requests for Pi to fetch. Without this, MTProto has no work.
// ============================================================
export {
  scheduledTelegramIngestion
} from './modules/unified-ingestion/schedulers/scheduledTelegramIngestion';

// ============================================================
// UNIFIED INGESTION SCHEDULERS — CANONICAL WRITE PATH
// These MUST be exported to ensure deployed functions use current code
// ============================================================
export {
  scheduledWireIngestion,
  scheduledNewsIngestion,
  scheduledAnalysisIngestion
} from './modules/unified-ingestion/schedulers';

// ============================================================
// VALIDATION MODULE - Basic health/ping (SAFE)
// ============================================================
export {
  ping,
  quickHealthCheck
} from './modules/validation';

// ============================================================
// API KEY MANAGEMENT (v1 - lightweight)
// ============================================================
export {
  getNewApiKey,
  rotateApiKey
} from './api/keys/apiKeyEndpoints';

// ============================================================
// STRIPE MODULE - Payment processing (v1)
// Required for API key auto-mint
// ============================================================
export {
  createCheckoutSession,
  stripeWebhook,
  checkSubscription,
  createPortalSession
} from './modules/stripe';

export { getMarketAssessment } from './api/public/getMarketAssessment';

// ═══════════════════════════════════════════════════════════════
// OPS-ONLY ENDPOINTS (Control Plane)
// ═══════════════════════════════════════════════════════════════
export { opsRunAssessments } from './api/ops/opsRunAssessments';

// ═══════════════════════════════════════════════════════════════
// DEEP ASSESSMENT V4 (Two-Phase Architecture)
// ═══════════════════════════════════════════════════════════════
export { deepAssessV4, batchDeepAssessV4 } from './modules/deep-assessment-v4';

// ═══════════════════════════════════════════════════════════════
// PROBE MODE (Lightweight Pre-Assessment Gate)
// ═══════════════════════════════════════════════════════════════
export { probeAssessment } from './modules/probe-mode/endpoint';

// ═══════════════════════════════════════════════════════════════
// PRECURSOR TIER DIAGNOSTIC (No LLM call, safe for testing)
// ═══════════════════════════════════════════════════════════════
export { diagPrecursorTier } from './modules/precursor/diag-precursor-tier';

// ═══════════════════════════════════════════════════════════════
// DATA HYGIENE ENDPOINTS (One-time maintenance tasks)
// ═══════════════════════════════════════════════════════════════
export { 
  hygieneMarketTimestamps,
  hygieneOsintSources,
  runDataHygiene 
} from './modules/precursor/hygiene-endpoint';

// Timestamps / Verification
export { getProofStatusFunction as getProofStatus } from './modules/timestamps';

//skips
export * from "./modules/assessments";


export {
  dailyIngestionSummary,  // Replaces dailyAttestationSummary
  sloFreshnessCheck,
  ingestionStats,
  triggerDailySummary
} from './alerts/dailyIngestionSummary';

// NEW: Bad sink detector
export {
  nonCanonicalSinkDetector,
  checkBadSinks,
  migrationStatus
} from './alerts/nonCanonicalSinkDetector';

// Discord-only bad sink sentinel (scheduled, no HTTP)
export { scheduledBadSinkAlert } from './alerts/discordBadSinkAlert';

export { injectBadSinkTest } from './alerts/nonCanonicalSinkDetector';

// ============================================================
// OSINT INGESTION STATS (Observability endpoint)
// ============================================================
export { getOsintIngestionStats } from './ops/getOsintIngestionStats';

// ============================================================
// EXPIRED MARKET FINALIZATION (Temporal Gate)
// ============================================================
export {
  finalizeExpiredMarketsHttp,
  scheduledFinalizeExpiredMarkets
} from './modules/finalize-expired-markets';

// Re-export core functions
export {
  runV4Assessment,
  inferMarketType,
  extractPrimaryActor,
  inferActorFromRegion,
  inferDominantOutcome,
  clampProbability
} from './modules/deep-assessment-v4';

// Re-export epistemic guardrails
export {
  applyEpistemicGuardrails,
  applyTemporalDecay,
  classifyEventClass,
  computeEpistemicStats,
  evaluateEpistemicGate,
  projectEpistemicProbability,
  EPISTEMIC_PRIORS,
  HIGH_IMPACT_EVENT_CLASSES,
  DECAY_EXPONENT_BY_CLASS,
  NEAR_EXPIRY_THRESHOLD_HOURS
} from './modules/epistemic-guardrails';

// Re-export types
export type {
  EpistemicEventClass,
  EpistemicGateDecision,
  EpistemicPriors,
  EpistemicsBlock,
  TemporalBlock,
  GuardrailsInput,
  GuardrailsOutput,
  TemporalDecayInput,
  TemporalDecayResult,
  InternalMechanismAssessment
} from './modules/epistemic-guardrails';

// Namespace export (recommended)
export * as phase24 from './modules/world-model-proposals/phase-2-4-osint';

// Direct exports
export {
  // Types
  Phase24OsintPacket, Phase24Proposal, Phase24PreparedAction,
  Phase24AutoReviewFlags, Phase24GenerationResult, Phase24WriteResult,
  
  // Constants
  PHASE_24_STORAGE_PATH, PHASE_24_VERSION, STRUCTURAL_KEYWORDS,
  
  // Generator
  generateWorldModelProposalFromOsint, 
  generateProposalId as generatePhase24ProposalId,  // Renamed to avoid collision with proposal-generator
  validatePacket,
  
  // Keyword matching
  containsStructuralKeyword, getMatchedKeyword, detectRoleType,
  
  // Storage
  writePhase24Proposal, getPhase24Proposal, listPhase24Proposals,
  
  // Testing
  createTestPacket, createKeywordTestPackets, runTestInjection, runGateTests
} from './modules/world-model-proposals/phase-2-4-osint';

export type { OsintClassification, TestInjectionResult } from './modules/world-model-proposals/phase-2-4-osint';

// Re-export archetype priors
export {
  STATE_ARCHETYPES,
  NON_STATE_ARCHETYPES,
  ACTOR_ARCHETYPE_MAP,
  getActorArchetype,
  getApplicablePrior
} from './modules/archetype-priors';

export type {
  StateArchetype,
  NonStateArchetype,
  ConfidenceBand
} from './modules/archetype-priors';

export { 
  updateRuntimeConfig 
} from './api/updateRuntimeConfig';

export {
  updateRuntimeConfigHttp
} from './api/updateRuntimeConfigHttp'

export {
  classifyMarketEvent,
  mapEpistemicToNarrativeClass
} from './narrative/event-classifier';

export type {
  NarrativeEventClass,
  ClassificationResult
} from './narrative/event-classifier';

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
  
  // Registry & helpers
  ARTIFACT_SCHEMAS_V2 as ARTIFACT_SCHEMAS,
  GlobalFullSetArtifactType,
  validateArtifactV2 as validateArtifact,
  isArtifactStaleV2 as isArtifactStale,
  getArtifactKey,
  createBlankEnvelope
} from './narrative/artifact-schemas';

export type {
  ArtifactScopeType,
  SourceProviderType,
  SourceTierType,
  ExtractionMethodType,
  KnowledgeStateType,
  ArtifactEnvelopeType,
  SourceMetadataType,
  ExtractionMetadataType,
  MissingArtifactType,
  GlobalFullSetArtifactTypeEnum
} from './narrative/artifact-schemas';

// ═══════════════════════════════════════════════════════════════════════════════
// QUERY TEMPLATES
// ═══════════════════════════════════════════════════════════════════════════════

export {
  QUERY_TEMPLATES,
  getQueryTemplate,
  compileQuery,
  getTemplatesForArtifact,
  getRecommendedTemplatesForEventClass
} from './narrative/query-templates';

export type {
  QueryTemplate,
  QueryTemplateId,
  QueryTemplateParams
} from './narrative/query-templates';

// ═══════════════════════════════════════════════════════════════════════════════
// INFORMATION BLUEPRINTS
// ═══════════════════════════════════════════════════════════════════════════════

export {
  INFORMATION_BLUEPRINTS_V2 as INFORMATION_BLUEPRINTS,
  getBlueprintV2 as getBlueprint,
  getRequiredTasks,
  getAllTasks,
  createMarketContext
} from './narrative/information-blueprints';

export type {
  RetrievalTask,
  MarketContext,
  InformationBlueprintV2 as InformationBlueprint
} from './narrative/information-blueprints';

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
} from './narrative/artifact-availability';

export type {
  ArtifactAvailabilityResultV2 as ArtifactAvailabilityResult,
  AvailabilityCheckResultV2 as AvailabilityCheckResult
} from './narrative/artifact-availability';

// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT RETRIEVER
// ═══════════════════════════════════════════════════════════════════════════════

export {
  executeTask,
  executeAllTasks,
  storeArtifactV2 as storeArtifact,
  getCachedArtifact,
  getProvider,
  LLMRetrievalProvider,
  ValyuRetrievalProvider,
  ManualDataProvider
} from './narrative/artifact-retriever';

export type {
  RetrievalProvider,
  RetrievalConstraints,
  RetrievalResponse,
  SourceDocument,
  TaskResult,
  BatchRetrievalResultV2 as BatchRetrievalResult
} from './narrative/artifact-retriever';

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
} from './narrative/red-flag-guards';

export type {
  RedFlagCheckResult
} from './narrative/red-flag-guards';

// ═══════════════════════════════════════════════════════════════════════════════
// CRITIC GAP CHECK
// ═══════════════════════════════════════════════════════════════════════════════

export {
  analyzeGapsDeterministic,
  detectContradictions,
  runFullGapCheck,
  getDomainIndicatorMap
} from './narrative/critic-gap-check';

export type {
  ArtifactGap,
  ArtifactContradiction,
  MissingIndicatorFamily,
  GapCheckResult
} from './narrative/critic-gap-check';

// ═══════════════════════════════════════════════════════════════════════════════
// FORBIDDEN LANGUAGE VALIDATOR
// ═══════════════════════════════════════════════════════════════════════════════

export {
  validateTextField,
  validateNarrative,
  containsForbiddenContent,
  sanitizeText,
  logValidationResult
} from './narrative/forbidden-language-validator';

export type {
  ValidationViolation,
  ValidationResult
} from './narrative/forbidden-language-validator';

// ═══════════════════════════════════════════════════════════════════════════════
// CONTEXTUAL NARRATOR
// ═══════════════════════════════════════════════════════════════════════════════

export {
  generateContextualNarrative,
  storeNarrative,
  getNarrative
} from './narrative/contextual-narrator';

export type {
  NarratorInput,
  ContextualNarrative,
  NarratorResult
} from './narrative/contextual-narrator';

// ═══════════════════════════════════════════════════════════════════════════════
// PIPELINE ORCHESTRATOR
// ═══════════════════════════════════════════════════════════════════════════════

export {
  generateNarrativePipeline,
  generateNarrative,
  generateNarrativesForRegion
} from './narrative/generateNarrativePipeline';

export type {
  PipelineInput,
  PipelineResult,
  AuditRecord
} from './narrative/generateNarrativePipeline';

export {
  WorldModelProposalType,
  ProposalStatus,
  ProposalConfidence,
  AutoReviewFlag,
  PROPOSAL_EMISSION_RELIABILITY_THRESHOLD,
  VALID_PROPOSAL_TYPES,
  isValidProposalType,
  isValidStatusTransition
} from './modules/world-model-proposals/types-enums';

// Types - Actions
export {
  PreparedActionType,
  PreparedActionBase,
  PreparedAction,
  AddActorAction,
  UpdateActorAction,
  RemoveActorAction,
  AssignRoleAction,
  RevokeRoleAction,
  UpdateInstitutionAction,
  UpdateFactionAction
} from './modules/world-model-proposals/types-actions';

// Types - Proposal
export {
  ProposalActorRef,
  ProposalOrganizationRef,
  WorldModelProposal,
  ProposalEmissionContext,
  ProposalAuditLogEntry
} from './modules/world-model-proposals/types-proposal';

// Change Indicators
export {
  detectProposalType,
  isProvisionalAppointment,
  hasAppointmentIndicator,
  hasRemovalIndicator,
  APPOINTMENT_INDICATORS,
  REMOVAL_INDICATORS,
  REGIME_CHANGE_INDICATORS,
  TERRITORIAL_INDICATORS,
  PROVISIONAL_INDICATORS
} from './modules/world-model-proposals/change-indicators';

// Proposal Generator
export {
  tryGenerateProposal,
  generateProposalId,
  generateContentHash,
  assessConfidence
} from './modules/world-model-proposals/proposal-generator';

// Proposal Storage
export {
  writeProposal,
  getProposal,
  updateProposalStatus,
  getProposalsByCountry,
  getPendingProposals,
  checkDuplicateProposal,
  getProposalStoragePath
} from './modules/world-model-proposals/proposal-storage';

// Audit Log
export {
  writeAuditLog,
  getProposalAuditLog,
  getRecentAuditEntries
} from './modules/world-model-proposals/audit-log';

// Promotion
export {
  executePromotion,
  promoteProposal,
  PromotionResult
} from './modules/world-model-proposals/promotion-executor';

export {
  validateProposalForPromotion,
  validatePreparedAction
} from './modules/world-model-proposals/promotion-validation';

export {
  executeAction,
  ActionExecutionResult
} from './modules/world-model-proposals/action-executors';

// FIX #2: Promotion State Machine
export {
  PromotionState,
  PromotionRecord,
  ClaimResult,
  ApplyResult,
  claimPromotion,
  markPromotionApplied,
  markPromotionFailed,
  getPromotionState,
  findStaleClaims
} from './modules/world-model-proposals/promotion-state-machine';

// Qualified Language
export {
  generateProposalReference,
  generateProposalContextBlock,
  PROPOSAL_LANGUAGE,
  PROPOSAL_TYPE_DESCRIPTIONS
} from './modules/world-model-proposals/qualified-language';

// Assessment Integration
export {
  getRelevantProposals,
  hasRoleChangeProposal,
  getEffectiveLeadership,
  formatLeadershipForNarrative,
  getProposalsForAssessmentContext,
  EffectiveLeadership
} from './modules/world-model-proposals/assessment-integration';

// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 2.5 - MANUAL PROMOTION (SINGLE AUTHORIZED MUTATION PATH)
// ═══════════════════════════════════════════════════════════════════════════════
// 
// ⚠️ AFTER PHASE 2.5, IT IS IMPOSSIBLE TO MUTATE /world_model/* WITHOUT
//    GOING THROUGH promoteWorldModelProposal()
//
// This is the ONLY legal writer to /world_model/*.
// Proposal generation describes change. Promotion authorizes change.
// Mutation is illegal anywhere else.
// ═══════════════════════════════════════════════════════════════════════════════

export * as phase25 from './modules/world-model-proposals/phase-2-5-promotion';

// Main entry point - THE CHOKE POINT
export {
  promoteWorldModelProposal,
  PromoterIdentity,
  Phase25PromotionResult
} from './modules/world-model-proposals/phase-2-5-promotion';

// Audit & Verification
export {
  getPromotionLog,
  getPromotionHistoryForProposal,
  listRecentPromotions,
  hasProposalBeenPromoted,
  PHASE_25_PROMOTION_LOG_PATH
} from './modules/world-model-proposals/phase-2-5-promotion';

// Guard (for runtime verification)
export {
  isInPromotionContext,
  guardedWorldModelWrite,
  assertGuardActive
} from './modules/world-model-proposals/phase-2-5-promotion';

// Testing (manual only)
export {
  runPhase25IntegrationTest,
  testGuardBlocking,
  Phase25TestResult
} from './modules/world-model-proposals/phase-2-5-promotion';

// ═══════════════════════════════════════════════════════════════════════════════
// MARKET ATTRIBUTION (Polymarket Builders Program)
// ═══════════════════════════════════════════════════════════════════════════════

export * as marketAttribution from './modules/market-attribution';

export {
  createAssessment,
  formatAssessment,
  recordHandoff,
  generatePolymarketUrl,
  validateRationale,
  BUILDER_TAG,
  DISCLAIMER_TEXT
} from './modules/market-attribution';

// ============================================================
// ██████  COMMENTED OUT FOR V1 DEPLOY  ██████
// RE-ENABLE POST-V1 ONCE DEPLOY IS STABLE
// ============================================================

/*
// STRIPE MODULE - Payment processing
// RE-ENABLE POST-V1
export {
  createCheckoutSession,
  stripeWebhook,
  checkSubscription,
  createPortalSession
} from './modules/stripe';

// ADMIN AUTH MODULE
// RE-ENABLE POST-V1
export {
  authGate,
  setAdmin,
  bootstrapAdmin,
  listAdmins
} from './modules/admin-auth';

// POLYMARKET MODULE - Market data
// RE-ENABLE POST-V1
export {
  refreshPolymarketMarkets,
  refreshPolymarketMarkets_manual,
  listMarketsForRegion,
  getMarketDetail,
  getMarketsWithDivergence
} from './modules/polymarket';

// ENSEMBLE MODULE - Multi-model predictions
// RE-ENABLE POST-V1
export {
  generateEnsemblesDaily,
  getEnsembleForecast,
  getEnsembleStats,
  getEnsembleWeights,
  setEnsembleWeights,
  generateEnsemblesNow
} from './modules/ensemble';

// ASSESSMENTS MODULE - AI analysis
// RE-ENABLE POST-V1
export {
  deepAssessMarket,
  getDeepAssessment,
  autoGenerateDeepAssessments,
  runDeepAssessmentsNow,
  testAssessment,
  getAssessmentDelta
} from './modules/assessments';

// DASHBOARD MODULE - Overview API
// RE-ENABLE POST-V1
export {
  getDashboardOverview,
  getIntelFeed,
  getSourceRankings
} from './modules/dashboard';

// ALERTS MODULE - Notifications
// RE-ENABLE POST-V1
export {
  checkAlertsHourly,
  checkAlertsDaily,
  getAlerts,
  markAlertsRead,
  dismissAlerts,
  checkAlertsNow,
  getAlertStats,
  configureWebhook
} from './modules/alerts';

// CALIBRATION MODULE - Accuracy tracking
// RE-ENABLE POST-V1
export {
  dailyCalibrationCheck,
  getCalibrationReport,
  getCalibrationByRegion,
  getCalibrationDrift,
  getReliabilityDiagram,
  recordCalibrationPrediction,
  backfillCalibration
} from './modules/calibration';

// VELOCITY MODULE - Rate of change
// RE-ENABLE POST-V1
export {
  scanVelocityHourly,
  scanIntelVelocityHourly,
  getMarketVelocity,
  getVelocityRankings,
  getIntelVelocity,
  getVelocityHistory,
  getVelocitySummary,
  detectAnomalies
} from './modules/velocity';

// RSS FEEDS MODULE - News ingestion
// RE-ENABLE POST-V1
export {
  ingestRSSHourly,
  ingestRSSFull,
  ingestRSSNow,
  getRSSStatus,
  addRSSFeed,
  updateRSSFeed,
  testRSSFeed,
  createEmergingRegion,
  listEmergingRegions,
  testRSSIngestion
} from './modules/rss-feeds';

// RESOLUTIONS MODULE - Accuracy measurement
// RE-ENABLE POST-V1
export {
  syncResolutionsHourly,
  syncResolutionsNow,
  resolvePredictions,
  checkMarketResolutions,
  checkResolutionsNow,
  getAccuracyStats,
  getResolutionSyncStatus
} from './modules/resolutions';

// TIMESTAMPS MODULE - OpenTimestamps blockchain proof
// RE-ENABLE POST-V1
export {
  timestampAssessment,
  verifyTimestamp,
  getTimestamps,
  upgradePendingTimestamps
} from './modules/timestamps';

// TELEMETRY MODULE - Observability & Metrics
// RE-ENABLE POST-V1
export {
  getTelemetryDashboard,
  getMetrics,
  getIngestionHistogram,
  checkDrift,
  hourlyMetricsRollup,
  dailyDriftCheck
} from './modules/telemetry';

// ALERTING MODULE - Production Alerts & Drift Monitoring
// RE-ENABLE POST-V1
export {
  acknowledgeAlert,
  testAlert,
  runThresholdCheck,
  getEnsembleDrift,
  scheduledThresholdCheck,
  hourlyDriftCheck,
  configureAlerts,
  dailyHealthReport,
  getHealthReport,
  getWhatChanged,
  scheduledDeltaCheck
} from './modules/alerting';

// LONG-FORM INTELLIGENCE SCRAPERS - Think Tank Analysis
// RE-ENABLE POST-V1
export {
  scrapeISWFull,
  scrapeThinkTanks,
  getLongFormIntel,
  dailyThinkTankScrape
} from './modules/longform-scrapers';

// RAG SYSTEM - Vector-Based Historical Intelligence Retrieval
// RE-ENABLE POST-V1
export {
  initializeRAG,
  getRAGStats,
  ingestDocument,
  queryRAGEndpoint
} from './modules/rag-system';

// HISTORICAL ISW SCRAPER - Archive Ingestion
// RE-ENABLE POST-V1
export {
  scrapeISWArchive,
  scrapeISWByDate,
  scrapeISWFromListing,
  getISWArchiveUrls,
  getISWArchives,
  getISWReportTypes,
  getScrapeProgress,
  testISWScrape
} from './modules/isw-historical';

// AUTO-UPDATE MODULE - Automated World State Updates
// RE-ENABLE POST-V1
export {
  autoUpdateWorldModel,
  manualUpdateCheck,
  getPendingPatches,
  reviewPatchBatch,
  getUpdateHistory,
  checkDataIntegrity
} from './modules/auto-update';

// DRIFT MONITOR MODULE - AIE vs Polymarket Divergence Tracking
// RE-ENABLE POST-V1
export {
  scheduledDriftCheck,
  checkAIEPolymarketDrift,
  getDriftHistory,
  getCurrentDrift
} from './modules/drift-monitor';

// VALIDATION MODULE (full)
// RE-ENABLE POST-V1
export {
  runValidationSuite,
  weeklyValidation,
  getValidationHistory,
  initializeSystemPaths
} from './modules/validation';

// TELEGRAM API (full)
// RE-ENABLE POST-V1
export {
  getTelegramMessages,
  getTelegramChannelInfo,
  searchTelegramChannel,
  setupTelegramAuth,
  seedTelegramChannels
} from './modules/telegram-api';

// SCRAPERS (full)
// RE-ENABLE POST-V1
export {
  getDataLineage,
  checkIntelHealth,
  backfillIntel,
  emergencyBackfill
} from './modules/scrapers';
*/