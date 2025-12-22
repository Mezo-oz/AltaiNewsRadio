"use strict";
/**
 * Firebase Cloud Functions – Deployment Surface
 * Functions v2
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
exports.getHealthReport = exports.getEnsembleDrift = exports.runThresholdCheck = exports.testAlert = exports.configureAlerts = exports.acknowledgeAlert = exports.getAlerts = exports.onUserDeleted = exports.onUserCreated = exports.backfillUsersToFirestore = exports.unsubscribe = exports.weeklyNewsletter = exports.getAuditLogs = exports.getFeatureDetails = exports.deleteFeature = exports.updateFeature = exports.createFeature = exports.telegramPrimaryPackets = exports.telegramPrimaryHealth = exports.telegramPrimaryManual = exports.telegramPrimaryIngest = exports.parseTelegramProxy = exports.telegramWebhook = exports.parseTelegramPost = exports.parsePost = exports.fullBackfillISW = exports.verifyISWQuality = exports.auditISW = exports.getBrierStats = exports.getBacktestStatus = exports.manualBacktest = exports.scheduledWeeklyBacktest = exports.getProofStatus = exports.verifyProofsManual = exports.verifyAssessmentProofs = exports.anchorAssessment = exports.auditAssessment = exports.batchDeepAssessV3 = exports.getDeepAssessmentV3 = exports.sourceHealthStatus = exports.scheduledHealthCheck = exports.scheduledTelegramIngestion = exports.systemHealth = exports.ingestionStatus = exports.testExtract = exports.ingest = exports.createPortalSession = exports.checkSubscription = exports.stripeWebhook = exports.createCheckoutSession = void 0;
exports.getQualityReportHistory = exports.triggerQualityReport = exports.getForecastCapabilities = exports.getCalibrationReport = exports.scheduledWeeklyQualityReport = exports.configureWebhook = exports.dismissAlerts = exports.markAlertsRead = exports.getAlertStats = exports.checkAlertsNow = exports.checkAlertsDaily = exports.checkAlertsHourly = exports.scheduledDeltaCheck = exports.dailyHealthReport = exports.hourlyDriftCheck = exports.scheduledThresholdCheck = exports.getWhatChanged = void 0;
const admin = __importStar(require("firebase-admin"));
admin.initializeApp({
    projectId: process.env.GCLOUD_PROJECT,
    databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com',
});
/* ============================================================
 * STRIPE / BILLING
 * ============================================================
 */
var stripe_1 = require("./modules/stripe");
Object.defineProperty(exports, "createCheckoutSession", { enumerable: true, get: function () { return stripe_1.createCheckoutSession; } });
Object.defineProperty(exports, "stripeWebhook", { enumerable: true, get: function () { return stripe_1.stripeWebhook; } });
Object.defineProperty(exports, "checkSubscription", { enumerable: true, get: function () { return stripe_1.checkSubscription; } });
Object.defineProperty(exports, "createPortalSession", { enumerable: true, get: function () { return stripe_1.createPortalSession; } });
/* ============================================================
 * INGESTION / SYSTEM HEALTH
 * ============================================================
 */
var unified_ingestion_1 = require("./modules/unified-ingestion");
Object.defineProperty(exports, "ingest", { enumerable: true, get: function () { return unified_ingestion_1.ingest; } });
Object.defineProperty(exports, "testExtract", { enumerable: true, get: function () { return unified_ingestion_1.testExtract; } });
Object.defineProperty(exports, "ingestionStatus", { enumerable: true, get: function () { return unified_ingestion_1.ingestionStatus; } });
Object.defineProperty(exports, "systemHealth", { enumerable: true, get: function () { return unified_ingestion_1.systemHealth; } });
Object.defineProperty(exports, "scheduledTelegramIngestion", { enumerable: true, get: function () { return unified_ingestion_1.scheduledTelegramIngestion; } });
Object.defineProperty(exports, "scheduledHealthCheck", { enumerable: true, get: function () { return unified_ingestion_1.scheduledHealthCheck; } });
Object.defineProperty(exports, "sourceHealthStatus", { enumerable: true, get: function () { return unified_ingestion_1.sourceHealthStatus; } });
/* ============================================================
 * ASSESSMENTS
 * ============================================================
 */
var deep_assessment_v3_1 = require("./modules/assessment/deep-assessment-v3");
Object.defineProperty(exports, "getDeepAssessmentV3", { enumerable: true, get: function () { return deep_assessment_v3_1.getDeepAssessmentV3; } });
Object.defineProperty(exports, "batchDeepAssessV3", { enumerable: true, get: function () { return deep_assessment_v3_1.batchDeepAssessV3; } });
Object.defineProperty(exports, "auditAssessment", { enumerable: true, get: function () { return deep_assessment_v3_1.auditAssessment; } });
/* ============================================================
 * PROOFS / VERIFICATION
 * ============================================================
 */
