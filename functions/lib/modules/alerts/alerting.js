"use strict";
/**
 * Alerting System Module
 *
 * Production alerting for AIE:
 * - Discord webhook notifications
 * - Email alerts (via external service)
 * - Admin dashboard alerts
 * - Configurable thresholds
 * - Alert deduplication
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.scheduledDeltaCheck = exports.getWhatChanged = exports.getHealthReport = exports.dailyHealthReport = exports.hourlyDriftCheck = exports.scheduledThresholdCheck = exports.getEnsembleDrift = exports.runThresholdCheck = exports.testAlert = exports.configureAlerts = exports.acknowledgeAlert = exports.getAlerts = void 0;
exports.createAlert = createAlert;
exports.dispatchAlert = dispatchAlert;
exports.checkThresholds = checkThresholds;
exports.checkEnsembleDrift = checkEnsembleDrift;
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../../utils");
// Secrets for external services
const DISCORD_WEBHOOK_URL = (0, params_1.defineSecret)('DISCORD_WEBHOOK_URL');
const ALERT_EMAIL = (0, params_1.defineSecret)('ALERT_EMAIL');
// Default thresholds
const DEFAULT_THRESHOLDS = {
    ingestionStallMinutes: 120, // 2 hours without new intel
    ingestionDropPercent: 70, // 70% drop from average
    assessmentLatencyMs: 45000, // 45 second p95
    errorRatePercent: 10, // 10% error rate
    jsonParseErrorCount: 5, // 5 JSON errors in an hour
    ensembleDriftPercent: 25 // 25% divergence from Polymarket
};
// Cooldown periods to prevent alert spam (in minutes)
const ALERT_COOLDOWNS = {
    'ingestion_stall': 60,
    'ingestion_drop': 30,
    'high_latency': 30,
    'high_error_rate': 15,
    'json_parse_errors': 30,
    'ensemble_drift': 60,
    'critical_failure': 5
};
// Helper to get alert configuration
async function getAlertConfig() {
    const db = (0, utils_1.getDb)();
    const configSnap = await db.ref('system/alertConfig').once('value');
    return configSnap.val() || {};
}
// ============================================================
// ALERT CREATION & STORAGE
// ============================================================
/**
 * Create and store an alert
 */
