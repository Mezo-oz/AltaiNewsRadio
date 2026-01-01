"use strict";
/**
 * Polymarket Module
 *
 * Handles fetching and updating prediction market data from Polymarket.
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
exports.getMarketsWithDivergence = exports.getMarketDetail = exports.listMarketsForRegion = exports.refreshPolymarketMarkets_manual = exports.refreshPolymarketMarkets = void 0;
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const utils_1 = require("../utils");
const types_1 = require("../types");
const pricing_1 = require("./pricing");
// Initialize admin if needed
if (!admin.apps.length) {
    admin.initializeApp();
}
// Region to Polymarket tag mapping
const REGION_TAGS = {
    ukraine: ['ukraine', 'russia', 'zelensky', 'putin', 'nato'],
    gaza: ['gaza', 'hamas', 'palestinian'],
    israel: ['israel', 'netanyahu', 'idf'],
    iran: ['iran', 'tehran', 'khamenei'],
    china: ['china', 'taiwan', 'xi jinping', 'beijing'],
    syria: ['syria', 'assad', 'damascus'],
    yemen: ['yemen', 'houthi'],
    korea: ['korea', 'kim jong', 'pyongyang'],
    venezuela: ['venezuela', 'maduro'],
    middle_east: ['middle east', 'saudi', 'gulf'],
    global: []
};
/**
 * Fetch markets from Polymarket API
 */
async function fetchPolymarketMarkets() {
    try {
        const response = await fetch('https://gamma-api.polymarket.com/markets?closed=false&limit=100', {
            headers: {
                'Accept': 'application/json'
            }
        });
        if (!response.ok) {
            throw new Error(`Polymarket API error: ${response.status}`);
        }
        const data = await response.json();
        return Array.isArray(data) ? data : [];
    }
    catch (error) {
        firebase_functions_1.logger.error('fetchPolymarketMarkets error:', error);
        return [];
    }
}
/**
 * Categorize market by region based on question/description
 */
function categorizeMarket(market) {
    const text = `${market.question || ''} ${market.description || ''}`.toLowerCase();
    for (const [region, tags] of Object.entries(REGION_TAGS)) {
        if (tags.length === 0)
            continue;
        for (const tag of tags) {
            if (text.includes(tag.toLowerCase())) {
                return region;
            }
        }
    }
    return null;
}
/**
 * Transform Polymarket API response to our format
 */
function transformMarket(market, region) {
    // Get YES probability
    let probability = 0.5;
    if (market.outcomePrices) {
        try {
            const prices = JSON.parse(market.outcomePrices);
            probability = parseFloat(prices[0]) || 0.5;
        }
        catch (_a) {
            probability = 0.5;
        }
    }
    // Try multiple fields for the question/title
    const question = market.question || market.title || market.groupItemTitle || '';
    // Skip markets without a proper question
    if (!question) {
        firebase_functions_1.logger.warn(`Market ${market.id || market.conditionId} has no question/title`);
    }
    const result = {
        id: market.id || market.conditionId || '',
        slug: market.slug || market.id || '',
        question,
        description: market.description || '',
        probability,
        volume: parseFloat(market.volume) || 0,
        liquidity: parseFloat(market.liquidity) || 0,
        endDate: market.endDate || null,
        resolved: market.closed === true,
        region,
        lastUpdated: Date.now()
    };
    // Only add resolution if it exists (avoid undefined)
    if (market.resolution !== undefined) {
        result.resolution = market.resolution;
    }
    return result;
}
/**
 * Refresh Polymarket markets - Scheduled
 */
exports.refreshPolymarketMarkets = (0, scheduler_1.onSchedule)({
    schedule: 'every 30 minutes',
    memory: '512MiB',
    timeoutSeconds: 300
}, async (event) => {
    firebase_functions_1.logger.info('Starting Polymarket refresh');
    const db = (0, utils_1.getDb)();
    try {
        const markets = await fetchPolymarketMarkets();
        firebase_functions_1.logger.info(`Fetched ${markets.length} markets from Polymarket`);
        let updated = 0;
        let skipped = 0;
        for (const market of markets) {
            const region = categorizeMarket(market);
            if (!region) {
                skipped++;
                continue;
            }
            const transformed = transformMarket(market, region);
            const marketId = transformed.slug || transformed.id;
            // Skip markets without an ID or question
            if (!marketId || !transformed.question) {
                skipped++;
                continue;
            }
            // Check if market exists and preserve assessment
            const existingSnap = await db.ref(`polymarketMarkets/${region}/${marketId}/assessment`).once('value');
            const existingAssessment = existingSnap.val();
            // Update market data
            await db.ref(`polymarketMarkets/${region}/${marketId}`).update(Object.assign(Object.assign({}, transformed), (existingAssessment && { assessment: existingAssessment })));
            // Store price history
            await db.ref(`marketHistory/${marketId}`).push({
                probability: transformed.probability,
                volume: transformed.volume,
                timestamp: Date.now()
            });
            updated++;
        }
        firebase_functions_1.logger.info(`Polymarket refresh complete: ${updated} updated, ${skipped} skipped`);
        // Update last refresh timestamp
        await db.ref('system/lastPolymarketRefresh').set(Date.now());
    }
    catch (error) {
        firebase_functions_1.logger.error('refreshPolymarketMarkets error:', error);
    }
});
/**
 * Manual trigger for Polymarket refresh
 */