var anchorAssessment_1 = require("./modules/proof/anchorAssessment");
Object.defineProperty(exports, "anchorAssessment", { enumerable: true, get: function () { return anchorAssessment_1.anchorAssessment; } });
var verifyAssessmentProof_1 = require("./modules/proof/verifyAssessmentProof");
Object.defineProperty(exports, "verifyAssessmentProofs", { enumerable: true, get: function () { return verifyAssessmentProof_1.verifyAssessmentProofs; } });
Object.defineProperty(exports, "verifyProofsManual", { enumerable: true, get: function () { return verifyAssessmentProof_1.verifyProofsManual; } });
Object.defineProperty(exports, "getProofStatus", { enumerable: true, get: function () { return verifyAssessmentProof_1.getProofStatus; } });
/* ============================================================
 * FORECASTING / BACKTESTING
 * ============================================================
 */
var scheduled_backtest_1 = require("./modules/forecasting/scheduled-backtest");
Object.defineProperty(exports, "scheduledWeeklyBacktest", { enumerable: true, get: function () { return scheduled_backtest_1.scheduledWeeklyBacktest; } });
Object.defineProperty(exports, "manualBacktest", { enumerable: true, get: function () { return scheduled_backtest_1.manualBacktest; } });
Object.defineProperty(exports, "getBacktestStatus", { enumerable: true, get: function () { return scheduled_backtest_1.getBacktestStatus; } });
Object.defineProperty(exports, "getBrierStats", { enumerable: true, get: function () { return scheduled_backtest_1.getBrierStats; } });
/* ============================================================
 * ISW / AUDIT (LEGACY)
 * ============================================================
 */
var isw_audit_1 = require("./modules/isw-audit");
Object.defineProperty(exports, "auditISW", { enumerable: true, get: function () { return isw_audit_1.auditISW; } });
Object.defineProperty(exports, "verifyISWQuality", { enumerable: true, get: function () { return isw_audit_1.verifyISWQuality; } });
Object.defineProperty(exports, "fullBackfillISW", { enumerable: true, get: function () { return isw_audit_1.fullBackfillISW; } });
/* ============================================================
 * PARSING / MAP EDITOR
 * ============================================================
 */
var parse_post_1 = require("./parse-post");
Object.defineProperty(exports, "parsePost", { enumerable: true, get: function () { return parse_post_1.parsePost; } });
Object.defineProperty(exports, "parseTelegramPost", { enumerable: true, get: function () { return parse_post_1.parseTelegramPost; } });
Object.defineProperty(exports, "telegramWebhook", { enumerable: true, get: function () { return parse_post_1.telegramWebhook; } });
var parse_telegram_proxy_1 = require("./modules/parse-telegram-proxy");
Object.defineProperty(exports, "parseTelegramProxy", { enumerable: true, get: function () { return parse_telegram_proxy_1.parseTelegramProxy; } });
/* ============================================================
 * TELEGRAM PRIMARY INGESTION
 * ============================================================
 */
var telegram_primary_1 = require("./modules/telegram-primary");
Object.defineProperty(exports, "telegramPrimaryIngest", { enumerable: true, get: function () { return telegram_primary_1.telegramPrimaryIngest; } });
Object.defineProperty(exports, "telegramPrimaryManual", { enumerable: true, get: function () { return telegram_primary_1.telegramPrimaryManual; } });
Object.defineProperty(exports, "telegramPrimaryHealth", { enumerable: true, get: function () { return telegram_primary_1.telegramPrimaryHealth; } });
Object.defineProperty(exports, "telegramPrimaryPackets", { enumerable: true, get: function () { return telegram_primary_1.telegramPrimaryPackets; } });
/* ============================================================
 * EDITOR / FEATURES
 * ============================================================
 */
var editor_endpoints_1 = require("./editor-endpoints");
Object.defineProperty(exports, "createFeature", { enumerable: true, get: function () { return editor_endpoints_1.createFeature; } });
Object.defineProperty(exports, "updateFeature", { enumerable: true, get: function () { return editor_endpoints_1.updateFeature; } });
Object.defineProperty(exports, "deleteFeature", { enumerable: true, get: function () { return editor_endpoints_1.deleteFeature; } });
Object.defineProperty(exports, "getFeatureDetails", { enumerable: true, get: function () { return editor_endpoints_1.getFeatureDetails; } });
Object.defineProperty(exports, "getAuditLogs", { enumerable: true, get: function () { return editor_endpoints_1.getAuditLogs; } });
/* ============================================================
 * NEWSLETTER
 * ============================================================
 */
