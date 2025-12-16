"use strict";
/**
 * Cloud Sentinel - Backup Pipeline Watchdog
 *
 * A Firebase-hosted backup to the Pi-based Sentinel.
 * Monitors receipts and sends Discord alerts for violations.
 *
 * This provides redundancy: if the Pi goes down, this will alert.
 * If Firebase goes down, the Pi sentinel will alert.
 *
 * Add to: functions/src/modules/cloud-sentinel.ts
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSentinelStatus = exports.triggerSentinelCheck = exports.cloudSentinelCheck = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
// Discord webhook as a secret
const discordWebhook = (0, params_1.defineSecret)('DISCORD_WEBHOOK_URL');
const EXPECTATIONS = [
    { component: 'scrapers', frequencyMins: 24 * 60, graceMins: 2 * 60, description: 'ISW/OSINT daily scraper' },
    { component: 'rss-feeds', frequencyMins: 60, graceMins: 15, description: 'RSS feed ingestion' },
    { component: 'telegram-api', frequencyMins: 60, graceMins: 15, description: 'Telegram channel ingestion' },
    { component: 'polymarket', frequencyMins: 60, graceMins: 15, description: 'Polymarket data refresh' },
    { component: 'deepAssessmentV2', frequencyMins: 24 * 60, graceMins: 3 * 60, description: 'Deep assessment pipeline' },
    { component: 'system', frequencyMins: 15, graceMins: 5, description: 'System heartbeat' },
];
const SUPPRESSION_WINDOW_MINS = 60;
// ============================================================
// DISCORD WEBHOOK
// ============================================================
async function sendDiscordAlert(webhookUrl, alert) {
    const colors = {
        critical: 0xFF0000,
        high: 0xFF6600,
        medium: 0xFFCC00,
        low: 0x00CCFF,
        info: 0x00FF00,
    };
    const emojis = {
        critical: '🚨',
        high: '⚠️',
        medium: '⚡',
        low: 'ℹ️',
        info: '✅',
    };
    const fields = [
        { name: 'Component', value: `\`${alert.component}\``, inline: true },
        { name: 'Severity', value: alert.severity.toUpperCase(), inline: true },
    ];
    for (const [key, value] of Object.entries(alert.details)) {
        fields.push({ name: key, value, inline: key.length < 20 });
    }
    const payload = {
        username: 'Altai Cloud Sentinel',
        embeds: [{
                title: `${emojis[alert.severity]} ${alert.title}`,
                description: alert.description,
                color: colors[alert.severity],
                fields,
                timestamp: new Date(alert.timestamp).toISOString(),
                footer: { text: 'Altai Cloud Sentinel (Backup)' }
            }]
    };
    const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    if (!response.ok) {
        throw new Error(`Discord webhook failed: ${response.status}`);
    }
}
// ============================================================
// VIOLATION CHECKS
// ============================================================
async function checkViolations(db) {
    const now = Date.now();
    const alerts = [];
    // Get latest receipts for each component
    const latestReceipts = {};
    for (const exp of EXPECTATIONS) {
        const snap = await db.ref(`receipts/_latest/${exp.component}`).once('value');
        const latest = snap.val();
        if (latest) {
            latestReceipts[exp.component] = {
                timestamp: latest.timestamp || 0,
                success: latest.success !== false
            };
        }
    }
    // Check each expectation
    for (const exp of EXPECTATIONS) {
        const latest = latestReceipts[exp.component];
        const lastTime = (latest === null || latest === void 0 ? void 0 : latest.timestamp) || 0;
        if (lastTime === 0) {
            // Never reported - might be new component, skip
            continue;
        }
        const deadlineMs = lastTime + (exp.frequencyMins * 60 * 1000) + (exp.graceMins * 60 * 1000);
        if (now > deadlineMs) {
            const overdueMs = now - deadlineMs;
            const overdueMins = Math.round(overdueMs / 60000);
            const lastRunMins = Math.round((now - lastTime) / 60000);
            alerts.push({
                type: 'MISSING_RECEIPT',
                component: exp.component,
                title: `Missing Receipt: ${exp.description}`,
                description: `Component \`${exp.component}\` has not reported in ${lastRunMins} minutes (expected every ${exp.frequencyMins} mins)`,
                severity: overdueMins > exp.graceMins * 2 ? 'critical' : 'high',
                timestamp: now,
                details: {
                    'Last Receipt': new Date(lastTime).toISOString(),
                    'Expected Every': `${exp.frequencyMins} mins`,
                    'Overdue By': `${overdueMins} mins`
                }
            });
        }
    }
    // Check failure rates from recent receipts
    for (const exp of EXPECTATIONS) {
        const snap = await db.ref(`receipts/${exp.component}`)
            .orderByChild('endTime')
            .limitToLast(10)
            .once('value');
        const receipts = snap.val() ? Object.values(snap.val()) : [];
        if (receipts.length >= 5) {
            const failures = receipts.filter(r => !r.success).length;
            const failRate = (failures / receipts.length) * 100;
            if (failRate > 20) {
                alerts.push({
                    type: 'HIGH_FAILURE_RATE',
                    component: exp.component,
                    title: `High Failure Rate: ${exp.component}`,
                    description: `Component \`${exp.component}\` has a ${failRate.toFixed(1)}% failure rate`,
                    severity: failRate > 50 ? 'critical' : 'medium',
                    timestamp: now,
                    details: {
                        'Success': `${receipts.length - failures}`,
                        'Failed': `${failures}`,
                        'Failure Rate': `${failRate.toFixed(1)}%`
                    }
                });
            }
        }
    }
    return alerts;
}
// ============================================================
// ALERT SUPPRESSION
// ============================================================
async function shouldSendAlert(db, alert) {
    var _a;
    // Always send resolved alerts
    if (alert.type === 'RESOLVED') {
        return true;
    }
    // Check suppression
    const suppressionKey = `sentinel/suppression/${alert.component}`;
    const snap = await db.ref(suppressionKey).once('value');
    const lastSent = ((_a = snap.val()) === null || _a === void 0 ? void 0 : _a.timestamp) || 0;
    const suppressionMs = SUPPRESSION_WINDOW_MINS * 60 * 1000;
    if (Date.now() - lastSent < suppressionMs) {
        return false;
    }
    return true;
}
async function recordAlertSent(db, alert) {
    await db.ref(`sentinel/suppression/${alert.component}`).set({
        timestamp: Date.now(),
        type: alert.type
    });
    // Also store in history
    await db.ref('sentinel/history').push(Object.assign(Object.assign({}, alert), { sentAt: Date.now() }));
}
// ============================================================
// SCHEDULED CHECK
// ============================================================
/**
 * Run sentinel checks every 15 minutes
 */
