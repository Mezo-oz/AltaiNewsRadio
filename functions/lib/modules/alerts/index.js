"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.alertSuccess = exports.alertWarning = exports.alertCritical = exports.postDiscordAlert = exports.configureWebhook = exports.dismissAlerts = exports.markAlertsRead = exports.getAlertStats = exports.checkAlertsNow = exports.checkAlertsDaily = exports.checkAlertsHourly = exports.scheduledDeltaCheck = exports.dailyHealthReport = exports.hourlyDriftCheck = exports.scheduledThresholdCheck = exports.getWhatChanged = exports.getHealthReport = exports.getEnsembleDrift = exports.runThresholdCheck = exports.testAlert = exports.configureAlerts = exports.acknowledgeAlert = exports.getAlerts = void 0;
// ==============================
// SYSTEM / OPS ALERTING
// ==============================
var alerting_1 = require("./alerting");
// HTTP endpoints
Object.defineProperty(exports, "getAlerts", { enumerable: true, get: function () { return alerting_1.getAlerts; } });
Object.defineProperty(exports, "acknowledgeAlert", { enumerable: true, get: function () { return alerting_1.acknowledgeAlert; } });
Object.defineProperty(exports, "configureAlerts", { enumerable: true, get: function () { return alerting_1.configureAlerts; } });
Object.defineProperty(exports, "testAlert", { enumerable: true, get: function () { return alerting_1.testAlert; } });
Object.defineProperty(exports, "runThresholdCheck", { enumerable: true, get: function () { return alerting_1.runThresholdCheck; } });
Object.defineProperty(exports, "getEnsembleDrift", { enumerable: true, get: function () { return alerting_1.getEnsembleDrift; } });
Object.defineProperty(exports, "getHealthReport", { enumerable: true, get: function () { return alerting_1.getHealthReport; } });
Object.defineProperty(exports, "getWhatChanged", { enumerable: true, get: function () { return alerting_1.getWhatChanged; } });
// Scheduled jobs
Object.defineProperty(exports, "scheduledThresholdCheck", { enumerable: true, get: function () { return alerting_1.scheduledThresholdCheck; } });
Object.defineProperty(exports, "hourlyDriftCheck", { enumerable: true, get: function () { return alerting_1.hourlyDriftCheck; } });
Object.defineProperty(exports, "dailyHealthReport", { enumerable: true, get: function () { return alerting_1.dailyHealthReport; } });
Object.defineProperty(exports, "scheduledDeltaCheck", { enumerable: true, get: function () { return alerting_1.scheduledDeltaCheck; } });
// ==============================
// FORECAST / MARKET ALERTS
// ==============================
var alerts_1 = require("./alerts");
Object.defineProperty(exports, "checkAlertsHourly", { enumerable: true, get: function () { return alerts_1.checkAlertsHourly; } });
Object.defineProperty(exports, "checkAlertsDaily", { enumerable: true, get: function () { return alerts_1.checkAlertsDaily; } });
Object.defineProperty(exports, "checkAlertsNow", { enumerable: true, get: function () { return alerts_1.checkAlertsNow; } });
Object.defineProperty(exports, "getAlertStats", { enumerable: true, get: function () { return alerts_1.getAlertStats; } });
Object.defineProperty(exports, "markAlertsRead", { enumerable: true, get: function () { return alerts_1.markAlertsRead; } });
Object.defineProperty(exports, "dismissAlerts", { enumerable: true, get: function () { return alerts_1.dismissAlerts; } });
Object.defineProperty(exports, "configureWebhook", { enumerable: true, get: function () { return alerts_1.configureWebhook; } });
// ==============================
// DISCORD HELPERS (internal)
// ==============================
var discord_alerts_1 = require("./discord-alerts");
Object.defineProperty(exports, "postDiscordAlert", { enumerable: true, get: function () { return discord_alerts_1.postDiscordAlert; } });
Object.defineProperty(exports, "alertCritical", { enumerable: true, get: function () { return discord_alerts_1.alertCritical; } });
Object.defineProperty(exports, "alertWarning", { enumerable: true, get: function () { return discord_alerts_1.alertWarning; } });
Object.defineProperty(exports, "alertSuccess", { enumerable: true, get: function () { return discord_alerts_1.alertSuccess; } });
//# sourceMappingURL=index.js.map