var weeklyNewsletter_1 = require("./newsletter/weeklyNewsletter");
Object.defineProperty(exports, "weeklyNewsletter", { enumerable: true, get: function () { return weeklyNewsletter_1.weeklyNewsletter; } });
var unsubscribe_1 = require("./newsletter/unsubscribe");
Object.defineProperty(exports, "unsubscribe", { enumerable: true, get: function () { return unsubscribe_1.unsubscribe; } });
/* ============================================================
 * USERS / AUTH
 * ============================================================
 */
var backfill_users_1 = require("./backfill-users");
Object.defineProperty(exports, "backfillUsersToFirestore", { enumerable: true, get: function () { return backfill_users_1.backfillUsersToFirestore; } });
var auth_triggers_1 = require("./auth-triggers");
Object.defineProperty(exports, "onUserCreated", { enumerable: true, get: function () { return auth_triggers_1.onUserCreated; } });
Object.defineProperty(exports, "onUserDeleted", { enumerable: true, get: function () { return auth_triggers_1.onUserDeleted; } });
var alerts_1 = require("./modules/alerts");
// System / ops
Object.defineProperty(exports, "getAlerts", { enumerable: true, get: function () { return alerts_1.getAlerts; } });
Object.defineProperty(exports, "acknowledgeAlert", { enumerable: true, get: function () { return alerts_1.acknowledgeAlert; } });
Object.defineProperty(exports, "configureAlerts", { enumerable: true, get: function () { return alerts_1.configureAlerts; } });
Object.defineProperty(exports, "testAlert", { enumerable: true, get: function () { return alerts_1.testAlert; } });
Object.defineProperty(exports, "runThresholdCheck", { enumerable: true, get: function () { return alerts_1.runThresholdCheck; } });
Object.defineProperty(exports, "getEnsembleDrift", { enumerable: true, get: function () { return alerts_1.getEnsembleDrift; } });
Object.defineProperty(exports, "getHealthReport", { enumerable: true, get: function () { return alerts_1.getHealthReport; } });
Object.defineProperty(exports, "getWhatChanged", { enumerable: true, get: function () { return alerts_1.getWhatChanged; } });
// Scheduled
Object.defineProperty(exports, "scheduledThresholdCheck", { enumerable: true, get: function () { return alerts_1.scheduledThresholdCheck; } });
Object.defineProperty(exports, "hourlyDriftCheck", { enumerable: true, get: function () { return alerts_1.hourlyDriftCheck; } });
Object.defineProperty(exports, "dailyHealthReport", { enumerable: true, get: function () { return alerts_1.dailyHealthReport; } });
Object.defineProperty(exports, "scheduledDeltaCheck", { enumerable: true, get: function () { return alerts_1.scheduledDeltaCheck; } });
// Market alerts
Object.defineProperty(exports, "checkAlertsHourly", { enumerable: true, get: function () { return alerts_1.checkAlertsHourly; } });
Object.defineProperty(exports, "checkAlertsDaily", { enumerable: true, get: function () { return alerts_1.checkAlertsDaily; } });
Object.defineProperty(exports, "checkAlertsNow", { enumerable: true, get: function () { return alerts_1.checkAlertsNow; } });
Object.defineProperty(exports, "getAlertStats", { enumerable: true, get: function () { return alerts_1.getAlertStats; } });
Object.defineProperty(exports, "markAlertsRead", { enumerable: true, get: function () { return alerts_1.markAlertsRead; } });
Object.defineProperty(exports, "dismissAlerts", { enumerable: true, get: function () { return alerts_1.dismissAlerts; } });
Object.defineProperty(exports, "configureWebhook", { enumerable: true, get: function () { return alerts_1.configureWebhook; } });
// ============================================================
// FORECASTING - Quality (NEW)
// ============================================================
var forecasting_1 = require("./modules/forecasting");
// Weekly quality report (Sunday 04:00 UTC)
Object.defineProperty(exports, "scheduledWeeklyQualityReport", { enumerable: true, get: function () { return forecasting_1.scheduledWeeklyQualityReport; } });
// HTTP Endpoints
Object.defineProperty(exports, "getCalibrationReport", { enumerable: true, get: function () { return forecasting_1.getCalibrationReport; } });
Object.defineProperty(exports, "getForecastCapabilities", { enumerable: true, get: function () { return forecasting_1.getForecastCapabilities; } });
Object.defineProperty(exports, "triggerQualityReport", { enumerable: true, get: function () { return forecasting_1.triggerQualityReport; } });
Object.defineProperty(exports, "getQualityReportHistory", { enumerable: true, get: function () { return forecasting_1.getQualityReportHistory; } });
//# sourceMappingURL=index.js.map