exports.cloudSentinelCheck = (0, scheduler_1.onSchedule)({
    schedule: '*/15 * * * *',
    timeZone: 'UTC',
    secrets: [discordWebhook]
}, async (event) => {
    firebase_functions_1.logger.info('[CloudSentinel] Running checks...');
    const db = (0, utils_1.getDb)();
    const webhookUrl = discordWebhook.value();
    if (!webhookUrl) {
        firebase_functions_1.logger.warn('[CloudSentinel] Discord webhook not configured');
        return;
    }
    try {
        const alerts = await checkViolations(db);
        if (alerts.length === 0) {
            firebase_functions_1.logger.info('[CloudSentinel] All systems healthy');
            return;
        }
        firebase_functions_1.logger.info(`[CloudSentinel] Found ${alerts.length} potential alerts`);
        // Check for resolved alerts
        const activeAlertsSnap = await db.ref('sentinel/active').once('value');
        const activeAlerts = activeAlertsSnap.val() || {};
        for (const component of Object.keys(activeAlerts)) {
            const stillAlerting = alerts.some(a => a.component === component);
            if (!stillAlerting) {
                // Component is now healthy
                alerts.push({
                    type: 'RESOLVED',
                    component,
                    title: `Resolved: ${component}`,
                    description: `Component \`${component}\` is now healthy`,
                    severity: 'info',
                    timestamp: Date.now(),
                    details: {}
                });
                await db.ref(`sentinel/active/${component}`).remove();
            }
        }
        // Send alerts
        for (const alert of alerts) {
            if (await shouldSendAlert(db, alert)) {
                firebase_functions_1.logger.info(`[CloudSentinel] Sending: ${alert.title}`);
                try {
                    await sendDiscordAlert(webhookUrl, alert);
                    await recordAlertSent(db, alert);
                    if (alert.type !== 'RESOLVED') {
                        await db.ref(`sentinel/active/${alert.component}`).set({
                            timestamp: Date.now(),
                            type: alert.type
                        });
                    }
                }
                catch (error) {
                    firebase_functions_1.logger.error(`[CloudSentinel] Discord error: ${error.message}`);
                }
            }
            else {
                firebase_functions_1.logger.info(`[CloudSentinel] Suppressed: ${alert.title}`);
            }
        }
    }
    catch (error) {
        firebase_functions_1.logger.error('[CloudSentinel] Check failed:', error);
    }
});
/**
 * Manual trigger for testing
 */
exports.triggerSentinelCheck = (0, https_1.onRequest)({
    cors: true,
    secrets: [discordWebhook]
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    const dryRun = req.query.dryRun === 'true';
    try {
        const alerts = await checkViolations(db);
        if (dryRun) {
            res.json({
                dryRun: true,
                alerts,
                wouldSend: alerts.length
            });
            return;
        }
        const webhookUrl = discordWebhook.value();
        if (!webhookUrl) {
            res.status(500).json({ error: 'Discord webhook not configured' });
            return;
        }
        const sent = [];
        const suppressed = [];
        for (const alert of alerts) {
            if (await shouldSendAlert(db, alert)) {
                await sendDiscordAlert(webhookUrl, alert);
                await recordAlertSent(db, alert);
                sent.push(alert.title);
            }
            else {
                suppressed.push(alert.title);
            }
        }
        res.json({
            success: true,
            sent,
            suppressed,
            totalAlerts: alerts.length
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
/**
 * Get sentinel status
 */
exports.getSentinelStatus = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    try {
        const [activeSnap, historySnap, suppressionSnap] = await Promise.all([
            db.ref('sentinel/active').once('value'),
            db.ref('sentinel/history').orderByChild('sentAt').limitToLast(20).once('value'),
            db.ref('sentinel/suppression').once('value')
        ]);
        const history = historySnap.val()
            ? Object.values(historySnap.val()).reverse()
            : [];
        res.json({
            status: Object.keys(activeSnap.val() || {}).length === 0 ? 'HEALTHY' : 'ALERTING',
            activeAlerts: activeSnap.val() || {},
            recentHistory: history,
            suppression: suppressionSnap.val() || {},
            expectations: EXPECTATIONS
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=cloud-sentinel.js.map