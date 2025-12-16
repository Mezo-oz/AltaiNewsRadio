"use strict";
/**
 * Dashboard Module
 *
 * Overview and monitoring endpoints.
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
exports.getSourceRankings = exports.dismissAlerts = exports.getAlerts = exports.getIntelFeed = exports.getDashboardOverview = void 0;
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const utils_1 = require("../utils");
const types_1 = require("../types");
// Initialize admin if needed
if (!admin.apps.length) {
    admin.initializeApp();
}
/**
 * Get dashboard overview
 */
exports.getDashboardOverview = (0, https_1.onRequest)({ cors: true, memory: '512MiB' }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const now = Date.now();
        const oneDayAgo = now - 24 * 60 * 60 * 1000;
        // Get market counts
        const marketsSnap = await db.ref('polymarketMarkets').once('value');
        const marketsData = marketsSnap.val() || {};
        let totalMarkets = 0;
        let activeMarkets = 0;
        const marketsByRegion = {};
        for (const region of types_1.REGIONS) {
            const regionMarkets = marketsData[region] || {};
            const count = Object.keys(regionMarkets).length;
            marketsByRegion[region] = count;
            Object.values(regionMarkets).forEach((market) => {
                totalMarkets++;
                if (!market.resolved)
                    activeMarkets++;
            });
        }
        // Get intel count (last 24h)
        const intelSnap = await db.ref('osint')
            .orderByChild('timestamp')
            .startAt(oneDayAgo)
            .once('value');
        const intelCount = intelSnap.numChildren();
        // Get alerts count
        const alertsSnap = await db.ref('alerts')
            .orderByChild('timestamp')
            .startAt(oneDayAgo)
            .once('value');
        const alertsCount = alertsSnap.numChildren();
        // Get ensemble predictions count
        const ensembleSnap = await db.ref('ensemble/predictions').once('value');
        let ensembleCount = 0;
        ensembleSnap.forEach(() => {
            ensembleCount++;
            return false;
        });
        res.json({
            markets: {
                total: totalMarkets,
                active: activeMarkets,
                byRegion: marketsByRegion
            },
            intel: {
                last24h: intelCount
            },
            alerts: {
                last24h: alertsCount
            },
            ensemble: {
                marketsTracked: ensembleCount
            },
            timestamp: now
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('getDashboardOverview error:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * Get intel feed
 */
exports.getIntelFeed = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const limit = parseInt(req.query.limit) || 50;
        const region = req.query.region;
        const db = (0, utils_1.getDb)();
        let query = db.ref('osint').orderByChild('timestamp').limitToLast(limit);
        const snap = await query.once('value');
        const intel = [];
        snap.forEach(child => {
            const item = child.val();
            if (!region || item.region === region) {
                intel.push(Object.assign({ id: child.key }, item));
            }
            return false;
        });
        // Sort by timestamp descending
        intel.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        res.json({
            intel: intel.slice(0, limit),
            count: intel.length
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('getIntelFeed error:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * Get alerts
 */
exports.getAlerts = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const limit = parseInt(req.query.limit) || 50;
        const unreadOnly = req.query.unreadOnly === 'true';
        const db = (0, utils_1.getDb)();
        const snap = await db.ref('alerts')
            .orderByChild('timestamp')
            .limitToLast(limit)
            .once('value');
        const alerts = [];
        snap.forEach(child => {
            const alert = child.val();
            if (!unreadOnly || !alert.read) {
                alerts.push(Object.assign({ id: child.key }, alert));
            }
            return false;
        });
        // Sort by timestamp descending
        alerts.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        res.json({
            alerts,
            count: alerts.length
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('getAlerts error:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * Dismiss alerts
 */
exports.dismissAlerts = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const { alertId, alertIds } = req.body;
        const db = (0, utils_1.getDb)();
        const ids = alertIds || (alertId ? [alertId] : []);
        if (ids.length === 0) {
            res.status(400).json({ error: 'alertId or alertIds required' });
            return;
        }
        const updates = {};
        for (const id of ids) {
            updates[`alerts/${id}/dismissed`] = true;
            updates[`alerts/${id}/dismissedAt`] = Date.now();
        }
        await db.ref().update(updates);
        res.json({ success: true, dismissed: ids.length });
    }
    catch (error) {
        firebase_functions_1.logger.error('dismissAlerts error:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * Get source reliability rankings
 */
exports.getSourceRankings = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const snap = await db.ref('sourceReliability').once('value');
        const sources = snap.val() || {};
        const rankings = Object.entries(sources)
            .map(([source, data]) => ({
            source,
            reliability: data.reliability || 0.5,
            articleCount: data.articleCount || 0,
            accuracyScore: data.accuracyScore || 0.5,
            lastUpdated: data.lastUpdated
        }))
            .sort((a, b) => b.reliability - a.reliability);
        res.json({
            sources: rankings,
            count: rankings.length
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('getSourceRankings error:', error);
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=dashboard.js.map