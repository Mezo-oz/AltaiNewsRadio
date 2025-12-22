/* ============================================================
 * ALERTS MODULE – BARREL EXPORT
 * ============================================================
 *
 * This module handles:
 * - System / ops alerting (ingestion, latency, drift, health)
 * - Forecast / market alerts (divergence, velocity, intel surge)
 * - Discord notification helpers
 *
 * IMPORTANT:
 * Only Cloud Functions should be re-exported to root index.ts
 * Helpers stay internal unless explicitly needed.
 */

// ==============================
// SYSTEM / OPS ALERTING
// ==============================
export {
  // HTTP endpoints
  getAlerts,
  acknowledgeAlert,
  configureAlerts,
  testAlert,
  runThresholdCheck,
  getEnsembleDrift,
  getHealthReport,
  getWhatChanged,

  // Scheduled jobs
  scheduledThresholdCheck,
  hourlyDriftCheck,
  dailyHealthReport,
  scheduledDeltaCheck,
} from './alerting';

// ==============================
// FORECAST / MARKET ALERTS
// ==============================
export {
  checkAlertsHourly,
  checkAlertsDaily,
  checkAlertsNow,
  getAlertStats,
  markAlertsRead,
  dismissAlerts,
  configureWebhook,
} from './alerts';

// ==============================
// DISCORD HELPERS (internal)
// ==============================
export {
  postDiscordAlert,
  alertCritical,
  alertWarning,
  alertSuccess,
} from './discord-alerts';

// ==============================
// TYPES (internal only)
// ==============================
export type {
  Alert,
  AlertSeverity,
  AlertChannel,
} from './alerting';
