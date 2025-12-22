/**
 * Firebase Cloud Functions – Deployment Surface
 * Functions v2
 */

import * as admin from 'firebase-admin';

admin.initializeApp({
  projectId: process.env.GCLOUD_PROJECT,
  databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com',
});

/* ============================================================
 * STRIPE / BILLING
 * ============================================================
 */
export {
  createCheckoutSession,
  stripeWebhook,
  checkSubscription,
  createPortalSession,
} from './modules/stripe';


/* ============================================================
 * INGESTION / SYSTEM HEALTH
 * ============================================================
 */
export {
  ingest,
  testExtract,
  ingestionStatus,
  systemHealth,
  scheduledTelegramIngestion,
  scheduledHealthCheck,
  sourceHealthStatus,
} from './modules/unified-ingestion';

/* ============================================================
 * ASSESSMENTS
 * ============================================================
 */
export {
  getDeepAssessmentV3,
  batchDeepAssessV3,
  auditAssessment,
} from './modules/assessment/deep-assessment-v3';

/* ============================================================
 * PROOFS / VERIFICATION
 * ============================================================
 */
export {
  anchorAssessment,
} from './modules/proof/anchorAssessment';

export {
  verifyAssessmentProofs,
  verifyProofsManual,
  getProofStatus,
} from './modules/proof/verifyAssessmentProof';

/* ============================================================
 * FORECASTING / BACKTESTING
 * ============================================================
 */
export {
  scheduledWeeklyBacktest,
  manualBacktest,
  getBacktestStatus,
  getBrierStats,
} from './modules/forecasting/scheduled-backtest';

/* ============================================================
 * ISW / AUDIT (LEGACY)
 * ============================================================
 */
export {
  auditISW,
  verifyISWQuality,
  fullBackfillISW,
} from './modules/isw-audit';

/* ============================================================
 * PARSING / MAP EDITOR
 * ============================================================
 */
export {
  parsePost,
  parseTelegramPost,
  telegramWebhook,
} from './parse-post';

export {
  parseTelegramProxy,
} from './modules/parse-telegram-proxy';

/* ============================================================
 * TELEGRAM PRIMARY INGESTION
 * ============================================================
 */
export {
  telegramPrimaryIngest,
  telegramPrimaryManual,
  telegramPrimaryHealth,
  telegramPrimaryPackets,
} from './modules/telegram-primary';

/* ============================================================
 * EDITOR / FEATURES
 * ============================================================
 */
export {
  createFeature,
  updateFeature,
  deleteFeature,
  getFeatureDetails,
  getAuditLogs,
} from './editor-endpoints';

/* ============================================================
 * NEWSLETTER
 * ============================================================
 */
export { weeklyNewsletter } from './newsletter/weeklyNewsletter';
export { unsubscribe } from './newsletter/unsubscribe';

/* ============================================================
 * USERS / AUTH
 * ============================================================
 */
export { backfillUsersToFirestore } from './backfill-users';
export { onUserCreated, onUserDeleted } from './auth-triggers';

export {
  // System / ops
  getAlerts,
  acknowledgeAlert,
  configureAlerts,
  testAlert,
  runThresholdCheck,
  getEnsembleDrift,
  getHealthReport,
  getWhatChanged,

  // Scheduled
  scheduledThresholdCheck,
  hourlyDriftCheck,
  dailyHealthReport,
  scheduledDeltaCheck,

  // Market alerts
  checkAlertsHourly,
  checkAlertsDaily,
  checkAlertsNow,
  getAlertStats,
  markAlertsRead,
  dismissAlerts,
  configureWebhook,
} from './modules/alerts';


// ============================================================
// FORECASTING - Quality (NEW)
// ============================================================

export {
  // Weekly quality report (Sunday 04:00 UTC)
  scheduledWeeklyQualityReport,
  // HTTP Endpoints
  getCalibrationReport,
  getForecastCapabilities,
  triggerQualityReport,
  getQualityReportHistory,
} from './modules/forecasting';