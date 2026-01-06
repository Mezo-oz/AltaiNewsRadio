"use strict";
/**
 * ALERTING SYSTEM
 *
 * Sends alerts to Slack on anomalies and failures.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendAlert = sendAlert;
exports.alertStaleCountries = alertStaleCountries;
exports.alertSilentSources = alertSilentSources;
exports.alertHighFallbackRate = alertHighFallbackRate;
exports.alertPendingProposalsBacklog = alertPendingProposalsBacklog;
exports.alertPromotionFailed = alertPromotionFailed;
exports.acknowledgeAlert = acknowledgeAlert;
exports.getUnacknowledgedAlerts = getUnacknowledgedAlerts;
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
const config_1 = require("./config");
// ═══════════════════════════════════════════════════════════════════════════════
// SLACK FORMATTING
// ═══════════════════════════════════════════════════════════════════════════════
const SEVERITY_EMOJI = {
    info: 'ℹ️',
    warning: '⚠️',
    critical: '🚨'
};
const SEVERITY_COLOR = {
    info: '#36a64f',
    warning: '#ffcc00',
    critical: '#ff0000'
};
function formatSlackMessage(alert) {
    return {
        attachments: [
            {
                color: SEVERITY_COLOR[alert.severity],
                blocks: [
                    {
                        type: 'header',
                        text: {
                            type: 'plain_text',
                            text: `${SEVERITY_EMOJI[alert.severity]} ${alert.title}`,
                            emoji: true
                        }
                    },
                    {
                        type: 'section',
                        text: {
                            type: 'mrkdwn',
                            text: alert.message
                        }
                    },
                    {
                        type: 'context',
                        elements: [
                            {
                                type: 'mrkdwn',
                                text: `*Type:* ${alert.type} | *Time:* ${new Date(alert.createdAt).toLocaleString()}`
                            }
                        ]
                    }
                ]
            }
        ]
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// SEND ALERT
// ═══════════════════════════════════════════════════════════════════════════════
async function sendToSlack(alert) {
    try {
        const webhookUrl = await (0, config_1.getSlackWebhookUrl)();
        if (!webhookUrl) {
            firebase_functions_1.logger.warn('[Alerting] Slack webhook not configured');
            return false;
        }
        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(formatSlackMessage(alert))
        });
        if (!response.ok) {
            firebase_functions_1.logger.error(`[Alerting] Slack failed: ${response.status}`);
            return false;
        }
        return true;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[Alerting] Slack error: ${error.message}`);
        return false;
    }
}
async function saveAlert(alert) {
    try {
        const db = (0, utils_1.getDb)();
        await db.ref(`alerts/${alert.id}`).set(alert);
    }
    catch (error) {
        firebase_functions_1.logger.error(`[Alerting] Save failed: ${error.message}`);
    }
}
async function sendAlert(type, severity, title, message, data) {
    const alert = {
        id: `alert_${Date.now()}_${Math.random().toString(36).substring(7)}`,
        type,
        severity,
        title,
        message,
        data,
        createdAt: new Date().toISOString()
    };
    // Save to database
    await saveAlert(alert);
    // Send to Slack for warning/critical
    if (severity !== 'info') {
        await sendToSlack(alert);
    }
    firebase_functions_1.logger.info(`[Alerting] ${severity.toUpperCase()}: ${title}`);
    return alert;
}
// ═══════════════════════════════════════════════════════════════════════════════
// CONVENIENCE FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════
async function alertStaleCountries(countries) {
    if (countries.length === 0)
        return;
    await sendAlert('STALE_COUNTRIES', countries.length > 3 ? 'critical' : 'warning', 'Stale Countries Detected', `No OSINT received in 24h: ${countries.join(', ')}`, { countries });
}
async function alertSilentSources(sources) {
    if (sources.length === 0)
        return;
    await sendAlert('SILENT_SOURCES', 'warning', 'Silent Sources', `No activity in 24h: ${sources.join(', ')}`, { sources });
}
async function alertHighFallbackRate(rate) {
    if (rate < 50)
        return;
    await sendAlert('HIGH_FALLBACK_RATE', rate > 80 ? 'critical' : 'warning', 'High Fallback Rate', `${rate.toFixed(1)}% of assessments used fallback path`, { rate });
}
async function alertPendingProposalsBacklog(count, oldestHours) {
    if (count < 10 || oldestHours < 48)
        return;
    await sendAlert('PENDING_PROPOSALS_BACKLOG', oldestHours > 72 ? 'critical' : 'warning', 'Proposal Review Backlog', `${count} pending proposals, oldest is ${oldestHours.toFixed(0)} hours old`, { count, oldestHours });
}
async function alertPromotionFailed(proposalId, error) {
    await sendAlert('PROMOTION_FAILED', 'critical', 'Promotion Failed', `Proposal ${proposalId} failed: ${error}`, { proposalId, error });
}
// ═══════════════════════════════════════════════════════════════════════════════
// ACKNOWLEDGMENT
// ═══════════════════════════════════════════════════════════════════════════════
async function acknowledgeAlert(alertId, acknowledgedBy) {
    try {
        const db = (0, utils_1.getDb)();
        await db.ref(`alerts/${alertId}`).update({
            acknowledged: true,
            acknowledgedAt: new Date().toISOString(),
            acknowledgedBy
        });
    }
    catch (error) {
        firebase_functions_1.logger.error(`[Alerting] Acknowledge failed: ${error.message}`);
    }
}
async function getUnacknowledgedAlerts() {
    try {
        const db = (0, utils_1.getDb)();
        const snap = await db.ref('alerts')
            .orderByChild('acknowledged')
            .equalTo(null)
            .limitToLast(50)
            .once('value');
        if (!snap.exists())
            return [];
        const alerts = [];
        snap.forEach((child) => { alerts.push(child.val()); });
        return alerts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    catch (error) {
        firebase_functions_1.logger.error(`[Alerting] Get unacked failed: ${error.message}`);
        return [];
    }
}
//# sourceMappingURL=alerting.js.map