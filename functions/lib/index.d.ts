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
export { getSystemHealth, getPipelineAudit, recordHeartbeat } from './modules/health';
export { parseTelegramProxy } from './modules/parse-telegram-proxy';
export { scheduledMtprotoIngestion } from './modules/unified-ingestion/schedulers/scheduledMtprotoIngestion';
export { scheduledTelegramIngestion } from './modules/unified-ingestion/schedulers/scheduledTelegramIngestion';
export { scheduledWireIngestion, scheduledNewsIngestion, scheduledAnalysisIngestion } from './modules/unified-ingestion/schedulers';
export { ping, quickHealthCheck } from './modules/validation';
export { getNewApiKey, rotateApiKey } from './api/keys/apiKeyEndpoints';
export { createCheckoutSession, stripeWebhook, checkSubscription, createPortalSession } from './modules/stripe';
export { getMarketAssessment } from './api/public/getMarketAssessment';
export { deepAssessV4, batchDeepAssessV4 } from './modules/deep-assessment-v4';
export { diagPrecursorTier } from './modules/precursor/diag-precursor-tier';
export { hygieneMarketTimestamps, hygieneOsintSources, runDataHygiene } from './modules/precursor/hygiene-endpoint';
export { getProofStatusFunction as getProofStatus } from './modules/timestamps';
export * from "./modules/assessments";
export { dailyIngestionSummary, // Replaces dailyAttestationSummary
sloFreshnessCheck, ingestionStats, triggerDailySummary } from './alerts/dailyIngestionSummary';
export { nonCanonicalSinkDetector, checkBadSinks, migrationStatus } from './alerts/nonCanonicalSinkDetector';
export { scheduledBadSinkAlert } from './alerts/discordBadSinkAlert';
export { injectBadSinkTest } from './alerts/nonCanonicalSinkDetector';
export { getOsintIngestionStats } from './ops/getOsintIngestionStats';
export { finalizeExpiredMarketsHttp, scheduledFinalizeExpiredMarkets } from './modules/finalize-expired-markets';
export { runV4Assessment, inferMarketType, extractPrimaryActor, inferActorFromRegion, inferDominantOutcome, clampProbability } from './modules/deep-assessment-v4';
export { applyEpistemicGuardrails, applyTemporalDecay, classifyEventClass, computeEpistemicStats, evaluateEpistemicGate, projectEpistemicProbability, EPISTEMIC_PRIORS, HIGH_IMPACT_EVENT_CLASSES, DECAY_EXPONENT_BY_CLASS, NEAR_EXPIRY_THRESHOLD_HOURS } from './modules/epistemic-guardrails';
export type { EpistemicEventClass, EpistemicGateDecision, EpistemicPriors, EpistemicsBlock, TemporalBlock, GuardrailsInput, GuardrailsOutput, TemporalDecayInput, TemporalDecayResult, InternalMechanismAssessment } from './modules/epistemic-guardrails';
export * as phase24 from './modules/world-model-proposals/phase-2-4-osint';
export { Phase24OsintPacket, Phase24Proposal, Phase24PreparedAction, Phase24AutoReviewFlags, Phase24GenerationResult, Phase24WriteResult, PHASE_24_STORAGE_PATH, PHASE_24_VERSION, STRUCTURAL_KEYWORDS, generateWorldModelProposalFromOsint, generateProposalId, validatePacket, containsStructuralKeyword, getMatchedKeyword, detectRoleType, writePhase24Proposal, getPhase24Proposal, listPhase24Proposals, createTestPacket, createKeywordTestPackets, runTestInjection, runGateTests } from './modules/world-model-proposals/phase-2-4-osint';
export type { OsintClassification, TestInjectionResult } from './modules/world-model-proposals/phase-2-4-osint';
export { STATE_ARCHETYPES, NON_STATE_ARCHETYPES, ACTOR_ARCHETYPE_MAP, getActorArchetype, getApplicablePrior } from './modules/archetype-priors';
export type { StateArchetype, NonStateArchetype, ConfidenceBand } from './modules/archetype-priors';
export { updateRuntimeConfig } from './api/updateRuntimeConfig';
export { updateRuntimeConfigHttp } from './api/updateRuntimeConfigHttp';
export { classifyMarketEvent, mapEpistemicToNarrativeClass } from './narrative/event-classifier';
export type { NarrativeEventClass, ClassificationResult } from './narrative/event-classifier';
export { ArtifactScope, SourceProvider, SourceTier, ExtractionMethod, KnowledgeState, ArtifactEnvelope, SourceMetadata, ExtractionMetadata, MissingArtifact, OilPricesArtifact, GasPricesEuropeArtifact, CommodityPricesArtifact, FxRatesArtifact, ShippingRatesArtifact, GlobalRiskEventsTimelineArtifact, SanctionsPolicyUpdateArtifact, TradeFlowSnapshotArtifact, EconomicPressureIndicatorsArtifact, PeaceProcessStatusArtifact, MediatorActivityArtifact, OfficialStatementsArtifact, TreatyTextReferenceArtifact, DiplomaticEventsTimelineArtifact, BattlefieldTrendSummaryArtifact, FrontlineSnapshotArtifact, ForceGenerationSignalsArtifact, WeaponsTransferStatusArtifact, StrikeCampaignSummaryArtifact, DomesticUnrestSignalsArtifact, EliteFractureSignalsArtifact, ElectionCalendarArtifact, LegislativeActionsArtifact, RefugeeFlowSnapshotArtifact, HumanitarianAccessStatusArtifact, CivilianHarmReportsSummaryArtifact, HistoricalPrecedentSummaryArtifact, AnalogTimelineStatsArtifact, BaseRateDataArtifact, ARTIFACT_SCHEMAS_V2 as ARTIFACT_SCHEMAS, GlobalFullSetArtifactType, validateArtifactV2 as validateArtifact, isArtifactStaleV2 as isArtifactStale, getArtifactKey, createBlankEnvelope } from './narrative/artifact-schemas';
export type { ArtifactScopeType, SourceProviderType, SourceTierType, ExtractionMethodType, KnowledgeStateType, ArtifactEnvelopeType, SourceMetadataType, ExtractionMetadataType, MissingArtifactType, GlobalFullSetArtifactTypeEnum } from './narrative/artifact-schemas';
export { QUERY_TEMPLATES, getQueryTemplate, compileQuery, getTemplatesForArtifact, getRecommendedTemplatesForEventClass } from './narrative/query-templates';
export type { QueryTemplate, QueryTemplateId, QueryTemplateParams } from './narrative/query-templates';
export { INFORMATION_BLUEPRINTS_V2 as INFORMATION_BLUEPRINTS, getBlueprintV2 as getBlueprint, getRequiredTasks, getAllTasks, createMarketContext } from './narrative/information-blueprints';
export type { RetrievalTask, MarketContext, InformationBlueprintV2 as InformationBlueprint } from './narrative/information-blueprints';
export { checkArtifactAvailabilityV2 as checkArtifactAvailability, checkAllArtifactsV2 as checkAllArtifacts, checkGlobalBuckets, getGlobalArtifact, getLatestGlobalArtifact, getGlobalArtifactHistory, formatMissingDataForNarrative, getMarketArtifactsV2 as getMarketArtifacts, clearMarketArtifactsV2 as clearMarketArtifacts } from './narrative/artifact-availability';
export type { ArtifactAvailabilityResultV2 as ArtifactAvailabilityResult, AvailabilityCheckResultV2 as AvailabilityCheckResult } from './narrative/artifact-availability';
export { executeTask, executeAllTasks, storeArtifactV2 as storeArtifact, getCachedArtifact, getProvider, LLMRetrievalProvider, ValyuRetrievalProvider, ManualDataProvider } from './narrative/artifact-retriever';
export type { RetrievalProvider, RetrievalConstraints, RetrievalResponse, SourceDocument, TaskResult, BatchRetrievalResultV2 as BatchRetrievalResult } from './narrative/artifact-retriever';
export { FRESHNESS_LANGUAGE, NARRATOR_FACT_GROUNDING_RULES, QUERY_FORBIDDEN_WORDS, QUERY_TEMPLATE_RULES, ARTIFACT_FACTUAL_FIELDS, ARTIFACT_CAREFUL_FIELDS, ARTIFACT_VALUE_RULES, MISSINGDATA_RULES, validateQueryNoPrediction, validateMissingDataEntry, checkRedFlags } from './narrative/red-flag-guards';
export type { RedFlagCheckResult } from './narrative/red-flag-guards';
export { analyzeGapsDeterministic, detectContradictions, runFullGapCheck, getDomainIndicatorMap } from './narrative/critic-gap-check';
export type { ArtifactGap, ArtifactContradiction, MissingIndicatorFamily, GapCheckResult } from './narrative/critic-gap-check';
export { validateTextField, validateNarrative, containsForbiddenContent, sanitizeText, logValidationResult } from './narrative/forbidden-language-validator';
export type { ValidationViolation, ValidationResult } from './narrative/forbidden-language-validator';
export { generateContextualNarrative, storeNarrative, getNarrative } from './narrative/contextual-narrator';
export type { NarratorInput, ContextualNarrative, NarratorResult } from './narrative/contextual-narrator';
export { generateNarrativePipeline, generateNarrative, generateNarrativesForRegion } from './narrative/generateNarrativePipeline';
export type { PipelineInput, PipelineResult, AuditRecord } from './narrative/generateNarrativePipeline';
//# sourceMappingURL=index.d.ts.map