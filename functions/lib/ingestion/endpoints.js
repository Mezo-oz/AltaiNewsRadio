"use strict";
/**
 * Ingestion HTTP Endpoints
 *
 * Exposes source registry and intel classification via HTTP.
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
exports.calculateReliability = exports.cleanupIntel = exports.getIntelSummary = exports.getUrgentIntelEndpoint = exports.getIntel = exports.classifyAndStoreBatch = exports.classifyAndStoreIntel = exports.getSourceRegistry = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const sourceRegistry_1 = require("./sourceRegistry");
const classifyIntel_1 = require("./classifyIntel");
// Secrets
const OPENAI_API_KEY = (0, params_1.defineSecret)('OPENAI_API_KEY');
// Initialize admin if needed
if (!admin.apps.length) {
    admin.initializeApp();
}
// Get Firestore instance - use named database "anrai"
function getFirestore() {
    const { getFirestore: getFs } = require('firebase-admin/firestore');
    return getFs(admin.app(), 'anrai');
}
// CORS helper
function setCorsHeaders(req, res) {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}
// ============================================================================
// SOURCE REGISTRY ENDPOINTS
// ============================================================================
/**
 * Get source registry info
 * GET: /getSourceRegistry?region=ukraine
 * GET: /getSourceRegistry (returns all regions)
 */
