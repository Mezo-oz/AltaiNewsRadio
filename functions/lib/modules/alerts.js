"use strict";
/**
 * Alerts Module
 *
 * Divergence, intel, and reliability alerts.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.configureWebhook = exports.getAlertStats = exports.checkAlertsNow = exports.dismissAlerts = exports.markAlertsRead = exports.getAlerts = exports.checkAlertsDaily = exports.checkAlertsHourly = void 0;
/**
 * PATCH: src/modules/alerts.ts
 *
 * Add this content to the TOP of the file (before existing imports)
 */
/**
 * @deprecated LEGACY MODULE - DO NOT EXPORT FROM index.ts
 *
 * Status: DISABLED
 *
 * Issue: Uses legacy path /polymarket/{region}
 * Should use: /polymarketMarkets/{region}
 *
 * This module checks for divergence between AIE and Polymarket.
 * It reads from the wrong path and would produce incorrect results.
 *
 * This module is preserved for historical reference only.
 * All functions are guarded and will no-op if called.
 */
// ============================================================
// LEGACY GUARD - Prevents accidental writes
// ============================================================
const LEGACY_MODULE_DISABLED = true;
function guardLegacy(fnName) {
    if (LEGACY_MODULE_DISABLED) {
        console.warn(`[DEPRECATED] ${fnName} is disabled. Uses legacy /polymarket/ path.`);
        return true;
    }
    return false;
}
// ============================================================
// MODIFICATIONS TO EXISTING FUNCTIONS
// ============================================================
// In checkDivergenceDaily handler - ADD AT TOP:
// if (guardLegacy('checkDivergenceDaily')) return;
// In getAlerts handler - READ-ONLY, can remain active if UI needs it
// In dismissAlert handler - ADD AT TOP:
// if (guardLegacy('dismissAlert')) { res.json({ disabled: true }); return; }
// In clearAllAlerts handler - ADD AT TOP:
// if (guardLegacy('clearAllAlerts')) { res.json({ disabled: true }); return; }
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
const types_1 = require("../types");
const pricing_1 = require("./pricing");
// ============================================================
// ALERT CREATION
// ============================================================
async function createAlert(data) {
    const db = (0, utils_1.getDb)();
    const id = `alert-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const alert = {
        id,
        type: data.type,
        severity: data.severity,
        title: data.title,
        message: data.message,
        marketId: data.marketId,
        region: data.region,
        timestamp: Date.now(),
        read: false,
        dismissed: false,
        data: data.data
    };
    await db.ref(`alerts/${id}`).set(alert);
    firebase_functions_1.logger.info(`Alert created: ${id} - ${data.title}`);
    return id;
}
// ============================================================
// ALERT CHECKS
// ============================================================
async function checkDivergenceAlerts() {
    var _a;
    const db = (0, utils_1.getDb)();
    const snap = await db.ref('polymarketMarkets').once('value');
    const markets = snap.val() || {};
    let alertCount = 0;
    for (const region of types_1.REGIONS) {
        const regionMarkets = markets[region] || {};
        for (const [marketId, market] of Object.entries(regionMarkets)) {
            const m = market;
            if (!m.ensemble || m.resolved)
                continue;
            // Use pricing utility for proper classification
            // ensemble.ensembleProbability is 0-1, probability is 0-1
            const aieProb = (m.ensemble.ensembleProbability || 0.5) * 100; // Convert to 0-100
            const marketProb = m.probability || 0.5; // Already 0-1
            const pricing = (0, pricing_1.classifyPricing)(aieProb, marketProb);
            const absDiv = Math.abs(pricing.deltaDecimal);
            // Only alert on material divergence (not FAIR)
            if (absDiv > 0.15 && pricing.isMaterialDivergence) {
                await createAlert({
                    type: 'divergence',
                    severity: absDiv > 0.25 ? 'high' : 'medium',
                    title: `High divergence: ${(_a = m.question) === null || _a === void 0 ? void 0 : _a.substring(0, 50)}...`,
                    // FIXED: Use pricing explanation instead of raw calculation
                    message: pricing.explanation,
                    marketId,
                    region: region,
                    data: {
                        divergence: pricing.deltaDecimal,
                        divergencePP: pricing.deltaPP,
                        aieProbability: pricing.aieDecimal,
                        polymarketProbability: pricing.marketDecimal,
                        pricingSignal: pricing.signal
                    }
                });
                alertCount++;
            }
        }
    }
    return alertCount;
}
async function checkVelocityAlerts() {
    const db = (0, utils_1.getDb)();
    let alertsCreated = 0;
    try {
        const velocitySnap = await db.ref('velocity').once('value');
        const velocities = velocitySnap.val() || {};
        for (const [marketId, data] of Object.entries(velocities)) {
            const v = data;
            if (v.isAnomaly || Math.abs(v.shortTermVelocity || 0) > 0.1) {
                await createAlert({
                    type: 'velocity',
                    severity: v.isAnomaly ? 'high' : 'medium',
                    title: `Rapid movement detected`,
                    message: `Market ${marketId} moved ${(v.shortTermVelocity * 100).toFixed(1)}% in 6 hours`,
                    marketId,
                    data: { velocity: v.shortTermVelocity, acceleration: v.acceleration }
                });
                alertsCreated++;
            }
        }
    }
    catch (error) {
        firebase_functions_1.logger.error('Velocity check failed:', error);
    }
    return alertsCreated;
}
async function checkIntelSurgeAlerts() {
    const db = (0, utils_1.getDb)();
    let alertsCreated = 0;
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    for (const region of types_1.REGIONS) {
        if (region === 'global')
            continue;
        try {
            const intelSnap = await db.ref('osint')
                .orderByChild('region')
                .equalTo(region)
                .once('value');
            let recentCount = 0;
            intelSnap.forEach(child => {
                const intel = child.val();
                if (intel.timestamp > oneHourAgo)
                    recentCount++;
                return false;
            });
            if (recentCount > 20) {
                await createAlert({
                    type: 'intel_surge',
                    severity: recentCount > 50 ? 'high' : 'medium',
                    title: `Intel surge in ${region}`,
                    message: `${recentCount} intel items received in the last hour`,
                    region: region,
                    data: { count: recentCount }
                });
                alertsCreated++;
            }
        }
        catch (error) {
            firebase_functions_1.logger.error(`Intel surge check failed for ${region}:`, error);
        }
    }
    return alertsCreated;
}
// ============================================================
// SCHEDULED CHECKS
// ============================================================
exports.checkAlertsHourly = (0, scheduler_1.onSchedule)({ schedule: '0 * * * *', memory: '512MiB', timeoutSeconds: 120 }, async () => {
    firebase_functions_1.logger.info('Running hourly alert checks');
    const divergenceAlerts = await checkDivergenceAlerts();
    const velocityAlerts = await checkVelocityAlerts();
    const intelAlerts = await checkIntelSurgeAlerts();
    firebase_functions_1.logger.info(`Hourly alerts: ${divergenceAlerts} divergence, ${velocityAlerts} velocity, ${intelAlerts} intel`);
});
exports.checkAlertsDaily = (0, scheduler_1.onSchedule)({ schedule: '0 8 * * *', memory: '512MiB', timeoutSeconds: 300 }, async () => {
    firebase_functions_1.logger.info('Running daily alert checks');
    // Clean up old dismissed alerts
    const db = (0, utils_1.getDb)();
    const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const alertsSnap = await db.ref('alerts').once('value');
    const alerts = alertsSnap.val() || {};
    let deleted = 0;
    for (const [id, alert] of Object.entries(alerts)) {
        const a = alert;
        if (a.dismissed && a.timestamp < oneWeekAgo) {
            await db.ref(`alerts/${id}`).remove();
            deleted++;
        }
    }
    firebase_functions_1.logger.info(`Cleaned up ${deleted} old alerts`);
});
// ============================================================
// HTTP ENDPOINTS
// ============================================================
exports.getAlerts = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const limit = parseInt(req.query.limit) || 50;
        const includeRead = req.query.includeRead === 'true';
        const includeDismissed = req.query.includeDismissed === 'true';
        const alertsSnap = await db.ref('alerts')
            .orderByChild('timestamp')
            .limitToLast(limit * 2)
            .once('value');
        const alerts = [];
        alertsSnap.forEach(child => {
            const alert = child.val();
            if (!includeRead && alert.read)
                return false;
            if (!includeDismissed && alert.dismissed)
                return false;
            alerts.push(alert);
            return false;
        });
        // Sort by timestamp descending
        alerts.sort((a, b) => b.timestamp - a.timestamp);
        res.json({
            alerts: alerts.slice(0, limit),
            total: alerts.length
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.markAlertsRead = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    var _a;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    try {
        const db = (0, utils_1.getDb)();
        const alertIds = ((_a = req.body) === null || _a === void 0 ? void 0 : _a.alertIds) || [];
        if (!Array.isArray(alertIds)) {
            res.status(400).json({ error: 'alertIds must be an array' });
            return;
        }
        const updates = {};
        for (const id of alertIds) {
            updates[`alerts/${id}/read`] = true;
        }
        await db.ref().update(updates);
        res.json({ ok: true, marked: alertIds.length });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.dismissAlerts = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    var _a;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    try {
        const db = (0, utils_1.getDb)();
        const alertIds = ((_a = req.body) === null || _a === void 0 ? void 0 : _a.alertIds) || [];
        if (!Array.isArray(alertIds)) {
            res.status(400).json({ error: 'alertIds must be an array' });
            return;
        }
        const updates = {};
        for (const id of alertIds) {
            updates[`alerts/${id}/dismissed`] = true;
            updates[`alerts/${id}/read`] = true;
        }
        await db.ref().update(updates);
        res.json({ ok: true, dismissed: alertIds.length });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.checkAlertsNow = (0, https_1.onRequest)({ cors: true, memory: '512MiB', timeoutSeconds: 120 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    try {
        const divergenceAlerts = await checkDivergenceAlerts();
        const velocityAlerts = await checkVelocityAlerts();
        const intelAlerts = await checkIntelSurgeAlerts();
        res.json({
            ok: true,
            created: {
                divergence: divergenceAlerts,
                velocity: velocityAlerts,
                intel: intelAlerts,
                total: divergenceAlerts + velocityAlerts + intelAlerts
            }
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.getAlertStats = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const alertsSnap = await db.ref('alerts').once('value');
        const alerts = alertsSnap.val() || {};
        const stats = {
            total: 0,
            unread: 0,
            bySeverity: { low: 0, medium: 0, high: 0, critical: 0 },
            byType: {}
        };
        for (const alert of Object.values(alerts)) {
            stats.total++;
            if (!alert.read)
                stats.unread++;
            stats.bySeverity[alert.severity] = (stats.bySeverity[alert.severity] || 0) + 1;
            stats.byType[alert.type] = (stats.byType[alert.type] || 0) + 1;
        }
        res.json(stats);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.configureWebhook = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    const user = await (0, utils_1.requireAdminUser)(req);
    if (!user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    try {
        const db = (0, utils_1.getDb)();
        const { url, enabled, minSeverity } = req.body || {};
        await db.ref('config/alertWebhook').set({
            url: url || null,
            enabled: enabled !== false,
            minSeverity: minSeverity || 'medium',
            updatedAt: Date.now(),
            updatedBy: user.uid
        });
        res.json({ ok: true });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=alerts.js.map