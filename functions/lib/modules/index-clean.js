"use strict";
/**
 * FIREBASE FUNCTIONS INDEX - CLEAN ARCHITECTURE
 *
 * This file shows the target state after migration.
 *
 * ACTIVE FUNCTIONS (to keep):
 * - Unified ingestion system
 * - V3 Assessment with full-text
 * - Stripe payments
 * - Core market functionality
 *
 * DEPRECATED FUNCTIONS (to remove):
 * - Old scrapers (scrapers.ts, rss-feeds.ts)
 * - Old ingestion (full-text-ingestion.ts, isw-audit.ts ingestion parts)
 * - V2 Assessment (truncated 200-char snippets)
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
exports.checkTelegramSession = exports.manageTelegramChannels = exports.auditAssessment = exports.batchDeepAssessV3 = exports.getDeepAssessmentV3 = exports.scheduledHealthCheck = exports.scheduledTelegramIngestion = exports.scheduledAnalysisIngestion = exports.scheduledNewsIngestion = exports.scheduledWireIngestion = exports.systemHealth = exports.ingestionStatus = exports.testExtract = exports.ingest = exports.adminSetSubscription = exports.stripeWebhook = exports.createPortalSession = exports.createCheckoutSession = void 0;
const admin = __importStar(require("firebase-admin"));
// Initialize Firebase Admin
admin.initializeApp();
// ============================================================
// STRIPE PAYMENTS (Keep as-is)
// ============================================================
var stripe_1 = require("./payments/stripe");
Object.defineProperty(exports, "createCheckoutSession", { enumerable: true, get: function () { return stripe_1.createCheckoutSession; } });
Object.defineProperty(exports, "createPortalSession", { enumerable: true, get: function () { return stripe_1.createPortalSession; } });
Object.defineProperty(exports, "stripeWebhook", { enumerable: true, get: function () { return stripe_1.stripeWebhook; } });
Object.defineProperty(exports, "adminSetSubscription", { enumerable: true, get: function () { return stripe_1.adminSetSubscription; } });
// ============================================================
// UNIFIED INGESTION (New - replaces 6 old systems)
// ============================================================
var unified_ingestion_1 = require("./modules/unified-ingestion");
// HTTP endpoints
Object.defineProperty(exports, "ingest", { enumerable: true, get: function () { return unified_ingestion_1.ingest; } });
Object.defineProperty(exports, "testExtract", { enumerable: true, get: function () { return unified_ingestion_1.testExtract; } });
Object.defineProperty(exports, "ingestionStatus", { enumerable: true, get: function () { return unified_ingestion_1.ingestionStatus; } });
Object.defineProperty(exports, "systemHealth", { enumerable: true, get: function () { return unified_ingestion_1.systemHealth; } });
// Scheduled - SPLIT BY CATEGORY (per ChatGPT review)
Object.defineProperty(exports, "scheduledWireIngestion", { enumerable: true, get: function () { return unified_ingestion_1.scheduledWireIngestion; } });
Object.defineProperty(exports, "scheduledNewsIngestion", { enumerable: true, get: function () { return unified_ingestion_1.scheduledNewsIngestion; } });
Object.defineProperty(exports, "scheduledAnalysisIngestion", { enumerable: true, get: function () { return unified_ingestion_1.scheduledAnalysisIngestion; } });
Object.defineProperty(exports, "scheduledTelegramIngestion", { enumerable: true, get: function () { return unified_ingestion_1.scheduledTelegramIngestion; } });
Object.defineProperty(exports, "scheduledHealthCheck", { enumerable: true, get: function () { return unified_ingestion_1.scheduledHealthCheck; } }); // 8:00 AM UTC - Daily health summary
// ============================================================
// ASSESSMENTS V3 (New - uses full text)
// ============================================================
var deep_assessment_v3_1 = require("./modules/deep-assessment-v3");
Object.defineProperty(exports, "getDeepAssessmentV3", { enumerable: true, get: function () { return deep_assessment_v3_1.getDeepAssessmentV3; } });
Object.defineProperty(exports, "batchDeepAssessV3", { enumerable: true, get: function () { return deep_assessment_v3_1.batchDeepAssessV3; } });
Object.defineProperty(exports, "auditAssessment", { enumerable: true, get: function () { return deep_assessment_v3_1.auditAssessment; } }); // Verify assessment sources
// ============================================================
// CORE MARKET FUNCTIONS (Keep as-is)
// ============================================================
// These should already be in your index.ts - keep them
// ============================================================
// TELEGRAM MANAGEMENT (Simplified)
// ============================================================
var telegram_api_1 = require("./modules/telegram-api");
Object.defineProperty(exports, "manageTelegramChannels", { enumerable: true, get: function () { return telegram_api_1.manageTelegramChannels; } });
Object.defineProperty(exports, "checkTelegramSession", { enumerable: true, get: function () { return telegram_api_1.checkTelegramSession; } });
// ============================================================
// DEPRECATED - DO NOT EXPORT
// ============================================================
/*
The following exports should be REMOVED from your index.ts:

FROM scrapers.ts:
- runDailyScraperNow
- runDeepScrape
- backfillAllIntel

FROM rss-feeds.ts:
- (any RSS functions)

FROM full-text-ingestion.ts:
- dailyFullTextIngestion     ← Replaced by scheduledIngestion
- ingestArticle              ← Replaced by ingest
- testExtraction             ← Replaced by testExtract
- listSources                ← Replaced by ingestionStatus
- sourceHealth               ← Replaced by ingestionStatus

FROM isw-audit.ts:
- fullBackfillISW            ← Keep temporarily for historical backfill
- dailyISWIngestion          ← Replaced by scheduledIngestion
- auditISW                   ← Keep for verification
- verifyISWQuality           ← Keep for verification

FROM scheduled-ingestion.ts:
- dailyISWIngestion          ← Replaced by scheduledIngestion
- systemHealthCheck          ← Can keep or integrate
- triggerIngestion           ← Replaced by ingest

FROM longform-scrapers.ts:
- dailyThinkTankScrape       ← Replaced by scheduledIngestion
- scrapeISWFull              ← Replaced by ingest
- scrapeThinkTanks           ← Replaced by ingest
- getLongFormIntel           ← Replaced by articles API

FROM deepAssessmentV2.ts:
- getDeepAssessmentV2        ← Replaced by getDeepAssessmentV3
- batchDeepAssessV2          ← Replaced by batchDeepAssessV3

FROM assessments.ts (partial):
- generateDeepAssessment     ← Replaced by getDeepAssessmentV3
*/
// ============================================================
// FUNCTIONS TO KEEP (from your current deployment)
// ============================================================
/*
Keep these existing functions - they're not related to ingestion:

- adminAssistant
- adjustEnsembleWeightsWeekly
- analyzeCounterfactualsWeekly
- analyzeTimeHorizons
- applyCausalPropagation
- applyCorrections
- checkCausalPropagation
- deleteMarkerMedia
- detectBiasDrift
- diagAssessmentStatus
- diagnoseIntelData
- findAffectedMarkets
- findDownstreamEffects
- findUpstreamCauses
- fixMarketStances
- forceAssessAllMarkets
- generateAllIntel
- generateExtendedAssessment
- generateGlobalIntel
- generateMarketIntel
- generateRegionIntel
- getAggregatedLessons
- getAssistantScopes
- getBiasConfig
- getCalibrationStats
- getCausalChain
- getCausalEvents
- getCausalGraph
- getDebiasedAssessment
- getDivergenceAlerts
- getIndicatorStats
- getPostMortem
- getScenarioTree
- getSourceMatrix
- imageProxy
- importResolvedMarkets
- monitorDriftDaily
- recordIndicatorFailure
- recordMissingSignal
- recordNegativeEvidence
- reviewHighDivergence
- runBackfill
- runConsistencyCheck
- runCorrelatedSimulation
- runMonteCarloSimulation
- runSensitivityAnalysis
- runWhatIf
- scoreEnsembleResolution
- sitemapEvents
- sitemapImages
- sitemapNews
*/
//# sourceMappingURL=index-clean.js.map