async function createAlert(type, severity, title, message, details, channels = ['dashboard']) {
    const db = (0, utils_1.getDb)();
    // Check cooldown
    const cooldownKey = `system/alertCooldowns/${type}`;
    const cooldownSnap = await db.ref(cooldownKey).once('value');
    const lastAlert = cooldownSnap.val();
    const cooldownMinutes = ALERT_COOLDOWNS[type] || 30;
    if (lastAlert && Date.now() - lastAlert < cooldownMinutes * 60 * 1000) {
        firebase_functions_1.logger.debug(`Alert ${type} on cooldown, skipping`);
        return null;
    }
    const alertId = `alert_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const alert = {
        id: alertId,
        type,
        severity,
        title,
        message,
        details,
        timestamp: Date.now(),
        acknowledged: false,
        channels,
        sent: {
            dashboard: true
        }
    };
    // Store alert
    await db.ref(`system/alerts/${alertId}`).set(alert);
    // Update cooldown
    await db.ref(cooldownKey).set(Date.now());
    // Update unacknowledged count
    await db.ref('system/alertStats/unacknowledged').transaction((count) => (count || 0) + 1);
    firebase_functions_1.logger.info(`Alert created: ${severity.toUpperCase()} - ${title}`);
    return alert;
}
// ============================================================
// NOTIFICATION CHANNELS
// ============================================================
/**
 * Send alert to Discord webhook
 */
async function sendDiscordAlert(alert, webhookUrl) {
    try {
        const axios = (0, utils_1.getAxios)();
        // Color based on severity
        const colors = {
            critical: 0xFF0000, // Red
            warning: 0xFFA500, // Orange
            info: 0x0099FF // Blue
        };
        const embed = {
            title: `${alert.severity === 'critical' ? '🚨' : alert.severity === 'warning' ? '⚠️' : 'ℹ️'} ${alert.title}`,
            description: alert.message,
            color: colors[alert.severity],
            fields: alert.details ? Object.entries(alert.details).map(([key, value]) => ({
                name: key,
                value: String(value),
                inline: true
            })) : [],
            timestamp: new Date(alert.timestamp).toISOString(),
            footer: {
                text: `AIE Alert System | ${alert.type}`
            }
        };
        await axios.post(webhookUrl, {
            username: 'AIE Alerts',
            embeds: [embed]
        });
        firebase_functions_1.logger.info(`Discord alert sent: ${alert.id}`);
        return true;
    }
    catch (error) {
        firebase_functions_1.logger.error('Discord alert failed:', error);
        return false;
    }
}
/**
 * Send alert via email (using external service like SendGrid/Mailgun)
 * This is a placeholder - implement with your preferred email service
 */
async function sendEmailAlert(alert, email) {
    try {
        // TODO: Implement with SendGrid, Mailgun, or similar
        // For now, just log
        firebase_functions_1.logger.info(`Email alert would be sent to ${email}: ${alert.title}`);
        // Example SendGrid implementation:
        // const sgMail = require('@sendgrid/mail');
        // sgMail.setApiKey(process.env.SENDGRID_API_KEY);
        // await sgMail.send({
        //   to: email,
        //   from: 'alerts@your-domain.com',
        //   subject: `[AIE ${alert.severity.toUpperCase()}] ${alert.title}`,
        //   text: `${alert.message}\n\nDetails: ${JSON.stringify(alert.details, null, 2)}`,
        //   html: `<h2>${alert.title}</h2><p>${alert.message}</p><pre>${JSON.stringify(alert.details, null, 2)}</pre>`
        // });
        return true;
    }
    catch (error) {
        firebase_functions_1.logger.error('Email alert failed:', error);
        return false;
    }
}
/**
 * Dispatch alert to all configured channels
 */
async function dispatchAlert(alert) {
    const db = (0, utils_1.getDb)();
    const channels = alert.channels.includes('all')
        ? ['discord', 'email', 'dashboard']
        : alert.channels;
    // Get config
    const configSnap = await db.ref('system/alertConfig').once('value');
    const config = configSnap.val() || {};
    // Discord
    if (channels.includes('discord') && config.discordWebhook) {
        const sent = await sendDiscordAlert(alert, config.discordWebhook);
        await db.ref(`system/alerts/${alert.id}/sent/discord`).set(sent);
    }
    // Email
    if (channels.includes('email') && config.alertEmail) {
        const sent = await sendEmailAlert(alert, config.alertEmail);
        await db.ref(`system/alerts/${alert.id}/sent/email`).set(sent);
    }
}
// ============================================================
// THRESHOLD MONITORING
// ============================================================
/**
 * Check all thresholds and create alerts as needed
 */
async function checkThresholds() {
    const db = (0, utils_1.getDb)();
    const now = Date.now();
    const alertsCreated = [];
    // Get thresholds (allow override from DB)
    const thresholdSnap = await db.ref('system/alertThresholds').once('value');
    const thresholds = Object.assign(Object.assign({}, DEFAULT_THRESHOLDS), (thresholdSnap.val() || {}));
    // 1. Check ingestion stall
    try {
        const lastPacketSnap = await db.ref('osint_packets/ukraine/packets')
            .orderByChild('timestamp')
            .limitToLast(1)
            .once('value');
        const packets = lastPacketSnap.val() || {};
        const lastPacket = Object.values(packets)[0];
        if (lastPacket) {
            const minutesSinceLastPacket = (now - lastPacket.timestamp) / (60 * 1000);
            if (minutesSinceLastPacket > thresholds.ingestionStallMinutes) {
                const alert = await createAlert('ingestion_stall', 'critical', 'Intel Ingestion Stalled', `No new intel packets in ${Math.round(minutesSinceLastPacket)} minutes`, { lastPacketTime: new Date(lastPacket.timestamp).toISOString(), minutesAgo: Math.round(minutesSinceLastPacket) }, ['all']);
                if (alert) {
                    alertsCreated.push(alert.id);
                    await dispatchAlert(alert);
                }
            }
        }
    }
    catch (error) {
        firebase_functions_1.logger.warn('Ingestion stall check failed:', error);
    }
    // 2. Check telemetry for error rates
    try {
        const lastHour = now - 60 * 60 * 1000;
        const hourKey = Math.floor(lastHour / (60 * 60 * 1000)) * (60 * 60 * 1000);
        const ingestionSnap = await db.ref(`telemetry/metrics/ingestion/count/${hourKey}`).once('value');
        const errorSnap = await db.ref(`telemetry/metrics/ingestion/errors/${hourKey}`).once('value');
        const ingestionData = ingestionSnap.val() || {};
        const errorData = errorSnap.val() || {};
        const totalIngestion = Object.keys(ingestionData).length;
        const totalErrors = Object.keys(errorData).length;
        if (totalIngestion > 10) { // Only check if meaningful sample
            const errorRate = (totalErrors / totalIngestion) * 100;
            if (errorRate > thresholds.errorRatePercent) {
                const alert = await createAlert('high_error_rate', 'warning', 'High Ingestion Error Rate', `Error rate is ${errorRate.toFixed(1)}% (threshold: ${thresholds.errorRatePercent}%)`, { errorRate: errorRate.toFixed(1), totalIngestion, totalErrors }, ['discord', 'dashboard']);
                if (alert) {
                    alertsCreated.push(alert.id);
                    await dispatchAlert(alert);
                }
            }
        }
    }
    catch (error) {
        firebase_functions_1.logger.warn('Error rate check failed:', error);
    }
    // 3. Check assessment latency
    try {
        const lastHour = now - 60 * 60 * 1000;
        const hourKey = Math.floor(lastHour / (60 * 60 * 1000)) * (60 * 60 * 1000);
        const latencySnap = await db.ref(`telemetry/metrics/assessment/latency/${hourKey}`).once('value');
        const latencyData = latencySnap.val() || {};
        const latencies = Object.values(latencyData).map((d) => d.value).sort((a, b) => a - b);
        if (latencies.length >= 5) {
            const p95 = latencies[Math.floor(latencies.length * 0.95)];
            if (p95 > thresholds.assessmentLatencyMs) {
                const alert = await createAlert('high_latency', 'warning', 'High Assessment Latency', `P95 latency is ${(p95 / 1000).toFixed(1)}s (threshold: ${(thresholds.assessmentLatencyMs / 1000)}s)`, { p95Ms: p95, thresholdMs: thresholds.assessmentLatencyMs, sampleSize: latencies.length }, ['discord', 'dashboard']);
                if (alert) {
                    alertsCreated.push(alert.id);
                    await dispatchAlert(alert);
                }
            }
        }
    }
    catch (error) {
        firebase_functions_1.logger.warn('Latency check failed:', error);
    }
    // 4. Check ensemble drift (detailed check in separate function)
    try {
        const driftResult = await checkEnsembleDrift(thresholds.ensembleDriftPercent);
        if (driftResult.hasDrift) {
            const alert = await createAlert('ensemble_drift', driftResult.severity, 'Ensemble Prediction Drift Detected', driftResult.message, driftResult.details, ['all']);
            if (alert) {
                alertsCreated.push(alert.id);
                await dispatchAlert(alert);
            }
        }
    }
    catch (error) {
        firebase_functions_1.logger.warn('Ensemble drift check failed:', error);
    }
    return {
        checked: ['ingestion_stall', 'error_rate', 'latency', 'ensemble_drift'],
        alertsCreated
    };
}
/**
 * Check for ensemble prediction drift vs Polymarket
 */
async function checkEnsembleDrift(thresholdPercent = 25) {
    var _a;
    const db = (0, utils_1.getDb)();
    const drifts = [];
    try {
        // Get recent AIE assessments
        const regionsToCheck = ['ukraine', 'israel', 'gaza', 'iran', 'china'];
        for (const region of regionsToCheck) {
            const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
            const markets = marketsSnap.val() || {};
            for (const [marketId, market] of Object.entries(markets)) {
                // Get latest deep assessment
                const assessmentSnap = await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).once('value');
                const assessment = assessmentSnap.val();
                if (!assessment || !assessment.probability)
                    continue;
                // Get Polymarket price
                const polymarketPrice = ((_a = market.outcomePrices) === null || _a === void 0 ? void 0 : _a[0])
                    ? parseFloat(market.outcomePrices[0]) * 100
                    : null;
                if (polymarketPrice === null)
                    continue;
                const aiePrice = assessment.probability;
                const drift = Math.abs(aiePrice - polymarketPrice);
                drifts.push({
                    marketId,
                    aie: aiePrice,
                    polymarket: polymarketPrice,
                    drift
                });
            }
        }
        if (drifts.length === 0) {
            return { hasDrift: false, severity: 'info', message: 'No data to check', details: {} };
        }
        // Calculate stats
        const avgDrift = drifts.reduce((sum, d) => sum + d.drift, 0) / drifts.length;
        const maxDrift = Math.max(...drifts.map(d => d.drift));
        const highDriftCount = drifts.filter(d => d.drift > thresholdPercent).length;
        // Store drift metrics
        await db.ref('system/driftMetrics').push({
            timestamp: Date.now(),
            avgDrift,
            maxDrift,
            highDriftCount,
            totalMarkets: drifts.length
        });
        // Check thresholds
        if (maxDrift > 40 || highDriftCount >= 3) {
            return {
                hasDrift: true,
                severity: 'critical',
                message: `Severe ensemble drift detected: ${highDriftCount} markets diverge >25% from Polymarket`,
                details: {
                    avgDrift: avgDrift.toFixed(1) + '%',
                    maxDrift: maxDrift.toFixed(1) + '%',
                    highDriftCount,
                    totalMarkets: drifts.length,
                    worstMarkets: drifts
                        .sort((a, b) => b.drift - a.drift)
                        .slice(0, 3)
                        .map(d => `${d.marketId}: AIE ${d.aie.toFixed(0)}% vs PM ${d.polymarket.toFixed(0)}%`)
                }
            };
        }
        if (avgDrift > thresholdPercent || highDriftCount >= 1) {
            return {
                hasDrift: true,
                severity: 'warning',
                message: `Ensemble drift detected: avg ${avgDrift.toFixed(1)}% divergence from Polymarket`,
                details: {
                    avgDrift: avgDrift.toFixed(1) + '%',
                    maxDrift: maxDrift.toFixed(1) + '%',
                    highDriftCount,
                    totalMarkets: drifts.length
                }
            };
        }
        return { hasDrift: false, severity: 'info', message: 'No significant drift', details: { avgDrift: avgDrift.toFixed(1) + '%' } };
    }
    catch (error) {
        firebase_functions_1.logger.error('Ensemble drift check error:', error);
        return { hasDrift: false, severity: 'info', message: 'Check failed', details: { error: error.message } };
    }
}
// ============================================================
// HTTP ENDPOINTS
// ============================================================
/**
 * Get active alerts
 */
exports.getAlerts = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const includeAcknowledged = req.query.includeAcknowledged === 'true';
        const limit = parseInt(req.query.limit) || 50;
        let query = db.ref('system/alerts')
            .orderByChild('timestamp')
            .limitToLast(limit);
        const snap = await query.once('value');
        const alerts = snap.val() || {};
        let alertList = Object.values(alerts);
        if (!includeAcknowledged) {
            alertList = alertList.filter(a => !a.acknowledged);
        }
        // Sort by timestamp descending
        alertList.sort((a, b) => b.timestamp - a.timestamp);
        // Get stats
        const statsSnap = await db.ref('system/alertStats').once('value');
        const stats = statsSnap.val() || { unacknowledged: 0 };
        res.json({
            ok: true,
            alerts: alertList,
            stats: {
                total: alertList.length,
                unacknowledged: stats.unacknowledged || alertList.filter(a => !a.acknowledged).length
            }
        });
    }
    catch (error) {
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Acknowledge an alert
 */
exports.acknowledgeAlert = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const { alertId, userId } = req.body;
        if (!alertId) {
            res.status(400).json({ ok: false, error: 'alertId required' });
            return;
        }
        const db = (0, utils_1.getDb)();
        await db.ref(`system/alerts/${alertId}`).update({
            acknowledged: true,
            acknowledgedAt: Date.now(),
            acknowledgedBy: userId || 'unknown'
        });
        // Decrement unacknowledged count
        await db.ref('system/alertStats/unacknowledged').transaction((count) => Math.max(0, (count || 1) - 1));
        res.json({ ok: true, acknowledged: alertId });
    }
    catch (error) {
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Configure alert settings
 */
exports.configureAlerts = (0, https_1.onRequest)({ cors: true, secrets: [DISCORD_WEBHOOK_URL, ALERT_EMAIL] }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const { discordWebhook, alertEmail, thresholds } = req.body;
        const config = {};
        // Use provided values or secrets
        if (discordWebhook) {
            config.discordWebhook = discordWebhook;
        }
        else if (DISCORD_WEBHOOK_URL.value()) {
            config.discordWebhook = DISCORD_WEBHOOK_URL.value();
        }
        if (alertEmail) {
            config.alertEmail = alertEmail;
        }
        else if (ALERT_EMAIL.value()) {
            config.alertEmail = ALERT_EMAIL.value();
        }
        if (Object.keys(config).length > 0) {
            await db.ref('system/alertConfig').update(config);
        }
        if (thresholds) {
            await db.ref('system/alertThresholds').update(thresholds);
        }
        res.json({
            ok: true,
            message: 'Alert configuration updated',
            config: {
                discordConfigured: !!config.discordWebhook,
                emailConfigured: !!config.alertEmail,
                thresholds: thresholds || DEFAULT_THRESHOLDS
            }
        });
    }
    catch (error) {
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Test alert system
 */
exports.testAlert = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const channel = req.query.channel || 'dashboard';
        const alert = await createAlert('test', 'info', 'Test Alert', 'This is a test alert to verify the alerting system is working correctly.', { timestamp: new Date().toISOString(), requestedChannel: channel }, [channel]);
        if (alert && channel !== 'dashboard') {
            await dispatchAlert(alert);
        }
        res.json({
            ok: true,
            message: `Test alert created and dispatched to ${channel}`,
            alertId: alert === null || alert === void 0 ? void 0 : alert.id
        });
    }
    catch (error) {
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Manual threshold check
 */
exports.runThresholdCheck = (0, https_1.onRequest)({ cors: true, timeoutSeconds: 60 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const result = await checkThresholds();
        res.json(Object.assign(Object.assign({ ok: true }, result), { timestamp: Date.now() }));
    }
    catch (error) {
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Get ensemble drift report
 */
exports.getEnsembleDrift = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const threshold = parseInt(req.query.threshold) || 25;
        const result = await checkEnsembleDrift(threshold);
        // Get historical drift
        const db = (0, utils_1.getDb)();
        const historySnap = await db.ref('system/driftMetrics')
            .orderByChild('timestamp')
            .limitToLast(24)
            .once('value');
        const history = historySnap.val() || {};
        res.json({
            ok: true,
            current: result,
            history: Object.values(history).sort((a, b) => a.timestamp - b.timestamp)
        });
    }
    catch (error) {
        res.status(500).json({ ok: false, error: error.message });
    }
});
// ============================================================
// SCHEDULED CHECKS
// ============================================================
/**
 * Run threshold checks every 15 minutes
 */
exports.scheduledThresholdCheck = (0, scheduler_1.onSchedule)({ schedule: 'every 15 minutes', memory: '256MiB', timeoutSeconds: 120 }, async () => {
    firebase_functions_1.logger.info('Running scheduled threshold check');
    try {
        const result = await checkThresholds();
        firebase_functions_1.logger.info('Threshold check complete', result);
    }
    catch (error) {
        firebase_functions_1.logger.error('Scheduled threshold check failed:', error);
        // Try to create a critical alert about the failure
        try {
            await createAlert('critical_failure', 'critical', 'Alert System Failure', 'The scheduled threshold check itself failed', { error: error.message }, ['all']);
        }
        catch (_a) {
            // Last resort logging
            firebase_functions_1.logger.error('Failed to create alert about threshold check failure');
        }
    }
});
/**
 * Hourly ensemble drift check
 */
exports.hourlyDriftCheck = (0, scheduler_1.onSchedule)({ schedule: 'every 1 hours', memory: '256MiB', timeoutSeconds: 60 }, async () => {
    firebase_functions_1.logger.info('Running hourly drift check');
    try {
        const result = await checkEnsembleDrift(25);
        if (result.hasDrift) {
            const alert = await createAlert('ensemble_drift', result.severity, 'Ensemble Prediction Drift', result.message, result.details, result.severity === 'critical' ? ['all'] : ['discord', 'dashboard']);
            if (alert) {
                await dispatchAlert(alert);
            }
        }
        firebase_functions_1.logger.info('Drift check complete', result);
    }
    catch (error) {
        firebase_functions_1.logger.error('Hourly drift check failed:', error);
    }
});
async function generateHealthReport() {
    var _a;
    const db = (0, utils_1.getDb)();
    const now = Date.now();
    const yesterday = now - 24 * 60 * 60 * 1000;
    // Get ingestion stats
    const ingestSnap = await db.ref('system/telemetry/ingestion').once('value');
    const ingestData = ingestSnap.val() || {};
    let totalPackets = 0;
    const sources = {};
    Object.values(ingestData).forEach((entry) => {
        if (entry.timestamp > yesterday) {
            totalPackets += entry.count || 1;
            const source = entry.source || 'unknown';
            sources[source] = (sources[source] || 0) + 1;
        }
    });
    // Get assessment stats
    const assessSnap = await db.ref('system/telemetry/assessments').once('value');
    const assessData = assessSnap.val() || {};
    let totalAssessments = 0;
    let totalLatency = 0;
    let errorCount = 0;
    Object.values(assessData).forEach((entry) => {
        if (entry.timestamp > yesterday) {
            totalAssessments++;
            totalLatency += entry.latency || 0;
            if (entry.error)
                errorCount++;
        }
    });
    // Get drift metrics
    const driftSnap = await db.ref('system/driftMetrics').orderByChild('timestamp').startAt(yesterday).once('value');
    const driftData = driftSnap.val() || {};
    let totalDrift = 0;
    let maxDrift = 0;
    let driftCount = 0;
    const highDriftMarkets = [];
    Object.values(driftData).forEach((entry) => {
        totalDrift += entry.avgDrift || 0;
        maxDrift = Math.max(maxDrift, entry.maxDrift || 0);
        driftCount++;
        if (entry.highDriftMarkets) {
            highDriftMarkets.push(...entry.highDriftMarkets);
        }
    });
    // Get alert stats
    const alertsSnap = await db.ref('system/alerts').orderByChild('timestamp').startAt(yesterday).once('value');
    const alertsData = alertsSnap.val() || {};
    let criticalAlerts = 0;
    let warningAlerts = 0;
    let unacknowledged = 0;
    Object.values(alertsData).forEach((alert) => {
        if (alert.severity === 'critical')
            criticalAlerts++;
        if (alert.severity === 'warning')
            warningAlerts++;
        if (!alert.acknowledged)
            unacknowledged++;
    });
    // Get validation results
    const validationSnap = await db.ref('system/validation/history').limitToLast(1).once('value');
    const validationData = validationSnap.val() || {};
    const lastValidation = Object.values(validationData)[0] || {};
    const testsRun = lastValidation.totalTests || 0;
    const testsPassed = lastValidation.passedTests || 0;
    const failedTests = ((_a = lastValidation.failures) === null || _a === void 0 ? void 0 : _a.map((f) => f.test)) || [];
    // Determine overall health
    let overallHealth = 'healthy';
    if (criticalAlerts > 0 || maxDrift > 40 || (testsRun > 0 && testsPassed / testsRun < 0.7)) {
        overallHealth = 'critical';
    }
    else if (warningAlerts > 2 || maxDrift > 25 || totalPackets < 10) {
        overallHealth = 'degraded';
    }
    return {
        date: new Date().toISOString().split('T')[0],
        ingestion: {
            totalPackets24h: totalPackets,
            avgPerHour: Math.round(totalPackets / 24),
            sources,
            stalls: totalPackets < 10 ? 1 : 0
        },
        assessments: {
            total24h: totalAssessments,
            avgLatency: totalAssessments > 0 ? Math.round(totalLatency / totalAssessments) : 0,
            errorRate: totalAssessments > 0 ? Math.round((errorCount / totalAssessments) * 100) : 0
        },
        drift: {
            avgDrift: driftCount > 0 ? Math.round(totalDrift / driftCount) : 0,
            maxDrift: Math.round(maxDrift),
            highDriftMarkets: [...new Set(highDriftMarkets)].slice(0, 5)
        },
        validation: {
            testsRun,
            testsPassed,
            failedTests
        },
        alerts: {
            critical: criticalAlerts,
            warning: warningAlerts,
            unacknowledged
        },
        overallHealth
    };
}
function formatHealthReportForDiscord(report) {
    const healthEmoji = report.overallHealth === 'healthy' ? '🟢' : report.overallHealth === 'degraded' ? '🟡' : '🔴';
    const healthColor = report.overallHealth === 'healthy' ? 0x4ade80 : report.overallHealth === 'degraded' ? 0xfbbf24 : 0xf87171;
    const title = `${healthEmoji} Daily Health Report - ${report.date}`;
    const message = `
**System Status: ${report.overallHealth.toUpperCase()}**

📥 **Ingestion (24h)**
• Total packets: ${report.ingestion.totalPackets24h}
• Avg/hour: ${report.ingestion.avgPerHour}
• Sources: ${Object.entries(report.ingestion.sources).map(([k, v]) => `${k}: ${v}`).join(', ') || 'none'}

🧠 **Assessments (24h)**
• Total: ${report.assessments.total24h}
• Avg latency: ${report.assessments.avgLatency}ms
• Error rate: ${report.assessments.errorRate}%

📊 **Drift**
• Average: ${report.drift.avgDrift}%
• Maximum: ${report.drift.maxDrift}%
${report.drift.highDriftMarkets.length > 0 ? `• High drift: ${report.drift.highDriftMarkets.join(', ')}` : ''}

✅ **Validation**
• Tests: ${report.validation.testsPassed}/${report.validation.testsRun} passed
${report.validation.failedTests.length > 0 ? `• Failed: ${report.validation.failedTests.join(', ')}` : ''}

🚨 **Alerts (24h)**
• Critical: ${report.alerts.critical}
• Warning: ${report.alerts.warning}
• Unacknowledged: ${report.alerts.unacknowledged}
`.trim();
    return { title, message, color: healthColor };
}
// Scheduled daily health report - runs at 3 AM UTC
exports.dailyHealthReport = (0, scheduler_1.onSchedule)({
    schedule: '0 3 * * *', // 3 AM UTC daily
    timeZone: 'UTC',
    memory: '512MiB',
    timeoutSeconds: 120
}, async () => {
    try {
        firebase_functions_1.logger.info('Generating daily health report...');
        const report = await generateHealthReport();
        // Store report
        const db = (0, utils_1.getDb)();
        await db.ref(`system/healthReports/${report.date}`).set(Object.assign(Object.assign({}, report), { generatedAt: Date.now() }));
        // Send to Discord
        const config = await getAlertConfig();
        if (config.discordWebhook) {
            const { title, message, color } = formatHealthReportForDiscord(report);
            await fetch(config.discordWebhook, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    embeds: [{
                            title,
                            description: message,
                            color,
                            footer: { text: 'AIE Daily Health Report' },
                            timestamp: new Date().toISOString()
                        }]
                })
            });
        }
        firebase_functions_1.logger.info('Daily health report generated', report);
    }
    catch (error) {
        firebase_functions_1.logger.error('Daily health report failed:', error);
    }
});
// Manual trigger for health report
exports.getHealthReport = (0, https_1.onRequest)({ cors: true, timeoutSeconds: 60 }, async (req, res) => {
    try {
        const report = await generateHealthReport();
        res.json({ ok: true, report });
    }
    catch (error) {
        firebase_functions_1.logger.error('Health report error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
async function computeMarketDelta(region, marketId) {
    const db = (0, utils_1.getDb)();
    // Get current assessment
    const currentSnap = await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).once('value');
    const current = currentSnap.val();
    if (!current)
        return null;
    // Get previous assessment from history
    const historySnap = await db.ref(`assessmentHistory/${region}/${marketId}`)
        .orderByChild('timestamp')
        .limitToLast(2)
        .once('value');
    const history = historySnap.val() || {};
    const historyArray = Object.values(history);
    if (historyArray.length < 2) {
        // No previous to compare
        return null;
    }
    // Sort by timestamp descending
    historyArray.sort((a, b) => b.timestamp - a.timestamp);
    const previous = historyArray[1]; // Second most recent
    const previousProb = previous.probability;
    const currentProb = current.probability;
    const delta = currentProb - previousProb;
    if (Math.abs(delta) < 2) {
        // No significant change
        return null;
    }
    // Get market question
    const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}/question`).once('value');
    const question = marketSnap.val() || marketId;
    // Analyze what changed
    const keyChanges = [];
    // Check key evidence changes
    const prevEvidence = new Set(previous.keyEvidence || []);
    const currEvidence = new Set(current.keyEvidence || []);
    let newIntelCount = 0;
    let removedIntelCount = 0;
    currEvidence.forEach(e => {
        if (!prevEvidence.has(e)) {
            newIntelCount++;
            if (keyChanges.length < 3) {
                keyChanges.push(`+ New evidence: ${e.substring(0, 80)}...`);
            }
        }
    });
    prevEvidence.forEach(e => {
        if (!currEvidence.has(e)) {
            removedIntelCount++;
        }
    });
    // Check confidence change
    if (previous.confidence !== current.confidence) {
        keyChanges.push(`Confidence changed: ${previous.confidence} → ${current.confidence}`);
    }
    // Check stance change
    if (previous.stance !== current.stance) {
        keyChanges.push(`Stance changed: ${previous.stance} → ${current.stance}`);
    }
    if (keyChanges.length === 0) {
        keyChanges.push('Minor probability adjustment based on updated analysis');
    }
    return {
        marketId,
        region,
        question,
        previousProb,
        currentProb,
        delta,
        direction: delta > 2 ? 'up' : delta < -2 ? 'down' : 'stable',
        newIntelCount,
        removedIntelCount,
        keyChanges,
        timestamp: Date.now()
    };
}
async function getRecentDeltas(region) {
    const db = (0, utils_1.getDb)();
    const deltas = [];
    // Get regions to check
    const regions = region ? [region] : ['ukraine', 'gaza', 'israel', 'china', 'iran', 'middleeast'];
    for (const r of regions) {
        const marketsSnap = await db.ref(`polymarketMarkets/${r}`).once('value');
        const markets = marketsSnap.val() || {};
        for (const marketId of Object.keys(markets)) {
            const delta = await computeMarketDelta(r, marketId);
            if (delta && Math.abs(delta.delta) >= 3) {
                deltas.push(delta);
            }
        }
    }
    // Sort by absolute delta descending
    deltas.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    return deltas.slice(0, 10); // Top 10 changes
}
// API endpoint for What Changed
exports.getWhatChanged = (0, https_1.onRequest)({ cors: true, timeoutSeconds: 60 }, async (req, res) => {
    try {
        const region = req.query.region;
        const marketId = req.query.marketId;
        if (marketId && region) {
            // Single market delta
            const delta = await computeMarketDelta(region, marketId);
            res.json({ ok: true, delta });
        }
        else {
            // All recent deltas
            const deltas = await getRecentDeltas(region);
            res.json({ ok: true, deltas, count: deltas.length });
        }
    }
    catch (error) {
        firebase_functions_1.logger.error('What changed error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
// Format delta for Discord notification
function formatDeltaForDiscord(delta) {
    const arrow = delta.direction === 'up' ? '📈' : delta.direction === 'down' ? '📉' : '➡️';
    const sign = delta.delta > 0 ? '+' : '';
    return `
${arrow} **${delta.question}**
Probability: ${delta.previousProb}% → ${delta.currentProb}% (${sign}${delta.delta}pp)
${delta.newIntelCount > 0 ? `• ${delta.newIntelCount} new intel items` : ''}
${delta.keyChanges.map(c => `• ${c}`).join('\n')}
`.trim();
}
// Scheduled delta check - runs every 6 hours
exports.scheduledDeltaCheck = (0, scheduler_1.onSchedule)({
    schedule: '0 */6 * * *', // Every 6 hours
    timeZone: 'UTC',
    memory: '512MiB',
    timeoutSeconds: 120
}, async () => {
    try {
        firebase_functions_1.logger.info('Running scheduled delta check...');
        const deltas = await getRecentDeltas();
        if (deltas.length === 0) {
            firebase_functions_1.logger.info('No significant probability changes');
            return;
        }
        // Store deltas
        const db = (0, utils_1.getDb)();
        const timestamp = Date.now();
        await db.ref(`system/deltas/${timestamp}`).set({
            deltas,
            timestamp,
            count: deltas.length
        });
        // Send to Discord if significant changes
        const significantDeltas = deltas.filter(d => Math.abs(d.delta) >= 5);
        if (significantDeltas.length > 0) {
            const config = await getAlertConfig();
            if (config.discordWebhook) {
                const message = significantDeltas.slice(0, 5).map(formatDeltaForDiscord).join('\n\n---\n\n');
                await fetch(config.discordWebhook, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        embeds: [{
                                title: '📊 Probability Changes Detected',
                                description: message,
                                color: 0xa78bfa,
                                footer: { text: `${significantDeltas.length} significant changes` },
                                timestamp: new Date().toISOString()
                            }]
                    })
                });
            }
        }
        firebase_functions_1.logger.info('Delta check complete', { count: deltas.length, significant: significantDeltas.length });
    }
    catch (error) {
        firebase_functions_1.logger.error('Scheduled delta check failed:', error);
    }
});
//# sourceMappingURL=alerting.js.map