"use strict";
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
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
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
exports.getOsintIngestionStats = exports.injectBadSinkTest = exports.scheduledBadSinkAlert = exports.migrationStatus = exports.checkBadSinks = exports.nonCanonicalSinkDetector = exports.triggerDailySummary = exports.ingestionStats = exports.sloFreshnessCheck = exports.dailyIngestionSummary = exports.getProofStatus = exports.runDataHygiene = exports.hygieneOsintSources = exports.hygieneMarketTimestamps = exports.diagPrecursorTier = exports.probeAssessment = exports.batchDeepAssessV4 = exports.deepAssessV4 = exports.opsRunAssessments = exports.getMarketAssessment = exports.createPortalSession = exports.checkSubscription = exports.stripeWebhook = exports.createCheckoutSession = exports.rotateApiKey = exports.getNewApiKey = exports.quickHealthCheck = exports.ping = exports.scheduledAnalysisIngestion = exports.scheduledNewsIngestion = exports.scheduledWireIngestion = exports.scheduledTelegramIngestion = exports.scheduledMtprotoIngestion = exports.runReplayBatch = exports.runReplay = exports.getMarketOutcome = exports.resolveMarketOutcome = exports.runEvaluation = exports.recordAssessmentRun = exports.testRecordRun = exports.triggerDailyMetrics = exports.weeklyEvaluation = exports.aggregateDailyMetrics = exports.scheduledMarkerCleanup = exports.parsePostHandler = exports.telegramWebhook = exports.parseTelegramProxy = exports.recordHeartbeat = exports.getPipelineAudit = exports.getSystemHealth = void 0;
exports.ArtifactEnvelope = exports.KnowledgeState = exports.ExtractionMethod = exports.SourceTier = exports.SourceProvider = exports.ArtifactScope = exports.mapEpistemicToNarrativeClass = exports.classifyMarketEvent = exports.updateRuntimeConfigHttp = exports.updateRuntimeConfig = exports.getApplicablePrior = exports.getActorArchetype = exports.ACTOR_ARCHETYPE_MAP = exports.NON_STATE_ARCHETYPES = exports.STATE_ARCHETYPES = exports.runGateTests = exports.runTestInjection = exports.createKeywordTestPackets = exports.createTestPacket = exports.listPhase24Proposals = exports.getPhase24Proposal = exports.writePhase24Proposal = exports.detectRoleType = exports.getMatchedKeyword = exports.containsStructuralKeyword = exports.validatePacket = exports.generatePhase24ProposalId = exports.generateWorldModelProposalFromOsint = exports.STRUCTURAL_KEYWORDS = exports.PHASE_24_VERSION = exports.PHASE_24_STORAGE_PATH = exports.phase24 = exports.NEAR_EXPIRY_THRESHOLD_HOURS = exports.DECAY_EXPONENT_BY_CLASS = exports.HIGH_IMPACT_EVENT_CLASSES = exports.EPISTEMIC_PRIORS = exports.projectEpistemicProbability = exports.evaluateEpistemicGate = exports.computeEpistemicStats = exports.classifyEventClass = exports.applyTemporalDecay = exports.applyEpistemicGuardrails = exports.clampProbability = exports.inferDominantOutcome = exports.inferActorFromRegion = exports.extractPrimaryActor = exports.inferMarketType = exports.runV4Assessment = exports.scheduledFinalizeExpiredMarkets = exports.finalizeExpiredMarketsHttp = void 0;
exports.checkAllArtifacts = exports.checkArtifactAvailability = exports.createMarketContext = exports.getAllTasks = exports.getRequiredTasks = exports.getBlueprint = exports.INFORMATION_BLUEPRINTS = exports.getRecommendedTemplatesForEventClass = exports.getTemplatesForArtifact = exports.compileQuery = exports.getQueryTemplate = exports.QUERY_TEMPLATES = exports.createBlankEnvelope = exports.getArtifactKey = exports.isArtifactStale = exports.validateArtifact = exports.GlobalFullSetArtifactType = exports.ARTIFACT_SCHEMAS = exports.BaseRateDataArtifact = exports.AnalogTimelineStatsArtifact = exports.HistoricalPrecedentSummaryArtifact = exports.CivilianHarmReportsSummaryArtifact = exports.HumanitarianAccessStatusArtifact = exports.RefugeeFlowSnapshotArtifact = exports.LegislativeActionsArtifact = exports.ElectionCalendarArtifact = exports.EliteFractureSignalsArtifact = exports.DomesticUnrestSignalsArtifact = exports.StrikeCampaignSummaryArtifact = exports.WeaponsTransferStatusArtifact = exports.ForceGenerationSignalsArtifact = exports.FrontlineSnapshotArtifact = exports.BattlefieldTrendSummaryArtifact = exports.DiplomaticEventsTimelineArtifact = exports.TreatyTextReferenceArtifact = exports.OfficialStatementsArtifact = exports.MediatorActivityArtifact = exports.PeaceProcessStatusArtifact = exports.EconomicPressureIndicatorsArtifact = exports.TradeFlowSnapshotArtifact = exports.SanctionsPolicyUpdateArtifact = exports.GlobalRiskEventsTimelineArtifact = exports.ShippingRatesArtifact = exports.FxRatesArtifact = exports.CommodityPricesArtifact = exports.GasPricesEuropeArtifact = exports.OilPricesArtifact = exports.MissingArtifact = exports.ExtractionMetadata = exports.SourceMetadata = void 0;
exports.APPOINTMENT_INDICATORS = exports.hasRemovalIndicator = exports.hasAppointmentIndicator = exports.isProvisionalAppointment = exports.detectProposalType = exports.isValidStatusTransition = exports.isValidProposalType = exports.VALID_PROPOSAL_TYPES = exports.PROPOSAL_EMISSION_RELIABILITY_THRESHOLD = exports.generateNarrativesForRegion = exports.generateNarrative = exports.generateNarrativePipeline = exports.getNarrative = exports.storeNarrative = exports.generateContextualNarrative = exports.logValidationResult = exports.sanitizeText = exports.containsForbiddenContent = exports.validateNarrative = exports.validateTextField = exports.getDomainIndicatorMap = exports.runFullGapCheck = exports.detectContradictions = exports.analyzeGapsDeterministic = exports.checkRedFlags = exports.validateMissingDataEntry = exports.validateQueryNoPrediction = exports.MISSINGDATA_RULES = exports.ARTIFACT_VALUE_RULES = exports.ARTIFACT_CAREFUL_FIELDS = exports.ARTIFACT_FACTUAL_FIELDS = exports.QUERY_TEMPLATE_RULES = exports.QUERY_FORBIDDEN_WORDS = exports.NARRATOR_FACT_GROUNDING_RULES = exports.FRESHNESS_LANGUAGE = exports.ManualDataProvider = exports.ValyuRetrievalProvider = exports.LLMRetrievalProvider = exports.getProvider = exports.getCachedArtifact = exports.storeArtifact = exports.executeAllTasks = exports.executeTask = exports.clearMarketArtifacts = exports.getMarketArtifacts = exports.formatMissingDataForNarrative = exports.getGlobalArtifactHistory = exports.getLatestGlobalArtifact = exports.getGlobalArtifact = exports.checkGlobalBuckets = void 0;
exports.marketAttribution = exports.testGuardBlocking = exports.runPhase25IntegrationTest = exports.assertGuardActive = exports.guardedWorldModelWrite = exports.isInPromotionContext = exports.PHASE_25_PROMOTION_LOG_PATH = exports.hasProposalBeenPromoted = exports.listRecentPromotions = exports.getPromotionHistoryForProposal = exports.getPromotionLog = exports.promoteWorldModelProposal = exports.phase25 = exports.getProposalsForAssessmentContext = exports.formatLeadershipForNarrative = exports.getEffectiveLeadership = exports.hasRoleChangeProposal = exports.getRelevantProposals = exports.PROPOSAL_TYPE_DESCRIPTIONS = exports.PROPOSAL_LANGUAGE = exports.generateProposalContextBlock = exports.generateProposalReference = exports.findStaleClaims = exports.getPromotionState = exports.markPromotionFailed = exports.markPromotionApplied = exports.claimPromotion = exports.executeAction = exports.validatePreparedAction = exports.validateProposalForPromotion = exports.promoteProposal = exports.executePromotion = exports.getRecentAuditEntries = exports.getProposalAuditLog = exports.writeAuditLog = exports.getProposalStoragePath = exports.checkDuplicateProposal = exports.getPendingProposals = exports.getProposalsByCountry = exports.updateProposalStatus = exports.getProposal = exports.writeProposal = exports.assessConfidence = exports.generateContentHash = exports.generateProposalId = exports.tryGenerateProposal = exports.PROVISIONAL_INDICATORS = exports.TERRITORIAL_INDICATORS = exports.REGIME_CHANGE_INDICATORS = exports.REMOVAL_INDICATORS = void 0;
exports.DISCLAIMER_TEXT = exports.BUILDER_TAG = exports.validateRationale = exports.generatePolymarketUrl = exports.recordHandoff = exports.formatAssessment = exports.createAssessment = void 0;
// ============================================================
// HEALTH MODULE (SAFE - lightweight, read-only)
// ============================================================
var health_1 = require("./modules/health");
Object.defineProperty(exports, "getSystemHealth", { enumerable: true, get: function () { return health_1.getSystemHealth; } });
Object.defineProperty(exports, "getPipelineAudit", { enumerable: true, get: function () { return health_1.getPipelineAudit; } });
Object.defineProperty(exports, "recordHeartbeat", { enumerable: true, get: function () { return health_1.recordHeartbeat; } });
// ============================================================
// TELEGRAM PARSE PROXY (thin proxy, no hardening imports)
// ============================================================
var parse_telegram_proxy_1 = require("./parse-telegram-proxy");
Object.defineProperty(exports, "parseTelegramProxy", { enumerable: true, get: function () { return parse_telegram_proxy_1.parseTelegramProxy; } });
// ============================================================
// TELEGRAM WEBHOOK (Bot receives forwarded messages)
// ============================================================
var telegram_webhook_1 = require("./telegram-webhook");
Object.defineProperty(exports, "telegramWebhook", { enumerable: true, get: function () { return telegram_webhook_1.telegramWebhook; } });
// ============================================================
// TELEGRAM POST PARSER (Parses t.me links for map editor)
// ============================================================
var parse_post_1 = require("./parse-post");
Object.defineProperty(exports, "parsePostHandler", { enumerable: true, get: function () { return parse_post_1.parsePostHandler; } });
// ============================================================
// SCHEDULED MARKER CLEANUP (Daily TTL enforcement)
// ============================================================
var scheduled_marker_cleanup_1 = require("./scheduled-marker-cleanup");
Object.defineProperty(exports, "scheduledMarkerCleanup", { enumerable: true, get: function () { return scheduled_marker_cleanup_1.scheduledMarkerCleanup; } });
// ============================================================
// TIER-1 REPLAY & OBSERVABILITY MODULE
// Observe-only backtesting, drift monitoring, and evaluation
// ============================================================
var replay_1 = require("./modules/replay");
// Scheduled jobs
Object.defineProperty(exports, "aggregateDailyMetrics", { enumerable: true, get: function () { return replay_1.aggregateDailyMetrics; } });
Object.defineProperty(exports, "weeklyEvaluation", { enumerable: true, get: function () { return replay_1.weeklyEvaluation; } });
Object.defineProperty(exports, "triggerDailyMetrics", { enumerable: true, get: function () { return replay_1.triggerDailyMetrics; } });
Object.defineProperty(exports, "testRecordRun", { enumerable: true, get: function () { return replay_1.testRecordRun; } });
// Drift monitoring
Object.defineProperty(exports, "recordAssessmentRun", { enumerable: true, get: function () { return replay_1.recordAssessmentRun; } });
// Evaluation
Object.defineProperty(exports, "runEvaluation", { enumerable: true, get: function () { return replay_1.runEvaluation; } });
// Outcome store
Object.defineProperty(exports, "resolveMarketOutcome", { enumerable: true, get: function () { return replay_1.resolveMarketOutcome; } });
Object.defineProperty(exports, "getMarketOutcome", { enumerable: true, get: function () { return replay_1.getMarketOutcome; } });
// Replay engine
Object.defineProperty(exports, "runReplay", { enumerable: true, get: function () { return replay_1.runReplay; } });
Object.defineProperty(exports, "runReplayBatch", { enumerable: true, get: function () { return replay_1.runReplayBatch; } });
// ============================================================
// SCRAPERS MODULE - Daily ISW/Intel Ingestion
// ============================================================
var scheduledMtprotoIngestion_1 = require("./modules/unified-ingestion/schedulers/scheduledMtprotoIngestion");
Object.defineProperty(exports, "scheduledMtprotoIngestion", { enumerable: true, get: function () { return scheduledMtprotoIngestion_1.scheduledMtprotoIngestion; } });
// ============================================================
// TELEGRAM REQUEST SCHEDULER — CRITICAL FOR MTPROTO INGESTION
// This enqueues requests for Pi to fetch. Without this, MTProto has no work.
// ============================================================
var scheduledTelegramIngestion_1 = require("./modules/unified-ingestion/schedulers/scheduledTelegramIngestion");
Object.defineProperty(exports, "scheduledTelegramIngestion", { enumerable: true, get: function () { return scheduledTelegramIngestion_1.scheduledTelegramIngestion; } });
// ============================================================
// UNIFIED INGESTION SCHEDULERS — CANONICAL WRITE PATH
// These MUST be exported to ensure deployed functions use current code
// ============================================================
var schedulers_1 = require("./modules/unified-ingestion/schedulers");
Object.defineProperty(exports, "scheduledWireIngestion", { enumerable: true, get: function () { return schedulers_1.scheduledWireIngestion; } });
Object.defineProperty(exports, "scheduledNewsIngestion", { enumerable: true, get: function () { return schedulers_1.scheduledNewsIngestion; } });
Object.defineProperty(exports, "scheduledAnalysisIngestion", { enumerable: true, get: function () { return schedulers_1.scheduledAnalysisIngestion; } });
// ============================================================
// VALIDATION MODULE - Basic health/ping (SAFE)
// ============================================================
var validation_1 = require("./modules/validation");
Object.defineProperty(exports, "ping", { enumerable: true, get: function () { return validation_1.ping; } });
Object.defineProperty(exports, "quickHealthCheck", { enumerable: true, get: function () { return validation_1.quickHealthCheck; } });
// ============================================================
// API KEY MANAGEMENT (v1 - lightweight)
// ============================================================
var apiKeyEndpoints_1 = require("./api/keys/apiKeyEndpoints");
Object.defineProperty(exports, "getNewApiKey", { enumerable: true, get: function () { return apiKeyEndpoints_1.getNewApiKey; } });
Object.defineProperty(exports, "rotateApiKey", { enumerable: true, get: function () { return apiKeyEndpoints_1.rotateApiKey; } });
// ============================================================
// STRIPE MODULE - Payment processing (v1)
// Required for API key auto-mint
// ============================================================
var stripe_1 = require("./modules/stripe");
Object.defineProperty(exports, "createCheckoutSession", { enumerable: true, get: function () { return stripe_1.createCheckoutSession; } });
Object.defineProperty(exports, "stripeWebhook", { enumerable: true, get: function () { return stripe_1.stripeWebhook; } });
Object.defineProperty(exports, "checkSubscription", { enumerable: true, get: function () { return stripe_1.checkSubscription; } });
Object.defineProperty(exports, "createPortalSession", { enumerable: true, get: function () { return stripe_1.createPortalSession; } });
var getMarketAssessment_1 = require("./api/public/getMarketAssessment");
Object.defineProperty(exports, "getMarketAssessment", { enumerable: true, get: function () { return getMarketAssessment_1.getMarketAssessment; } });
// ═══════════════════════════════════════════════════════════════
// OPS-ONLY ENDPOINTS (Control Plane)
// ═══════════════════════════════════════════════════════════════
var opsRunAssessments_1 = require("./api/ops/opsRunAssessments");
Object.defineProperty(exports, "opsRunAssessments", { enumerable: true, get: function () { return opsRunAssessments_1.opsRunAssessments; } });
// ═══════════════════════════════════════════════════════════════
// DEEP ASSESSMENT V4 (Two-Phase Architecture)
// ═══════════════════════════════════════════════════════════════
var deep_assessment_v4_1 = require("./modules/deep-assessment-v4");
Object.defineProperty(exports, "deepAssessV4", { enumerable: true, get: function () { return deep_assessment_v4_1.deepAssessV4; } });
Object.defineProperty(exports, "batchDeepAssessV4", { enumerable: true, get: function () { return deep_assessment_v4_1.batchDeepAssessV4; } });
// ═══════════════════════════════════════════════════════════════
// PROBE MODE (Lightweight Pre-Assessment Gate)
// ═══════════════════════════════════════════════════════════════
var endpoint_1 = require("./modules/probe-mode/endpoint");
Object.defineProperty(exports, "probeAssessment", { enumerable: true, get: function () { return endpoint_1.probeAssessment; } });
// ═══════════════════════════════════════════════════════════════
// PRECURSOR TIER DIAGNOSTIC (No LLM call, safe for testing)
// ═══════════════════════════════════════════════════════════════
var diag_precursor_tier_1 = require("./modules/precursor/diag-precursor-tier");
Object.defineProperty(exports, "diagPrecursorTier", { enumerable: true, get: function () { return diag_precursor_tier_1.diagPrecursorTier; } });
// ═══════════════════════════════════════════════════════════════
// DATA HYGIENE ENDPOINTS (One-time maintenance tasks)
// ═══════════════════════════════════════════════════════════════
var hygiene_endpoint_1 = require("./modules/precursor/hygiene-endpoint");
Object.defineProperty(exports, "hygieneMarketTimestamps", { enumerable: true, get: function () { return hygiene_endpoint_1.hygieneMarketTimestamps; } });
Object.defineProperty(exports, "hygieneOsintSources", { enumerable: true, get: function () { return hygiene_endpoint_1.hygieneOsintSources; } });
Object.defineProperty(exports, "runDataHygiene", { enumerable: true, get: function () { return hygiene_endpoint_1.runDataHygiene; } });
// Timestamps / Verification
var timestamps_1 = require("./modules/timestamps");
Object.defineProperty(exports, "getProofStatus", { enumerable: true, get: function () { return timestamps_1.getProofStatusFunction; } });
//skips
__exportStar(require("./modules/assessments"), exports);
var dailyIngestionSummary_1 = require("./alerts/dailyIngestionSummary");
Object.defineProperty(exports, "dailyIngestionSummary", { enumerable: true, get: function () { return dailyIngestionSummary_1.dailyIngestionSummary; } });
Object.defineProperty(exports, "sloFreshnessCheck", { enumerable: true, get: function () { return dailyIngestionSummary_1.sloFreshnessCheck; } });
Object.defineProperty(exports, "ingestionStats", { enumerable: true, get: function () { return dailyIngestionSummary_1.ingestionStats; } });
Object.defineProperty(exports, "triggerDailySummary", { enumerable: true, get: function () { return dailyIngestionSummary_1.triggerDailySummary; } });
// NEW: Bad sink detector
var nonCanonicalSinkDetector_1 = require("./alerts/nonCanonicalSinkDetector");
Object.defineProperty(exports, "nonCanonicalSinkDetector", { enumerable: true, get: function () { return nonCanonicalSinkDetector_1.nonCanonicalSinkDetector; } });
Object.defineProperty(exports, "checkBadSinks", { enumerable: true, get: function () { return nonCanonicalSinkDetector_1.checkBadSinks; } });
Object.defineProperty(exports, "migrationStatus", { enumerable: true, get: function () { return nonCanonicalSinkDetector_1.migrationStatus; } });
// Discord-only bad sink sentinel (scheduled, no HTTP)
var discordBadSinkAlert_1 = require("./alerts/discordBadSinkAlert");
Object.defineProperty(exports, "scheduledBadSinkAlert", { enumerable: true, get: function () { return discordBadSinkAlert_1.scheduledBadSinkAlert; } });
var nonCanonicalSinkDetector_2 = require("./alerts/nonCanonicalSinkDetector");
Object.defineProperty(exports, "injectBadSinkTest", { enumerable: true, get: function () { return nonCanonicalSinkDetector_2.injectBadSinkTest; } });
// ============================================================
// OSINT INGESTION STATS (Observability endpoint)
// ============================================================
var getOsintIngestionStats_1 = require("./ops/getOsintIngestionStats");
Object.defineProperty(exports, "getOsintIngestionStats", { enumerable: true, get: function () { return getOsintIngestionStats_1.getOsintIngestionStats; } });
// ============================================================
// EXPIRED MARKET FINALIZATION (Temporal Gate)
// ============================================================
var finalize_expired_markets_1 = require("./modules/finalize-expired-markets");
Object.defineProperty(exports, "finalizeExpiredMarketsHttp", { enumerable: true, get: function () { return finalize_expired_markets_1.finalizeExpiredMarketsHttp; } });
Object.defineProperty(exports, "scheduledFinalizeExpiredMarkets", { enumerable: true, get: function () { return finalize_expired_markets_1.scheduledFinalizeExpiredMarkets; } });
// Re-export core functions
var deep_assessment_v4_2 = require("./modules/deep-assessment-v4");
Object.defineProperty(exports, "runV4Assessment", { enumerable: true, get: function () { return deep_assessment_v4_2.runV4Assessment; } });
Object.defineProperty(exports, "inferMarketType", { enumerable: true, get: function () { return deep_assessment_v4_2.inferMarketType; } });
Object.defineProperty(exports, "extractPrimaryActor", { enumerable: true, get: function () { return deep_assessment_v4_2.extractPrimaryActor; } });
Object.defineProperty(exports, "inferActorFromRegion", { enumerable: true, get: function () { return deep_assessment_v4_2.inferActorFromRegion; } });
Object.defineProperty(exports, "inferDominantOutcome", { enumerable: true, get: function () { return deep_assessment_v4_2.inferDominantOutcome; } });
Object.defineProperty(exports, "clampProbability", { enumerable: true, get: function () { return deep_assessment_v4_2.clampProbability; } });
// Re-export epistemic guardrails
var epistemic_guardrails_1 = require("./modules/epistemic-guardrails");
Object.defineProperty(exports, "applyEpistemicGuardrails", { enumerable: true, get: function () { return epistemic_guardrails_1.applyEpistemicGuardrails; } });
Object.defineProperty(exports, "applyTemporalDecay", { enumerable: true, get: function () { return epistemic_guardrails_1.applyTemporalDecay; } });
Object.defineProperty(exports, "classifyEventClass", { enumerable: true, get: function () { return epistemic_guardrails_1.classifyEventClass; } });
Object.defineProperty(exports, "computeEpistemicStats", { enumerable: true, get: function () { return epistemic_guardrails_1.computeEpistemicStats; } });
Object.defineProperty(exports, "evaluateEpistemicGate", { enumerable: true, get: function () { return epistemic_guardrails_1.evaluateEpistemicGate; } });
Object.defineProperty(exports, "projectEpistemicProbability", { enumerable: true, get: function () { return epistemic_guardrails_1.projectEpistemicProbability; } });
Object.defineProperty(exports, "EPISTEMIC_PRIORS", { enumerable: true, get: function () { return epistemic_guardrails_1.EPISTEMIC_PRIORS; } });
Object.defineProperty(exports, "HIGH_IMPACT_EVENT_CLASSES", { enumerable: true, get: function () { return epistemic_guardrails_1.HIGH_IMPACT_EVENT_CLASSES; } });
Object.defineProperty(exports, "DECAY_EXPONENT_BY_CLASS", { enumerable: true, get: function () { return epistemic_guardrails_1.DECAY_EXPONENT_BY_CLASS; } });
Object.defineProperty(exports, "NEAR_EXPIRY_THRESHOLD_HOURS", { enumerable: true, get: function () { return epistemic_guardrails_1.NEAR_EXPIRY_THRESHOLD_HOURS; } });
// Namespace export (recommended)
exports.phase24 = __importStar(require("./modules/world-model-proposals/phase-2-4-osint"));
// Direct exports
var phase_2_4_osint_1 = require("./modules/world-model-proposals/phase-2-4-osint");
// Constants
Object.defineProperty(exports, "PHASE_24_STORAGE_PATH", { enumerable: true, get: function () { return phase_2_4_osint_1.PHASE_24_STORAGE_PATH; } });
Object.defineProperty(exports, "PHASE_24_VERSION", { enumerable: true, get: function () { return phase_2_4_osint_1.PHASE_24_VERSION; } });
Object.defineProperty(exports, "STRUCTURAL_KEYWORDS", { enumerable: true, get: function () { return phase_2_4_osint_1.STRUCTURAL_KEYWORDS; } });
// Generator
Object.defineProperty(exports, "generateWorldModelProposalFromOsint", { enumerable: true, get: function () { return phase_2_4_osint_1.generateWorldModelProposalFromOsint; } });
Object.defineProperty(exports, "generatePhase24ProposalId", { enumerable: true, get: function () { return phase_2_4_osint_1.generateProposalId; } });
Object.defineProperty(exports, "validatePacket", { enumerable: true, get: function () { return phase_2_4_osint_1.validatePacket; } });
// Keyword matching
Object.defineProperty(exports, "containsStructuralKeyword", { enumerable: true, get: function () { return phase_2_4_osint_1.containsStructuralKeyword; } });
Object.defineProperty(exports, "getMatchedKeyword", { enumerable: true, get: function () { return phase_2_4_osint_1.getMatchedKeyword; } });
Object.defineProperty(exports, "detectRoleType", { enumerable: true, get: function () { return phase_2_4_osint_1.detectRoleType; } });
// Storage
Object.defineProperty(exports, "writePhase24Proposal", { enumerable: true, get: function () { return phase_2_4_osint_1.writePhase24Proposal; } });
Object.defineProperty(exports, "getPhase24Proposal", { enumerable: true, get: function () { return phase_2_4_osint_1.getPhase24Proposal; } });
Object.defineProperty(exports, "listPhase24Proposals", { enumerable: true, get: function () { return phase_2_4_osint_1.listPhase24Proposals; } });
// Testing
Object.defineProperty(exports, "createTestPacket", { enumerable: true, get: function () { return phase_2_4_osint_1.createTestPacket; } });
Object.defineProperty(exports, "createKeywordTestPackets", { enumerable: true, get: function () { return phase_2_4_osint_1.createKeywordTestPackets; } });
Object.defineProperty(exports, "runTestInjection", { enumerable: true, get: function () { return phase_2_4_osint_1.runTestInjection; } });
Object.defineProperty(exports, "runGateTests", { enumerable: true, get: function () { return phase_2_4_osint_1.runGateTests; } });
// Re-export archetype priors
var archetype_priors_1 = require("./modules/archetype-priors");
Object.defineProperty(exports, "STATE_ARCHETYPES", { enumerable: true, get: function () { return archetype_priors_1.STATE_ARCHETYPES; } });
Object.defineProperty(exports, "NON_STATE_ARCHETYPES", { enumerable: true, get: function () { return archetype_priors_1.NON_STATE_ARCHETYPES; } });
Object.defineProperty(exports, "ACTOR_ARCHETYPE_MAP", { enumerable: true, get: function () { return archetype_priors_1.ACTOR_ARCHETYPE_MAP; } });
Object.defineProperty(exports, "getActorArchetype", { enumerable: true, get: function () { return archetype_priors_1.getActorArchetype; } });
Object.defineProperty(exports, "getApplicablePrior", { enumerable: true, get: function () { return archetype_priors_1.getApplicablePrior; } });
var updateRuntimeConfig_1 = require("./api/updateRuntimeConfig");
Object.defineProperty(exports, "updateRuntimeConfig", { enumerable: true, get: function () { return updateRuntimeConfig_1.updateRuntimeConfig; } });
var updateRuntimeConfigHttp_1 = require("./api/updateRuntimeConfigHttp");
Object.defineProperty(exports, "updateRuntimeConfigHttp", { enumerable: true, get: function () { return updateRuntimeConfigHttp_1.updateRuntimeConfigHttp; } });
var event_classifier_1 = require("./narrative/event-classifier");
Object.defineProperty(exports, "classifyMarketEvent", { enumerable: true, get: function () { return event_classifier_1.classifyMarketEvent; } });
Object.defineProperty(exports, "mapEpistemicToNarrativeClass", { enumerable: true, get: function () { return event_classifier_1.mapEpistemicToNarrativeClass; } });
// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT SCHEMAS (Global Full Set)
// ═══════════════════════════════════════════════════════════════════════════════
var artifact_schemas_1 = require("./narrative/artifact-schemas");
// Core enums
Object.defineProperty(exports, "ArtifactScope", { enumerable: true, get: function () { return artifact_schemas_1.ArtifactScope; } });
Object.defineProperty(exports, "SourceProvider", { enumerable: true, get: function () { return artifact_schemas_1.SourceProvider; } });
Object.defineProperty(exports, "SourceTier", { enumerable: true, get: function () { return artifact_schemas_1.SourceTier; } });
Object.defineProperty(exports, "ExtractionMethod", { enumerable: true, get: function () { return artifact_schemas_1.ExtractionMethod; } });
Object.defineProperty(exports, "KnowledgeState", { enumerable: true, get: function () { return artifact_schemas_1.KnowledgeState; } });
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
var query_templates_1 = require("./narrative/query-templates");
Object.defineProperty(exports, "QUERY_TEMPLATES", { enumerable: true, get: function () { return query_templates_1.QUERY_TEMPLATES; } });
Object.defineProperty(exports, "getQueryTemplate", { enumerable: true, get: function () { return query_templates_1.getQueryTemplate; } });
Object.defineProperty(exports, "compileQuery", { enumerable: true, get: function () { return query_templates_1.compileQuery; } });
Object.defineProperty(exports, "getTemplatesForArtifact", { enumerable: true, get: function () { return query_templates_1.getTemplatesForArtifact; } });
Object.defineProperty(exports, "getRecommendedTemplatesForEventClass", { enumerable: true, get: function () { return query_templates_1.getRecommendedTemplatesForEventClass; } });
// ═══════════════════════════════════════════════════════════════════════════════
// INFORMATION BLUEPRINTS
// ═══════════════════════════════════════════════════════════════════════════════
var information_blueprints_1 = require("./narrative/information-blueprints");
Object.defineProperty(exports, "INFORMATION_BLUEPRINTS", { enumerable: true, get: function () { return information_blueprints_1.INFORMATION_BLUEPRINTS_V2; } });
Object.defineProperty(exports, "getBlueprint", { enumerable: true, get: function () { return information_blueprints_1.getBlueprintV2; } });
Object.defineProperty(exports, "getRequiredTasks", { enumerable: true, get: function () { return information_blueprints_1.getRequiredTasks; } });
Object.defineProperty(exports, "getAllTasks", { enumerable: true, get: function () { return information_blueprints_1.getAllTasks; } });
Object.defineProperty(exports, "createMarketContext", { enumerable: true, get: function () { return information_blueprints_1.createMarketContext; } });
// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT AVAILABILITY
// ═══════════════════════════════════════════════════════════════════════════════
var artifact_availability_1 = require("./narrative/artifact-availability");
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
var artifact_retriever_1 = require("./narrative/artifact-retriever");
Object.defineProperty(exports, "executeTask", { enumerable: true, get: function () { return artifact_retriever_1.executeTask; } });
Object.defineProperty(exports, "executeAllTasks", { enumerable: true, get: function () { return artifact_retriever_1.executeAllTasks; } });
Object.defineProperty(exports, "storeArtifact", { enumerable: true, get: function () { return artifact_retriever_1.storeArtifactV2; } });
Object.defineProperty(exports, "getCachedArtifact", { enumerable: true, get: function () { return artifact_retriever_1.getCachedArtifact; } });
Object.defineProperty(exports, "getProvider", { enumerable: true, get: function () { return artifact_retriever_1.getProvider; } });
Object.defineProperty(exports, "LLMRetrievalProvider", { enumerable: true, get: function () { return artifact_retriever_1.LLMRetrievalProvider; } });
Object.defineProperty(exports, "ValyuRetrievalProvider", { enumerable: true, get: function () { return artifact_retriever_1.ValyuRetrievalProvider; } });
Object.defineProperty(exports, "ManualDataProvider", { enumerable: true, get: function () { return artifact_retriever_1.ManualDataProvider; } });
// ═══════════════════════════════════════════════════════════════════════════════
// RED FLAG GUARDS
// ═══════════════════════════════════════════════════════════════════════════════
var red_flag_guards_1 = require("./narrative/red-flag-guards");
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
var critic_gap_check_1 = require("./narrative/critic-gap-check");
Object.defineProperty(exports, "analyzeGapsDeterministic", { enumerable: true, get: function () { return critic_gap_check_1.analyzeGapsDeterministic; } });
Object.defineProperty(exports, "detectContradictions", { enumerable: true, get: function () { return critic_gap_check_1.detectContradictions; } });
Object.defineProperty(exports, "runFullGapCheck", { enumerable: true, get: function () { return critic_gap_check_1.runFullGapCheck; } });
Object.defineProperty(exports, "getDomainIndicatorMap", { enumerable: true, get: function () { return critic_gap_check_1.getDomainIndicatorMap; } });
// ═══════════════════════════════════════════════════════════════════════════════
// FORBIDDEN LANGUAGE VALIDATOR
// ═══════════════════════════════════════════════════════════════════════════════
var forbidden_language_validator_1 = require("./narrative/forbidden-language-validator");
Object.defineProperty(exports, "validateTextField", { enumerable: true, get: function () { return forbidden_language_validator_1.validateTextField; } });
Object.defineProperty(exports, "validateNarrative", { enumerable: true, get: function () { return forbidden_language_validator_1.validateNarrative; } });
Object.defineProperty(exports, "containsForbiddenContent", { enumerable: true, get: function () { return forbidden_language_validator_1.containsForbiddenContent; } });
Object.defineProperty(exports, "sanitizeText", { enumerable: true, get: function () { return forbidden_language_validator_1.sanitizeText; } });
Object.defineProperty(exports, "logValidationResult", { enumerable: true, get: function () { return forbidden_language_validator_1.logValidationResult; } });
// ═══════════════════════════════════════════════════════════════════════════════
// CONTEXTUAL NARRATOR
// ═══════════════════════════════════════════════════════════════════════════════
var contextual_narrator_1 = require("./narrative/contextual-narrator");
Object.defineProperty(exports, "generateContextualNarrative", { enumerable: true, get: function () { return contextual_narrator_1.generateContextualNarrative; } });
Object.defineProperty(exports, "storeNarrative", { enumerable: true, get: function () { return contextual_narrator_1.storeNarrative; } });
Object.defineProperty(exports, "getNarrative", { enumerable: true, get: function () { return contextual_narrator_1.getNarrative; } });
// ═══════════════════════════════════════════════════════════════════════════════
// PIPELINE ORCHESTRATOR
// ═══════════════════════════════════════════════════════════════════════════════
var generateNarrativePipeline_1 = require("./narrative/generateNarrativePipeline");
Object.defineProperty(exports, "generateNarrativePipeline", { enumerable: true, get: function () { return generateNarrativePipeline_1.generateNarrativePipeline; } });
Object.defineProperty(exports, "generateNarrative", { enumerable: true, get: function () { return generateNarrativePipeline_1.generateNarrative; } });
Object.defineProperty(exports, "generateNarrativesForRegion", { enumerable: true, get: function () { return generateNarrativePipeline_1.generateNarrativesForRegion; } });
var types_enums_1 = require("./modules/world-model-proposals/types-enums");
Object.defineProperty(exports, "PROPOSAL_EMISSION_RELIABILITY_THRESHOLD", { enumerable: true, get: function () { return types_enums_1.PROPOSAL_EMISSION_RELIABILITY_THRESHOLD; } });
Object.defineProperty(exports, "VALID_PROPOSAL_TYPES", { enumerable: true, get: function () { return types_enums_1.VALID_PROPOSAL_TYPES; } });
Object.defineProperty(exports, "isValidProposalType", { enumerable: true, get: function () { return types_enums_1.isValidProposalType; } });
Object.defineProperty(exports, "isValidStatusTransition", { enumerable: true, get: function () { return types_enums_1.isValidStatusTransition; } });
// Change Indicators
var change_indicators_1 = require("./modules/world-model-proposals/change-indicators");
Object.defineProperty(exports, "detectProposalType", { enumerable: true, get: function () { return change_indicators_1.detectProposalType; } });
Object.defineProperty(exports, "isProvisionalAppointment", { enumerable: true, get: function () { return change_indicators_1.isProvisionalAppointment; } });
Object.defineProperty(exports, "hasAppointmentIndicator", { enumerable: true, get: function () { return change_indicators_1.hasAppointmentIndicator; } });
Object.defineProperty(exports, "hasRemovalIndicator", { enumerable: true, get: function () { return change_indicators_1.hasRemovalIndicator; } });
Object.defineProperty(exports, "APPOINTMENT_INDICATORS", { enumerable: true, get: function () { return change_indicators_1.APPOINTMENT_INDICATORS; } });
Object.defineProperty(exports, "REMOVAL_INDICATORS", { enumerable: true, get: function () { return change_indicators_1.REMOVAL_INDICATORS; } });
Object.defineProperty(exports, "REGIME_CHANGE_INDICATORS", { enumerable: true, get: function () { return change_indicators_1.REGIME_CHANGE_INDICATORS; } });
Object.defineProperty(exports, "TERRITORIAL_INDICATORS", { enumerable: true, get: function () { return change_indicators_1.TERRITORIAL_INDICATORS; } });
Object.defineProperty(exports, "PROVISIONAL_INDICATORS", { enumerable: true, get: function () { return change_indicators_1.PROVISIONAL_INDICATORS; } });
// Proposal Generator
var proposal_generator_1 = require("./modules/world-model-proposals/proposal-generator");
Object.defineProperty(exports, "tryGenerateProposal", { enumerable: true, get: function () { return proposal_generator_1.tryGenerateProposal; } });
Object.defineProperty(exports, "generateProposalId", { enumerable: true, get: function () { return proposal_generator_1.generateProposalId; } });
Object.defineProperty(exports, "generateContentHash", { enumerable: true, get: function () { return proposal_generator_1.generateContentHash; } });
Object.defineProperty(exports, "assessConfidence", { enumerable: true, get: function () { return proposal_generator_1.assessConfidence; } });
// Proposal Storage
var proposal_storage_1 = require("./modules/world-model-proposals/proposal-storage");
Object.defineProperty(exports, "writeProposal", { enumerable: true, get: function () { return proposal_storage_1.writeProposal; } });
Object.defineProperty(exports, "getProposal", { enumerable: true, get: function () { return proposal_storage_1.getProposal; } });
Object.defineProperty(exports, "updateProposalStatus", { enumerable: true, get: function () { return proposal_storage_1.updateProposalStatus; } });
Object.defineProperty(exports, "getProposalsByCountry", { enumerable: true, get: function () { return proposal_storage_1.getProposalsByCountry; } });
Object.defineProperty(exports, "getPendingProposals", { enumerable: true, get: function () { return proposal_storage_1.getPendingProposals; } });
Object.defineProperty(exports, "checkDuplicateProposal", { enumerable: true, get: function () { return proposal_storage_1.checkDuplicateProposal; } });
Object.defineProperty(exports, "getProposalStoragePath", { enumerable: true, get: function () { return proposal_storage_1.getProposalStoragePath; } });
// Audit Log
var audit_log_1 = require("./modules/world-model-proposals/audit-log");
Object.defineProperty(exports, "writeAuditLog", { enumerable: true, get: function () { return audit_log_1.writeAuditLog; } });
Object.defineProperty(exports, "getProposalAuditLog", { enumerable: true, get: function () { return audit_log_1.getProposalAuditLog; } });
Object.defineProperty(exports, "getRecentAuditEntries", { enumerable: true, get: function () { return audit_log_1.getRecentAuditEntries; } });
// Promotion
var promotion_executor_1 = require("./modules/world-model-proposals/promotion-executor");
Object.defineProperty(exports, "executePromotion", { enumerable: true, get: function () { return promotion_executor_1.executePromotion; } });
Object.defineProperty(exports, "promoteProposal", { enumerable: true, get: function () { return promotion_executor_1.promoteProposal; } });
var promotion_validation_1 = require("./modules/world-model-proposals/promotion-validation");
Object.defineProperty(exports, "validateProposalForPromotion", { enumerable: true, get: function () { return promotion_validation_1.validateProposalForPromotion; } });
Object.defineProperty(exports, "validatePreparedAction", { enumerable: true, get: function () { return promotion_validation_1.validatePreparedAction; } });
var action_executors_1 = require("./modules/world-model-proposals/action-executors");
Object.defineProperty(exports, "executeAction", { enumerable: true, get: function () { return action_executors_1.executeAction; } });
// FIX #2: Promotion State Machine
var promotion_state_machine_1 = require("./modules/world-model-proposals/promotion-state-machine");
Object.defineProperty(exports, "claimPromotion", { enumerable: true, get: function () { return promotion_state_machine_1.claimPromotion; } });
Object.defineProperty(exports, "markPromotionApplied", { enumerable: true, get: function () { return promotion_state_machine_1.markPromotionApplied; } });
Object.defineProperty(exports, "markPromotionFailed", { enumerable: true, get: function () { return promotion_state_machine_1.markPromotionFailed; } });
Object.defineProperty(exports, "getPromotionState", { enumerable: true, get: function () { return promotion_state_machine_1.getPromotionState; } });
Object.defineProperty(exports, "findStaleClaims", { enumerable: true, get: function () { return promotion_state_machine_1.findStaleClaims; } });
// Qualified Language
var qualified_language_1 = require("./modules/world-model-proposals/qualified-language");
Object.defineProperty(exports, "generateProposalReference", { enumerable: true, get: function () { return qualified_language_1.generateProposalReference; } });
Object.defineProperty(exports, "generateProposalContextBlock", { enumerable: true, get: function () { return qualified_language_1.generateProposalContextBlock; } });
Object.defineProperty(exports, "PROPOSAL_LANGUAGE", { enumerable: true, get: function () { return qualified_language_1.PROPOSAL_LANGUAGE; } });
Object.defineProperty(exports, "PROPOSAL_TYPE_DESCRIPTIONS", { enumerable: true, get: function () { return qualified_language_1.PROPOSAL_TYPE_DESCRIPTIONS; } });
// Assessment Integration
var assessment_integration_1 = require("./modules/world-model-proposals/assessment-integration");
Object.defineProperty(exports, "getRelevantProposals", { enumerable: true, get: function () { return assessment_integration_1.getRelevantProposals; } });
Object.defineProperty(exports, "hasRoleChangeProposal", { enumerable: true, get: function () { return assessment_integration_1.hasRoleChangeProposal; } });
Object.defineProperty(exports, "getEffectiveLeadership", { enumerable: true, get: function () { return assessment_integration_1.getEffectiveLeadership; } });
Object.defineProperty(exports, "formatLeadershipForNarrative", { enumerable: true, get: function () { return assessment_integration_1.formatLeadershipForNarrative; } });
Object.defineProperty(exports, "getProposalsForAssessmentContext", { enumerable: true, get: function () { return assessment_integration_1.getProposalsForAssessmentContext; } });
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
exports.phase25 = __importStar(require("./modules/world-model-proposals/phase-2-5-promotion"));
// Main entry point - THE CHOKE POINT
var phase_2_5_promotion_1 = require("./modules/world-model-proposals/phase-2-5-promotion");
Object.defineProperty(exports, "promoteWorldModelProposal", { enumerable: true, get: function () { return phase_2_5_promotion_1.promoteWorldModelProposal; } });
// Audit & Verification
var phase_2_5_promotion_2 = require("./modules/world-model-proposals/phase-2-5-promotion");
Object.defineProperty(exports, "getPromotionLog", { enumerable: true, get: function () { return phase_2_5_promotion_2.getPromotionLog; } });
Object.defineProperty(exports, "getPromotionHistoryForProposal", { enumerable: true, get: function () { return phase_2_5_promotion_2.getPromotionHistoryForProposal; } });
Object.defineProperty(exports, "listRecentPromotions", { enumerable: true, get: function () { return phase_2_5_promotion_2.listRecentPromotions; } });
Object.defineProperty(exports, "hasProposalBeenPromoted", { enumerable: true, get: function () { return phase_2_5_promotion_2.hasProposalBeenPromoted; } });
Object.defineProperty(exports, "PHASE_25_PROMOTION_LOG_PATH", { enumerable: true, get: function () { return phase_2_5_promotion_2.PHASE_25_PROMOTION_LOG_PATH; } });
// Guard (for runtime verification)
var phase_2_5_promotion_3 = require("./modules/world-model-proposals/phase-2-5-promotion");
Object.defineProperty(exports, "isInPromotionContext", { enumerable: true, get: function () { return phase_2_5_promotion_3.isInPromotionContext; } });
Object.defineProperty(exports, "guardedWorldModelWrite", { enumerable: true, get: function () { return phase_2_5_promotion_3.guardedWorldModelWrite; } });
Object.defineProperty(exports, "assertGuardActive", { enumerable: true, get: function () { return phase_2_5_promotion_3.assertGuardActive; } });
// Testing (manual only)
var phase_2_5_promotion_4 = require("./modules/world-model-proposals/phase-2-5-promotion");
Object.defineProperty(exports, "runPhase25IntegrationTest", { enumerable: true, get: function () { return phase_2_5_promotion_4.runPhase25IntegrationTest; } });
Object.defineProperty(exports, "testGuardBlocking", { enumerable: true, get: function () { return phase_2_5_promotion_4.testGuardBlocking; } });
// ═══════════════════════════════════════════════════════════════════════════════
// MARKET ATTRIBUTION (Polymarket Builders Program)
// ═══════════════════════════════════════════════════════════════════════════════
exports.marketAttribution = __importStar(require("./modules/market-attribution"));
var market_attribution_1 = require("./modules/market-attribution");
Object.defineProperty(exports, "createAssessment", { enumerable: true, get: function () { return market_attribution_1.createAssessment; } });
Object.defineProperty(exports, "formatAssessment", { enumerable: true, get: function () { return market_attribution_1.formatAssessment; } });
Object.defineProperty(exports, "recordHandoff", { enumerable: true, get: function () { return market_attribution_1.recordHandoff; } });
Object.defineProperty(exports, "generatePolymarketUrl", { enumerable: true, get: function () { return market_attribution_1.generatePolymarketUrl; } });
Object.defineProperty(exports, "validateRationale", { enumerable: true, get: function () { return market_attribution_1.validateRationale; } });
Object.defineProperty(exports, "BUILDER_TAG", { enumerable: true, get: function () { return market_attribution_1.BUILDER_TAG; } });
Object.defineProperty(exports, "DISCLAIMER_TEXT", { enumerable: true, get: function () { return market_attribution_1.DISCLAIMER_TEXT; } });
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
//# sourceMappingURL=index.js.map