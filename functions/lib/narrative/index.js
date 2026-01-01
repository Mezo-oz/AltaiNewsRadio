"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.getQueryTemplate = exports.QUERY_TEMPLATES = exports.createBlankEnvelope = exports.getArtifactKey = exports.isArtifactStale = exports.validateArtifact = exports.GlobalFullSetArtifactType = exports.ARTIFACT_SCHEMAS = exports.GeneralContextArtifact = exports.BaseRateDataArtifact = exports.AnalogTimelineStatsArtifact = exports.HistoricalPrecedentSummaryArtifact = exports.CivilianHarmReportsSummaryArtifact = exports.HumanitarianAccessStatusArtifact = exports.RefugeeFlowSnapshotArtifact = exports.LegislativeActionsArtifact = exports.ElectionCalendarArtifact = exports.EliteFractureSignalsArtifact = exports.DomesticUnrestSignalsArtifact = exports.StrikeCampaignSummaryArtifact = exports.WeaponsTransferStatusArtifact = exports.ForceGenerationSignalsArtifact = exports.FrontlineSnapshotArtifact = exports.BattlefieldTrendSummaryArtifact = exports.DiplomaticEventsTimelineArtifact = exports.TreatyTextReferenceArtifact = exports.OfficialStatementsArtifact = exports.MediatorActivityArtifact = exports.PeaceProcessStatusArtifact = exports.EconomicPressureIndicatorsArtifact = exports.TradeFlowSnapshotArtifact = exports.SanctionsPolicyUpdateArtifact = exports.GlobalRiskEventsTimelineArtifact = exports.ShippingRatesArtifact = exports.FxRatesArtifact = exports.CommodityPricesArtifact = exports.GasPricesEuropeArtifact = exports.OilPricesArtifact = exports.MissingArtifact = exports.ExtractionMetadata = exports.SourceMetadata = exports.ArtifactEnvelope = exports.UIBadge = exports.KnowledgeState = exports.ExtractionMethod = exports.SourceTier = exports.SourceProvider = exports.ArtifactScope = exports.mapEpistemicToNarrativeClass = exports.classifyMarketEvent = void 0;
exports.storeNarrative = exports.generateContextualNarrative = exports.logValidationResult = exports.sanitizeText = exports.containsForbiddenContent = exports.validateNarrative = exports.validateTextField = exports.getDomainIndicatorMap = exports.runFullGapCheck = exports.detectContradictions = exports.analyzeGapsDeterministic = exports.checkRedFlags = exports.validateMissingDataEntry = exports.validateQueryNoPrediction = exports.MISSINGDATA_RULES = exports.ARTIFACT_VALUE_RULES = exports.ARTIFACT_CAREFUL_FIELDS = exports.ARTIFACT_FACTUAL_FIELDS = exports.QUERY_TEMPLATE_RULES = exports.QUERY_FORBIDDEN_WORDS = exports.NARRATOR_FACT_GROUNDING_RULES = exports.FRESHNESS_LANGUAGE = exports.ManualDataProvider = exports.ValyuRetrievalProvider = exports.LLMRetrievalProvider = exports.getProvider = exports.getCachedArtifact = exports.storeArtifact = exports.retrieveArtifacts = exports.executeAllTasks = exports.executeTask = exports.clearMarketArtifacts = exports.getMarketArtifacts = exports.formatMissingDataForNarrative = exports.getGlobalArtifactHistory = exports.getLatestGlobalArtifact = exports.getGlobalArtifact = exports.checkGlobalBuckets = exports.checkAllArtifacts = exports.checkArtifactAvailability = exports.createMarketContext = exports.getAllArtifacts = exports.getAllTasks = exports.getRequiredTasks = exports.getBlueprint = exports.getBlueprintV2 = exports.INFORMATION_BLUEPRINTS = exports.getRecommendedTemplatesForEventClass = exports.getTemplatesForArtifact = exports.compileQuery = void 0;
exports.buildTelemetryEntry = exports.buildAuditRecord = exports.buildArtifactEnvelope = exports.safeNumber = exports.safeString = exports.safeObject = exports.safeArray = exports.stripUndefinedDeep = exports.generateNarrativesForRegion = exports.generateNarrative = exports.generateNarrativePipeline = exports.getCachedProviderArtifact = exports.storeProviderArtifact = exports.executeAllTasksWithRouting = exports.routeToProvider = exports.logValyuUsage = exports.isValyuEnabled = exports.VALYU_FORBIDDEN_ARTIFACTS = exports.VALYU_ALLOWED_ARTIFACTS = exports.PROVIDER_MAP = exports.PROVIDERS = exports.LLMFallbackProvider = exports.ValyuProvider = exports.NewsProvider = exports.ExaProvider = exports.HumanitarianProvider = exports.ISWProvider = exports.GovernmentFeedProvider = exports.DirectDataProvider = exports.getNarrative = void 0;
// ═══════════════════════════════════════════════════════════════════════════════
// EVENT CLASSIFICATION
// ═══════════════════════════════════════════════════════════════════════════════
var event_classifier_1 = require("./event-classifier");
Object.defineProperty(exports, "classifyMarketEvent", { enumerable: true, get: function () { return event_classifier_1.classifyMarketEvent; } });
Object.defineProperty(exports, "mapEpistemicToNarrativeClass", { enumerable: true, get: function () { return event_classifier_1.mapEpistemicToNarrativeClass; } });
// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT SCHEMAS (Global Full Set)
// ═══════════════════════════════════════════════════════════════════════════════
var artifact_schemas_1 = require("./artifact-schemas");
// Core enums
Object.defineProperty(exports, "ArtifactScope", { enumerable: true, get: function () { return artifact_schemas_1.ArtifactScope; } });
Object.defineProperty(exports, "SourceProvider", { enumerable: true, get: function () { return artifact_schemas_1.SourceProvider; } });
Object.defineProperty(exports, "SourceTier", { enumerable: true, get: function () { return artifact_schemas_1.SourceTier; } });
Object.defineProperty(exports, "ExtractionMethod", { enumerable: true, get: function () { return artifact_schemas_1.ExtractionMethod; } });
Object.defineProperty(exports, "KnowledgeState", { enumerable: true, get: function () { return artifact_schemas_1.KnowledgeState; } });
// UI Badge (for transparency indicators)
Object.defineProperty(exports, "UIBadge", { enumerable: true, get: function () { return artifact_schemas_1.UIBadge; } });
// Envelope schemas
Object.defineProperty(exports, "ArtifactEnvelope", { enumerable: true, get: function () { return artifact_schemas_1.ArtifactEnvelope; } });
Object.defineProperty(exports, "SourceMetadata", { enumerable: true, get: function () { return artifact_schemas_1.SourceMetadata; } });
Object.defineProperty(exports, "ExtractionMetadata", { enumerable: true, get: function () { return artifact_schemas_1.ExtractionMetadata; } });
Object.defineProperty(exports, "MissingArtifact", { enumerable: true, get: function () { return artifact_schemas_1.MissingArtifact; } });
// Global macro artifacts
Object.defineProperty(exports, "OilPricesArtifact", { enumerable: true, get: function () { return artifact_schemas_1.OilPricesArtifact; } });
Object.defineProperty(exports, "GasPricesEuropeArtifact", { enumerable: true, get: function () { return artifact_schemas_1.GasPricesEuropeArtifact; } });
Object.defineProperty(exports, "CommodityPricesArtifact", { enumerable: true, get: function () { return artifact_schemas_1.CommodityPricesArtifact; } });
Object.defineProperty(exports, "FxRatesArtifact", { enumerable: true, get: function () { return artifact_schemas_1.FxRatesArtifact; } });
Object.defineProperty(exports, "ShippingRatesArtifact", { enumerable: true, get: function () { return artifact_schemas_1.ShippingRatesArtifact; } });
Object.defineProperty(exports, "GlobalRiskEventsTimelineArtifact", { enumerable: true, get: function () { return artifact_schemas_1.GlobalRiskEventsTimelineArtifact; } });
// Sanctions / trade artifacts
Object.defineProperty(exports, "SanctionsPolicyUpdateArtifact", { enumerable: true, get: function () { return artifact_schemas_1.SanctionsPolicyUpdateArtifact; } });
Object.defineProperty(exports, "TradeFlowSnapshotArtifact", { enumerable: true, get: function () { return artifact_schemas_1.TradeFlowSnapshotArtifact; } });
Object.defineProperty(exports, "EconomicPressureIndicatorsArtifact", { enumerable: true, get: function () { return artifact_schemas_1.EconomicPressureIndicatorsArtifact; } });
// Diplomacy artifacts
Object.defineProperty(exports, "PeaceProcessStatusArtifact", { enumerable: true, get: function () { return artifact_schemas_1.PeaceProcessStatusArtifact; } });
Object.defineProperty(exports, "MediatorActivityArtifact", { enumerable: true, get: function () { return artifact_schemas_1.MediatorActivityArtifact; } });
Object.defineProperty(exports, "OfficialStatementsArtifact", { enumerable: true, get: function () { return artifact_schemas_1.OfficialStatementsArtifact; } });
Object.defineProperty(exports, "TreatyTextReferenceArtifact", { enumerable: true, get: function () { return artifact_schemas_1.TreatyTextReferenceArtifact; } });
Object.defineProperty(exports, "DiplomaticEventsTimelineArtifact", { enumerable: true, get: function () { return artifact_schemas_1.DiplomaticEventsTimelineArtifact; } });
// Conflict / military artifacts
Object.defineProperty(exports, "BattlefieldTrendSummaryArtifact", { enumerable: true, get: function () { return artifact_schemas_1.BattlefieldTrendSummaryArtifact; } });
Object.defineProperty(exports, "FrontlineSnapshotArtifact", { enumerable: true, get: function () { return artifact_schemas_1.FrontlineSnapshotArtifact; } });
Object.defineProperty(exports, "ForceGenerationSignalsArtifact", { enumerable: true, get: function () { return artifact_schemas_1.ForceGenerationSignalsArtifact; } });
Object.defineProperty(exports, "WeaponsTransferStatusArtifact", { enumerable: true, get: function () { return artifact_schemas_1.WeaponsTransferStatusArtifact; } });
Object.defineProperty(exports, "StrikeCampaignSummaryArtifact", { enumerable: true, get: function () { return artifact_schemas_1.StrikeCampaignSummaryArtifact; } });
// Domestic stability artifacts
Object.defineProperty(exports, "DomesticUnrestSignalsArtifact", { enumerable: true, get: function () { return artifact_schemas_1.DomesticUnrestSignalsArtifact; } });
Object.defineProperty(exports, "EliteFractureSignalsArtifact", { enumerable: true, get: function () { return artifact_schemas_1.EliteFractureSignalsArtifact; } });
Object.defineProperty(exports, "ElectionCalendarArtifact", { enumerable: true, get: function () { return artifact_schemas_1.ElectionCalendarArtifact; } });
Object.defineProperty(exports, "LegislativeActionsArtifact", { enumerable: true, get: function () { return artifact_schemas_1.LegislativeActionsArtifact; } });
// Humanitarian artifacts
Object.defineProperty(exports, "RefugeeFlowSnapshotArtifact", { enumerable: true, get: function () { return artifact_schemas_1.RefugeeFlowSnapshotArtifact; } });
Object.defineProperty(exports, "HumanitarianAccessStatusArtifact", { enumerable: true, get: function () { return artifact_schemas_1.HumanitarianAccessStatusArtifact; } });
Object.defineProperty(exports, "CivilianHarmReportsSummaryArtifact", { enumerable: true, get: function () { return artifact_schemas_1.CivilianHarmReportsSummaryArtifact; } });
// Comparative / precedent artifacts
Object.defineProperty(exports, "HistoricalPrecedentSummaryArtifact", { enumerable: true, get: function () { return artifact_schemas_1.HistoricalPrecedentSummaryArtifact; } });
Object.defineProperty(exports, "AnalogTimelineStatsArtifact", { enumerable: true, get: function () { return artifact_schemas_1.AnalogTimelineStatsArtifact; } });
Object.defineProperty(exports, "BaseRateDataArtifact", { enumerable: true, get: function () { return artifact_schemas_1.BaseRateDataArtifact; } });
// General context (fallback only)
Object.defineProperty(exports, "GeneralContextArtifact", { enumerable: true, get: function () { return artifact_schemas_1.GeneralContextArtifact; } });
// Registry & helpers
Object.defineProperty(exports, "ARTIFACT_SCHEMAS", { enumerable: true, get: function () { return artifact_schemas_1.ARTIFACT_SCHEMAS_V2; } });
Object.defineProperty(exports, "GlobalFullSetArtifactType", { enumerable: true, get: function () { return artifact_schemas_1.GlobalFullSetArtifactType; } });
Object.defineProperty(exports, "validateArtifact", { enumerable: true, get: function () { return artifact_schemas_1.validateArtifactV2; } });
Object.defineProperty(exports, "isArtifactStale", { enumerable: true, get: function () { return artifact_schemas_1.isArtifactStaleV2; } });
Object.defineProperty(exports, "getArtifactKey", { enumerable: true, get: function () { return artifact_schemas_1.getArtifactKey; } });
Object.defineProperty(exports, "createBlankEnvelope", { enumerable: true, get: function () { return artifact_schemas_1.createBlankEnvelope; } });
// ═══════════════════════════════════════════════════════════════════════════════
// QUERY TEMPLATES
// ═══════════════════════════════════════════════════════════════════════════════
var query_templates_1 = require("./query-templates");
Object.defineProperty(exports, "QUERY_TEMPLATES", { enumerable: true, get: function () { return query_templates_1.QUERY_TEMPLATES; } });
Object.defineProperty(exports, "getQueryTemplate", { enumerable: true, get: function () { return query_templates_1.getQueryTemplate; } });
Object.defineProperty(exports, "compileQuery", { enumerable: true, get: function () { return query_templates_1.compileQuery; } });
Object.defineProperty(exports, "getTemplatesForArtifact", { enumerable: true, get: function () { return query_templates_1.getTemplatesForArtifact; } });
Object.defineProperty(exports, "getRecommendedTemplatesForEventClass", { enumerable: true, get: function () { return query_templates_1.getRecommendedTemplatesForEventClass; } });
// ═══════════════════════════════════════════════════════════════════════════════
// INFORMATION BLUEPRINTS
// ═══════════════════════════════════════════════════════════════════════════════
var information_blueprints_1 = require("./information-blueprints");
Object.defineProperty(exports, "INFORMATION_BLUEPRINTS", { enumerable: true, get: function () { return information_blueprints_1.INFORMATION_BLUEPRINTS_V2; } });
Object.defineProperty(exports, "getBlueprintV2", { enumerable: true, get: function () { return information_blueprints_1.getBlueprintV2; } });
Object.defineProperty(exports, "getBlueprint", { enumerable: true, get: function () { return information_blueprints_1.getBlueprint; } });
Object.defineProperty(exports, "getRequiredTasks", { enumerable: true, get: function () { return information_blueprints_1.getRequiredTasks; } });
Object.defineProperty(exports, "getAllTasks", { enumerable: true, get: function () { return information_blueprints_1.getAllTasks; } });
Object.defineProperty(exports, "getAllArtifacts", { enumerable: true, get: function () { return information_blueprints_1.getAllArtifacts; } });
Object.defineProperty(exports, "createMarketContext", { enumerable: true, get: function () { return information_blueprints_1.createMarketContext; } });
// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT AVAILABILITY
// ═══════════════════════════════════════════════════════════════════════════════
var artifact_availability_1 = require("./artifact-availability");
Object.defineProperty(exports, "checkArtifactAvailability", { enumerable: true, get: function () { return artifact_availability_1.checkArtifactAvailabilityV2; } });
Object.defineProperty(exports, "checkAllArtifacts", { enumerable: true, get: function () { return artifact_availability_1.checkAllArtifactsV2; } });
Object.defineProperty(exports, "checkGlobalBuckets", { enumerable: true, get: function () { return artifact_availability_1.checkGlobalBuckets; } });
Object.defineProperty(exports, "getGlobalArtifact", { enumerable: true, get: function () { return artifact_availability_1.getGlobalArtifact; } });
Object.defineProperty(exports, "getLatestGlobalArtifact", { enumerable: true, get: function () { return artifact_availability_1.getLatestGlobalArtifact; } });
Object.defineProperty(exports, "getGlobalArtifactHistory", { enumerable: true, get: function () { return artifact_availability_1.getGlobalArtifactHistory; } });
Object.defineProperty(exports, "formatMissingDataForNarrative", { enumerable: true, get: function () { return artifact_availability_1.formatMissingDataForNarrative; } });
Object.defineProperty(exports, "getMarketArtifacts", { enumerable: true, get: function () { return artifact_availability_1.getMarketArtifactsV2; } });
Object.defineProperty(exports, "clearMarketArtifacts", { enumerable: true, get: function () { return artifact_availability_1.clearMarketArtifactsV2; } });
// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT RETRIEVER
// ═══════════════════════════════════════════════════════════════════════════════
var artifact_retriever_1 = require("./artifact-retriever");
Object.defineProperty(exports, "executeTask", { enumerable: true, get: function () { return artifact_retriever_1.executeTask; } });
Object.defineProperty(exports, "executeAllTasks", { enumerable: true, get: function () { return artifact_retriever_1.executeAllTasks; } });
Object.defineProperty(exports, "retrieveArtifacts", { enumerable: true, get: function () { return artifact_retriever_1.retrieveArtifacts; } });
Object.defineProperty(exports, "storeArtifact", { enumerable: true, get: function () { return artifact_retriever_1.storeArtifactV2; } });
Object.defineProperty(exports, "getCachedArtifact", { enumerable: true, get: function () { return artifact_retriever_1.getCachedArtifact; } });
Object.defineProperty(exports, "getProvider", { enumerable: true, get: function () { return artifact_retriever_1.getProvider; } });
Object.defineProperty(exports, "LLMRetrievalProvider", { enumerable: true, get: function () { return artifact_retriever_1.LLMRetrievalProvider; } });
Object.defineProperty(exports, "ValyuRetrievalProvider", { enumerable: true, get: function () { return artifact_retriever_1.ValyuRetrievalProvider; } });
Object.defineProperty(exports, "ManualDataProvider", { enumerable: true, get: function () { return artifact_retriever_1.ManualDataProvider; } });
// ═══════════════════════════════════════════════════════════════════════════════
// RED FLAG GUARDS
// ═══════════════════════════════════════════════════════════════════════════════
var red_flag_guards_1 = require("./red-flag-guards");
Object.defineProperty(exports, "FRESHNESS_LANGUAGE", { enumerable: true, get: function () { return red_flag_guards_1.FRESHNESS_LANGUAGE; } });
Object.defineProperty(exports, "NARRATOR_FACT_GROUNDING_RULES", { enumerable: true, get: function () { return red_flag_guards_1.NARRATOR_FACT_GROUNDING_RULES; } });
Object.defineProperty(exports, "QUERY_FORBIDDEN_WORDS", { enumerable: true, get: function () { return red_flag_guards_1.QUERY_FORBIDDEN_WORDS; } });
Object.defineProperty(exports, "QUERY_TEMPLATE_RULES", { enumerable: true, get: function () { return red_flag_guards_1.QUERY_TEMPLATE_RULES; } });
Object.defineProperty(exports, "ARTIFACT_FACTUAL_FIELDS", { enumerable: true, get: function () { return red_flag_guards_1.ARTIFACT_FACTUAL_FIELDS; } });
Object.defineProperty(exports, "ARTIFACT_CAREFUL_FIELDS", { enumerable: true, get: function () { return red_flag_guards_1.ARTIFACT_CAREFUL_FIELDS; } });
Object.defineProperty(exports, "ARTIFACT_VALUE_RULES", { enumerable: true, get: function () { return red_flag_guards_1.ARTIFACT_VALUE_RULES; } });
Object.defineProperty(exports, "MISSINGDATA_RULES", { enumerable: true, get: function () { return red_flag_guards_1.MISSINGDATA_RULES; } });
Object.defineProperty(exports, "validateQueryNoPrediction", { enumerable: true, get: function () { return red_flag_guards_1.validateQueryNoPrediction; } });
Object.defineProperty(exports, "validateMissingDataEntry", { enumerable: true, get: function () { return red_flag_guards_1.validateMissingDataEntry; } });
Object.defineProperty(exports, "checkRedFlags", { enumerable: true, get: function () { return red_flag_guards_1.checkRedFlags; } });
// ═══════════════════════════════════════════════════════════════════════════════
// CRITIC GAP CHECK
// ═══════════════════════════════════════════════════════════════════════════════
var critic_gap_check_1 = require("./critic-gap-check");
Object.defineProperty(exports, "analyzeGapsDeterministic", { enumerable: true, get: function () { return critic_gap_check_1.analyzeGapsDeterministic; } });
Object.defineProperty(exports, "detectContradictions", { enumerable: true, get: function () { return critic_gap_check_1.detectContradictions; } });
Object.defineProperty(exports, "runFullGapCheck", { enumerable: true, get: function () { return critic_gap_check_1.runFullGapCheck; } });
Object.defineProperty(exports, "getDomainIndicatorMap", { enumerable: true, get: function () { return critic_gap_check_1.getDomainIndicatorMap; } });
// ═══════════════════════════════════════════════════════════════════════════════
// FORBIDDEN LANGUAGE VALIDATOR
// ═══════════════════════════════════════════════════════════════════════════════
var forbidden_language_validator_1 = require("./forbidden-language-validator");
Object.defineProperty(exports, "validateTextField", { enumerable: true, get: function () { return forbidden_language_validator_1.validateTextField; } });
Object.defineProperty(exports, "validateNarrative", { enumerable: true, get: function () { return forbidden_language_validator_1.validateNarrative; } });
Object.defineProperty(exports, "containsForbiddenContent", { enumerable: true, get: function () { return forbidden_language_validator_1.containsForbiddenContent; } });
Object.defineProperty(exports, "sanitizeText", { enumerable: true, get: function () { return forbidden_language_validator_1.sanitizeText; } });
Object.defineProperty(exports, "logValidationResult", { enumerable: true, get: function () { return forbidden_language_validator_1.logValidationResult; } });
// ═══════════════════════════════════════════════════════════════════════════════
// CONTEXTUAL NARRATOR
// ═══════════════════════════════════════════════════════════════════════════════
var contextual_narrator_1 = require("./contextual-narrator");
Object.defineProperty(exports, "generateContextualNarrative", { enumerable: true, get: function () { return contextual_narrator_1.generateContextualNarrative; } });
Object.defineProperty(exports, "storeNarrative", { enumerable: true, get: function () { return contextual_narrator_1.storeNarrative; } });
Object.defineProperty(exports, "getNarrative", { enumerable: true, get: function () { return contextual_narrator_1.getNarrative; } });
// ═══════════════════════════════════════════════════════════════════════════════
// MULTI-PROVIDER RETRIEVAL
// ═══════════════════════════════════════════════════════════════════════════════
var multi_provider_retrieval_1 = require("./multi-provider-retrieval");
// Provider classes (8 total - NO BING)
Object.defineProperty(exports, "DirectDataProvider", { enumerable: true, get: function () { return multi_provider_retrieval_1.DirectDataProvider; } });
Object.defineProperty(exports, "GovernmentFeedProvider", { enumerable: true, get: function () { return multi_provider_retrieval_1.GovernmentFeedProvider; } });
Object.defineProperty(exports, "ISWProvider", { enumerable: true, get: function () { return multi_provider_retrieval_1.ISWProvider; } });
Object.defineProperty(exports, "HumanitarianProvider", { enumerable: true, get: function () { return multi_provider_retrieval_1.HumanitarianProvider; } });
Object.defineProperty(exports, "ExaProvider", { enumerable: true, get: function () { return multi_provider_retrieval_1.ExaProvider; } });
Object.defineProperty(exports, "NewsProvider", { enumerable: true, get: function () { return multi_provider_retrieval_1.NewsProvider; } });
Object.defineProperty(exports, "ValyuProvider", { enumerable: true, get: function () { return multi_provider_retrieval_1.ValyuProvider; } });
Object.defineProperty(exports, "LLMFallbackProvider", { enumerable: true, get: function () { return multi_provider_retrieval_1.LLMFallbackProvider; } });
// Registry & Map
Object.defineProperty(exports, "PROVIDERS", { enumerable: true, get: function () { return multi_provider_retrieval_1.PROVIDERS; } });
Object.defineProperty(exports, "PROVIDER_MAP", { enumerable: true, get: function () { return multi_provider_retrieval_1.PROVIDER_MAP; } });
Object.defineProperty(exports, "VALYU_ALLOWED_ARTIFACTS", { enumerable: true, get: function () { return multi_provider_retrieval_1.VALYU_ALLOWED_ARTIFACTS; } });
Object.defineProperty(exports, "VALYU_FORBIDDEN_ARTIFACTS", { enumerable: true, get: function () { return multi_provider_retrieval_1.VALYU_FORBIDDEN_ARTIFACTS; } });
// Valyu controls
Object.defineProperty(exports, "isValyuEnabled", { enumerable: true, get: function () { return multi_provider_retrieval_1.isValyuEnabled; } });
Object.defineProperty(exports, "logValyuUsage", { enumerable: true, get: function () { return multi_provider_retrieval_1.logValyuUsage; } });
// Router
Object.defineProperty(exports, "routeToProvider", { enumerable: true, get: function () { return multi_provider_retrieval_1.routeToProvider; } });
Object.defineProperty(exports, "executeAllTasksWithRouting", { enumerable: true, get: function () { return multi_provider_retrieval_1.executeAllTasksWithRouting; } });
// Cache helpers
Object.defineProperty(exports, "storeProviderArtifact", { enumerable: true, get: function () { return multi_provider_retrieval_1.storeArtifact; } });
Object.defineProperty(exports, "getCachedProviderArtifact", { enumerable: true, get: function () { return multi_provider_retrieval_1.getCachedArtifact; } });
// Note: RetrievalProvider type is already exported from artifact-retriever
// Use the one from multi-provider-retrieval for the new provider interface
// ═══════════════════════════════════════════════════════════════════════════════
// PIPELINE ORCHESTRATOR
// ═══════════════════════════════════════════════════════════════════════════════
var generateNarrativePipeline_1 = require("./generateNarrativePipeline");
Object.defineProperty(exports, "generateNarrativePipeline", { enumerable: true, get: function () { return generateNarrativePipeline_1.generateNarrativePipeline; } });
Object.defineProperty(exports, "generateNarrative", { enumerable: true, get: function () { return generateNarrativePipeline_1.generateNarrative; } });
Object.defineProperty(exports, "generateNarrativesForRegion", { enumerable: true, get: function () { return generateNarrativePipeline_1.generateNarrativesForRegion; } });
// ═══════════════════════════════════════════════════════════════════════════════
// RTDB UTILITIES
// ═══════════════════════════════════════════════════════════════════════════════
var rtdb_utils_1 = require("./rtdb-utils");
Object.defineProperty(exports, "stripUndefinedDeep", { enumerable: true, get: function () { return rtdb_utils_1.stripUndefinedDeep; } });
Object.defineProperty(exports, "safeArray", { enumerable: true, get: function () { return rtdb_utils_1.safeArray; } });
Object.defineProperty(exports, "safeObject", { enumerable: true, get: function () { return rtdb_utils_1.safeObject; } });
Object.defineProperty(exports, "safeString", { enumerable: true, get: function () { return rtdb_utils_1.safeString; } });
Object.defineProperty(exports, "safeNumber", { enumerable: true, get: function () { return rtdb_utils_1.safeNumber; } });
Object.defineProperty(exports, "buildArtifactEnvelope", { enumerable: true, get: function () { return rtdb_utils_1.buildArtifactEnvelope; } });
Object.defineProperty(exports, "buildAuditRecord", { enumerable: true, get: function () { return rtdb_utils_1.buildAuditRecord; } });
Object.defineProperty(exports, "buildTelemetryEntry", { enumerable: true, get: function () { return rtdb_utils_1.buildTelemetryEntry; } });
//# sourceMappingURL=index.js.map