exports.refreshPolymarketMarkets_manual = (0, https_1.onRequest)({
    cors: true,
    memory: '512MiB',
    timeoutSeconds: 300
}, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const markets = await fetchPolymarketMarkets();
        let updated = 0;
        for (const market of markets) {
            const region = categorizeMarket(market);
            if (!region)
                continue;
            const transformed = transformMarket(market, region);
            const marketId = transformed.slug || transformed.id;
            // Skip markets without an ID or question
            if (!marketId || !transformed.question)
                continue;
            await db.ref(`polymarketMarkets/${region}/${marketId}`).update(transformed);
            updated++;
        }
        await db.ref('system/lastPolymarketRefresh').set(Date.now());
        res.json({
            success: true,
            fetched: markets.length,
            updated,
            timestamp: Date.now()
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('refreshPolymarketMarkets_manual error:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * List markets for a region
 */
exports.listMarketsForRegion = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    var _a;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const region = (req.query.region || ((_a = req.body) === null || _a === void 0 ? void 0 : _a.region));
        if (!region) {
            res.status(400).json({ error: 'region required' });
            return;
        }
        const db = (0, utils_1.getDb)();
        const snap = await db.ref(`polymarketMarkets/${region}`).once('value');
        const markets = snap.val() || {};
        const marketList = Object.entries(markets).map(([id, data]) => (Object.assign({ id }, data)));
        // Sort by volume
        marketList.sort((a, b) => (b.volume || 0) - (a.volume || 0));
        res.json({
            region,
            markets: marketList,
            count: marketList.length
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('listMarketsForRegion error:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * Get single market detail
 */
exports.getMarketDetail = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    var _a, _b;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const region = (req.query.region || ((_a = req.body) === null || _a === void 0 ? void 0 : _a.region));
        const marketId = (req.query.marketId || ((_b = req.body) === null || _b === void 0 ? void 0 : _b.marketId));
        if (!region || !marketId) {
            res.status(400).json({ error: 'region and marketId required' });
            return;
        }
        const db = (0, utils_1.getDb)();
        const snap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
        const market = snap.val();
        if (!market) {
            res.status(404).json({ error: 'Market not found' });
            return;
        }
        // Get price history
        const historySnap = await db.ref(`marketHistory/${marketId}`)
            .orderByChild('timestamp')
            .limitToLast(100)
            .once('value');
        const history = [];
        historySnap.forEach(child => {
            history.push(child.val());
            return false;
        });
        res.json(Object.assign(Object.assign({ id: marketId, region }, market), { priceHistory: history }));
    }
    catch (error) {
        firebase_functions_1.logger.error('getMarketDetail error:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * Get markets with high divergence between AIE and Polymarket
 */
exports.getMarketsWithDivergence = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const threshold = parseFloat(req.query.threshold) || 0.1;
        const db = (0, utils_1.getDb)();
        const snap = await db.ref('polymarketMarkets').once('value');
        const allMarkets = snap.val() || {};
        const divergentMarkets = [];
        for (const region of types_1.REGIONS) {
            const regionMarkets = allMarkets[region] || {};
            for (const [id, market] of Object.entries(regionMarkets)) {
                const m = market;
                if (!m.assessment || m.resolved)
                    continue;
                // Get raw values
                const aieRaw = m.assessment.probability; // 0-100
                const marketRaw = m.probability || 0.5; // 0-1
                // Use pricing utility for proper classification
                const pricing = (0, pricing_1.classifyPricing)(aieRaw, marketRaw);
                // Only include if above threshold AND not FAIR
                if (Math.abs(pricing.deltaDecimal) >= threshold && pricing.isMaterialDivergence) {
                    divergentMarkets.push({
                        id,
                        region,
                        question: m.question,
                        // FIXED: All probabilities in 0-1 decimal format
                        probabilityMarket: pricing.marketDecimal,
                        probabilityAIE: pricing.aieDecimal,
                        divergence: pricing.deltaDecimal,
                        // NEW: Pricing classification
                        pricing: pricing.signal,
                        pricingExplanation: pricing.explanation,
                        // Legacy fields (for backwards compatibility)
                        confidence: m.assessment.confidence,
                        volume: m.volume
                    });
                }
            }
        }
        // Sort by absolute divergence
        divergentMarkets.sort((a, b) => Math.abs(b.divergence) - Math.abs(a.divergence));
        res.json({
            markets: divergentMarkets,
            count: divergentMarkets.length,
            threshold,
            // NEW: Meta information
            meta: {
                probabilityUnit: 'decimal',
                note: 'All probabilities are 0-1 decimals. Markets with FAIR pricing are excluded.'
            }
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('getMarketsWithDivergence error:', error);
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=polymarket.js.map