exports.getSourceRegistry = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const { region, tier } = req.query;
        if (region) {
            // Get sources for specific region
            const sources = (0, sourceRegistry_1.getAllSourcesForRegion)(region);
            res.json({
                ok: true,
                region,
                sources,
                count: sources.length
            });
        }
        else if (tier) {
            // Get sources by tier
            const sources = (0, sourceRegistry_1.getSourcesByTier)(parseInt(tier));
            res.json({
                ok: true,
                tier: parseInt(tier),
                sources,
                count: sources.length
            });
        }
        else {
            // Return overview
            const regions = (0, sourceRegistry_1.getAvailableRegions)();
            const stats = (0, sourceRegistry_1.getRegistryStats)();
            res.json({
                ok: true,
                regions,
                stats
            });
        }
    }
    catch (error) {
        firebase_functions_1.logger.error('getSourceRegistry error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
// ============================================================================
// INTEL CLASSIFICATION ENDPOINTS
// ============================================================================
/**
 * Classify and store a single article
 * POST: { region, sourceId, title, url, date, text }
 */
exports.classifyAndStoreIntel = (0, https_1.onRequest)({
    cors: true,
    timeoutSeconds: 60,
    secrets: [OPENAI_API_KEY]
}, async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    if (req.method !== 'POST') {
        res.status(405).json({ ok: false, error: 'POST required' });
        return;
    }
    try {
        const { region, sourceId, title, url, date, text } = req.body;
        if (!region || !sourceId || !title || !text) {
            res.status(400).json({
                ok: false,
                error: 'Required: region, sourceId, title, text'
            });
            return;
        }
        // Create raw article
        const raw = {
            id: `${sourceId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            region,
            sourceId,
            title,
            url: url || '',
            date: date || new Date().toISOString(),
            text,
            scrapedAt: new Date().toISOString()
        };
        // Classify and create packet
        const packet = await (0, classifyIntel_1.createIntelPacket)(raw);
        // Store to Firestore
        const db = getFirestore();
        await (0, classifyIntel_1.storeIntelPacket)(packet, db);
        res.json({
            ok: true,
            packet: {
                id: packet.id,
                type: packet.type,
                tags: packet.tags,
                entities: packet.entities,
                urgency: packet.urgency,
                confidence: packet.confidence,
                summary: packet.summary
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('classifyAndStoreIntel error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Batch classify and store multiple articles
 * POST: { articles: [{ region, sourceId, title, url, date, text }, ...] }
 */
exports.classifyAndStoreBatch = (0, https_1.onRequest)({
    cors: true,
    timeoutSeconds: 300,
    memory: '1GiB',
    secrets: [OPENAI_API_KEY]
}, async (req, res) => {
    var _a;
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    if (req.method !== 'POST') {
        res.status(405).json({ ok: false, error: 'POST required' });
        return;
    }
    try {
        const { articles } = req.body;
        if (!articles || !Array.isArray(articles)) {
            res.status(400).json({ ok: false, error: 'Required: articles[]' });
            return;
        }
        firebase_functions_1.logger.info(`Processing batch of ${articles.length} articles`);
        const packets = [];
        const errors = [];
        // Process in parallel with concurrency limit
        const concurrency = 5;
        for (let i = 0; i < articles.length; i += concurrency) {
            const batch = articles.slice(i, i + concurrency);
            const results = await Promise.allSettled(batch.map(async (article) => {
                const raw = {
                    id: `${article.sourceId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                    region: article.region,
                    sourceId: article.sourceId,
                    title: article.title,
                    url: article.url || '',
                    date: article.date || new Date().toISOString(),
                    text: article.text,
                    scrapedAt: new Date().toISOString()
                };
                return (0, classifyIntel_1.createIntelPacket)(raw);
            }));
            for (const result of results) {
                if (result.status === 'fulfilled') {
                    packets.push(result.value);
                }
                else {
                    errors.push(((_a = result.reason) === null || _a === void 0 ? void 0 : _a.message) || 'Unknown error');
                }
            }
        }
        // Store all packets
        const db = getFirestore();
        const storeResult = await (0, classifyIntel_1.storeIntelPacketsBatch)(packets, db);
        res.json({
            ok: true,
            processed: articles.length,
            classified: packets.length,
            stored: storeResult.success,
            failed: storeResult.failed + errors.length,
            errors: errors.slice(0, 10) // Return first 10 errors
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('classifyAndStoreBatch error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Get recent intel for a region
 * GET: /getIntel?region=ukraine&limit=20&type=military&since=2024-01-01
 */
exports.getIntel = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const { region, limit, type, minTier, since, tags, entity, entityType } = req.query;
        if (!region) {
            res.status(400).json({ ok: false, error: 'Required: region' });
            return;
        }
        const db = getFirestore();
        // Entity search
        if (entity && entityType) {
            const packets = await (0, classifyIntel_1.getIntelByEntity)(region, entityType, entity, db, parseInt(limit) || 20);
            res.json({ ok: true, packets, count: packets.length });
            return;
        }
        // Standard search
        const packets = await (0, classifyIntel_1.getRecentIntel)(region, db, {
            limit: parseInt(limit) || 20,
            type: type,
            minTier: minTier ? parseInt(minTier) : undefined,
            since: since,
            tags: tags ? tags.split(',') : undefined
        });
        res.json({ ok: true, packets, count: packets.length });
    }
    catch (error) {
        firebase_functions_1.logger.error('getIntel error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Get urgent intel across regions
 * GET: /getUrgentIntel?regions=ukraine,taiwan&minUrgency=high
 */
exports.getUrgentIntelEndpoint = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const { regions, minUrgency } = req.query;
        const regionList = regions
            ? regions.split(',')
            : (0, sourceRegistry_1.getAvailableRegions)();
        const db = getFirestore();
        const packets = await (0, classifyIntel_1.getUrgentIntel)(db, regionList, minUrgency || 'high');
        res.json({ ok: true, packets, count: packets.length });
    }
    catch (error) {
        firebase_functions_1.logger.error('getUrgentIntel error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Get intel summary for assessment generation
 * GET: /getIntelSummary?region=ukraine&days=7
 */
exports.getIntelSummary = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const { region, days } = req.query;
        if (!region) {
            res.status(400).json({ ok: false, error: 'Required: region' });
            return;
        }
        const db = getFirestore();
        const summary = await (0, classifyIntel_1.getIntelSummaryForRegion)(region, db, parseInt(days) || 7);
        res.json({ ok: true, summary });
    }
    catch (error) {
        firebase_functions_1.logger.error('getIntelSummary error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Cleanup expired intel packets
 * POST: { region } or { regions: [...] }
 */
exports.cleanupIntel = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const { region, regions } = req.body || req.query;
        const regionList = regions
            ? (Array.isArray(regions) ? regions : regions.split(','))
            : region
                ? [region]
                : (0, sourceRegistry_1.getAvailableRegions)();
        const db = getFirestore();
        let totalCleaned = 0;
        for (const r of regionList) {
            const cleaned = await (0, classifyIntel_1.cleanupExpiredIntel)(db, r);
            totalCleaned += cleaned;
        }
        res.json({ ok: true, cleaned: totalCleaned, regions: regionList });
    }
    catch (error) {
        firebase_functions_1.logger.error('cleanupIntel error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Calculate aggregate reliability for sources
 * POST: { sourceIds: [...] }
 */
exports.calculateReliability = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const { sourceIds } = req.body || {};
        if (!sourceIds || !Array.isArray(sourceIds)) {
            res.status(400).json({ ok: false, error: 'Required: sourceIds[]' });
            return;
        }
        const result = (0, sourceRegistry_1.calculateAggregateReliability)(sourceIds);
        res.json(Object.assign({ ok: true }, result));
    }
    catch (error) {
        firebase_functions_1.logger.error('calculateReliability error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
//# sourceMappingURL=endpoints.js.map