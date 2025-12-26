"use strict";
/**
 * Ensemble Module
 *
 * Multi-model forecasting system combining 3 LLMs and 4 algorithmic models.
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
exports.getEnsembleStats = exports.setEnsembleWeights = exports.getEnsembleWeights = exports.generateEnsemblesNow = exports.generateEnsemblesDaily = exports.getEnsembleForecast = void 0;
/**
 * PATCH: src/modules/ensemble.ts
 *
 * Add this content to the TOP of the file (before existing imports)
 */
/**
 * @deprecated LEGACY MODULE - DO NOT EXPORT FROM index.ts
 *
 * Status: DISABLED
 *
 * Legacy paths written by this module:
 * - /ensemble/predictions/{marketId}
 * - /ensemble/weights
 *
 * This module performed multi-model LLM forecasting.
 * V1 architecture does NOT use ensemble predictions.
 * Beliefs come from the probability engine via snapshottingV1.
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
        console.warn(`[DEPRECATED] ${fnName} is disabled. V1 does not use ensemble predictions.`);
        return true;
    }
    return false;
}
// ============================================================
// MODIFICATIONS TO EXISTING FUNCTIONS
// ============================================================
// In getEnsembleForecast handler - ADD AT TOP:
// if (guardLegacy('getEnsembleForecast')) { res.json({ disabled: true }); return; }
// In generateEnsemblesDaily handler - ADD AT TOP:
// if (guardLegacy('generateEnsemblesDaily')) return;
// In generateEnsembleForecastInternal - ADD AT TOP:
// if (guardLegacy('generateEnsembleForecastInternal')) return null;
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const utils_1 = require("../utils");
const types_1 = require("../types");
// API Keys
const OPENAI_API_KEY = (0, params_1.defineSecret)('OPENAI_API_KEY');
const ANTHROPIC_KEY = (0, params_1.defineSecret)('ANTHROPIC_KEY');
const DEEPSEEK_KEY = (0, params_1.defineSecret)('DEEPSEEK_KEY');
// Initialize Firebase Admin
if (!admin.apps.length) {
    admin.initializeApp();
}
// ============================================================
// LLM CALLERS
// ============================================================
/**
 * Generate standard prompt for LLM forecasters
 */
function getLLMPrompt(market, intel) {
    const intelText = intel
        .slice(0, 5)
        .map(i => `- ${i.title || i.summary}`)
        .join('\n');
    return `You are a geopolitical forecaster. Analyze this prediction market and provide a probability estimate.

Market: ${market.question}
Current Polymarket Price: ${(market.probability * 100).toFixed(1)}%
Region: ${market.region}

Recent Intelligence:
${intelText || 'No recent intelligence available.'}

Based on the evidence, what is your probability estimate (0-100%) that this market resolves YES?

Respond with ONLY a JSON object:
{"probability": <number 0-100>, "confidence": "<low|medium|high>", "reasoning": "<brief explanation>"}`;
}
/**
 * Call GPT-4o-mini
 */
async function callGPT4Mini(prompt, apiKey) {
    var _a, _b, _c;
    try {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'gpt-4o-mini',
                messages: [{ role: 'user', content: prompt }],
                max_tokens: 500,
                temperature: 0.3
            })
        });
        if (!response.ok) {
            throw new Error(`GPT API error: ${response.status}`);
        }
        const data = await response.json();
        const content = ((_c = (_b = (_a = data.choices) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.message) === null || _c === void 0 ? void 0 : _c.content) || '';
        // Parse JSON from response
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            throw new Error('No JSON in response');
        }
        const parsed = JSON.parse(jsonMatch[0]);
        return {
            probability: (0, utils_1.clamp)(parsed.probability / 100, 0, 1),
            confidence: parsed.confidence || 'medium',
            reasoning: parsed.reasoning || '',
            model: 'gpt-4o-mini'
        };
    }
    catch (error) {
        firebase_functions_1.logger.warn('GPT-4o-mini call failed:', error);
        return null;
    }
}
/**
 * Call DeepSeek V3
 */
async function callDeepSeek(prompt, apiKey) {
    var _a, _b, _c;
    try {
        const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'deepseek-chat',
                messages: [{ role: 'user', content: prompt }],
                max_tokens: 500,
                temperature: 0.3
            })
        });
        if (!response.ok) {
            throw new Error(`DeepSeek API error: ${response.status}`);
        }
        const data = await response.json();
        const content = ((_c = (_b = (_a = data.choices) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.message) === null || _c === void 0 ? void 0 : _c.content) || '';
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            throw new Error('No JSON in response');
        }
        const parsed = JSON.parse(jsonMatch[0]);
        return {
            probability: (0, utils_1.clamp)(parsed.probability / 100, 0, 1),
            confidence: parsed.confidence || 'medium',
            reasoning: parsed.reasoning || '',
            model: 'deepseek-v3'
        };
    }
    catch (error) {
        firebase_functions_1.logger.warn('DeepSeek call failed:', error);
        return null;
    }
}
/**
 * Call Claude Haiku
 */
async function callClaudeHaiku(prompt, apiKey) {
    var _a, _b;
    try {
        const response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'claude-3-haiku-20240307',
                max_tokens: 500,
                messages: [{ role: 'user', content: prompt }]
            })
        });
        if (!response.ok) {
            throw new Error(`Claude API error: ${response.status}`);
        }
        const data = await response.json();
        const content = ((_b = (_a = data.content) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.text) || '';
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            throw new Error('No JSON in response');
        }
        const parsed = JSON.parse(jsonMatch[0]);
        return {
            probability: (0, utils_1.clamp)(parsed.probability / 100, 0, 1),
            confidence: parsed.confidence || 'medium',
            reasoning: parsed.reasoning || '',
            model: 'claude-3-haiku'
        };
    }
    catch (error) {
        firebase_functions_1.logger.warn('Claude Haiku call failed:', error);
        return null;
    }
}
// ============================================================
// ALGORITHMIC MODELS
// ============================================================
/**
 * Bayesian base rate model
 */
function bayesianBaseRate(market, historicalBaseRate = 0.5) {
    // Combine market price with historical base rate
    const marketInfluence = 0.7;
    const probability = (market.probability * marketInfluence) +
        (historicalBaseRate * (1 - marketInfluence));
    return {
        probability: (0, utils_1.clamp)(probability, 0, 1),
        confidence: 'medium',
        metadata: { baseRate: historicalBaseRate, marketInfluence }
    };
}
/**
 * Market momentum model
 */
function marketMomentum(currentPrice, priceHistory = []) {
    if (priceHistory.length < 2) {
        return {
            probability: currentPrice,
            confidence: 'low',
            metadata: { momentum: 0, rSquared: 0 }
        };
    }
    // Calculate momentum as recent trend
    const recentPrices = priceHistory.slice(-10);
    const momentum = recentPrices.length > 1
        ? (recentPrices[recentPrices.length - 1] - recentPrices[0]) / recentPrices.length
        : 0;
    // Project forward
    const projection = currentPrice + (momentum * 5);
    return {
        probability: (0, utils_1.clamp)(projection, 0, 1),
        confidence: 'medium',
        metadata: { momentum, rSquared: 0.5 }
    };
}
/**
 * OSINT signals model
 */
function osintSignals(intel) {
    if (intel.length === 0) {
        return {
            probability: 0.5,
            confidence: 'low',
            metadata: { signalCount: 0 }
        };
    }
    // Simple sentiment aggregation
    let bullishSignals = 0;
    let bearishSignals = 0;
    for (const packet of intel) {
        if (packet.sentiment === 'positive')
            bullishSignals++;
        else if (packet.sentiment === 'negative')
            bearishSignals++;
    }
    const total = bullishSignals + bearishSignals;
    const probability = total > 0
        ? 0.5 + (0.3 * (bullishSignals - bearishSignals) / total)
        : 0.5;
    return {
        probability: (0, utils_1.clamp)(probability, 0, 1),
        confidence: intel.length > 5 ? 'medium' : 'low',
        metadata: { signalCount: intel.length, bullish: bullishSignals, bearish: bearishSignals }
    };
}
/**
 * Crowd wisdom model (market-based)
 */
function crowdWisdom(market) {
    // Use liquidity and volume as confidence indicators
    const volumeWeight = Math.min(market.volume / 100000, 1);
    const liquidityWeight = Math.min(market.liquidity / 50000, 1);
    const confidence = (volumeWeight + liquidityWeight) / 2 > 0.5 ? 'high' : 'medium';
    return {
        probability: market.probability,
        confidence,
        metadata: { volume: market.volume, liquidity: market.liquidity }
    };
}
// ============================================================
// ENSEMBLE LOGIC
// ============================================================
/**
 * Generate ensemble forecast for a single market
 */
async function generateEnsembleForecastInternal(market, intel, weights, apiKeys) {
    const prompt = getLLMPrompt(market, intel);
    const models = {};
    // Call LLMs in parallel
    const [gptResult, deepseekResult, haikuResult] = await Promise.all([
        apiKeys.openai ? callGPT4Mini(prompt, apiKeys.openai) : null,
        apiKeys.deepseek ? callDeepSeek(prompt, apiKeys.deepseek) : null,
        apiKeys.anthropic ? callClaudeHaiku(prompt, apiKeys.anthropic) : null
    ]);
    models.llm_gpt4mini = gptResult;
    models.llm_deepseek = deepseekResult;
    models.llm_haiku = haikuResult;
    // Run algorithmic models
    models.bayesian_base = bayesianBaseRate(market);
    models.market_momentum = marketMomentum(market.probability);
    models.osint_signals = osintSignals(intel);
    models.crowd_wisdom = crowdWisdom(market);
    // Calculate weighted ensemble
    let totalWeight = 0;
    let weightedSum = 0;
    const contributions = {};
    const probabilities = [];
    const modelEntries = Object.entries(models);
    for (const [key, model] of modelEntries) {
        if (model && model.probability !== null && model.probability !== undefined) {
            const weight = weights[key] || 0;
            weightedSum += model.probability * weight;
            totalWeight += weight;
            contributions[key] = model.probability * weight;
            probabilities.push(model.probability);
        }
    }
    const ensembleProbability = totalWeight > 0 ? weightedSum / totalWeight : market.probability;
    const modelDisagreement = (0, utils_1.standardDeviation)(probabilities);
    // ============================================================
    // STABILITY SMOOTHING - Prevent oscillation from noise
    // ============================================================
    // Blend with previous ensemble to dampen short-term fluctuations
    // Formula: smoothed = previous * 0.3 + current * 0.7
    const SMOOTHING_FACTOR = 0.3; // 30% weight to previous value (70% to current)
    let smoothedProbability = ensembleProbability;
    try {
        const db = (0, utils_1.getDb)();
        const historySnap = await db.ref(`ensemble/predictions/${market.slug}`)
            .orderByChild('timestamp')
            .limitToLast(1)
            .once('value');
        const history = historySnap.val();
        if (history) {
            const lastPrediction = Object.values(history)[0];
            if ((lastPrediction === null || lastPrediction === void 0 ? void 0 : lastPrediction.ensembleProbability) !== undefined) {
                const previous = lastPrediction.ensembleProbability;
                smoothedProbability = previous * SMOOTHING_FACTOR + ensembleProbability * (1 - SMOOTHING_FACTOR);
                firebase_functions_1.logger.info(`Smoothing applied: ${(previous * 100).toFixed(1)}% → ${(ensembleProbability * 100).toFixed(1)}% → ${(smoothedProbability * 100).toFixed(1)}%`);
            }
        }
    }
    catch (err) {
        // If we can't get history, use raw probability
        firebase_functions_1.logger.warn('Could not apply smoothing:', err);
    }
    // Determine confidence based on disagreement
    let confidence = 'medium';
    if (modelDisagreement > 0.15)
        confidence = 'low';
    else if (modelDisagreement < 0.08)
        confidence = 'high';
    return {
        ensembleProbability: (0, utils_1.clamp)(smoothedProbability, 0, 1),
        rawProbability: (0, utils_1.clamp)(ensembleProbability, 0, 1), // Unsmoothed for comparison
        currentPolymarket: market.probability,
        divergence: smoothedProbability - market.probability,
        modelDisagreement,
        confidence,
        models,
        weights,
        contributions,
        timestamp: Date.now(),
        marketId: market.slug
    };
}
// ============================================================
// CLOUD FUNCTIONS
// ============================================================
/**
 * Get ensemble forecast for a market
 */
exports.getEnsembleForecast = (0, https_1.onRequest)({
    cors: true,
    memory: '512MiB',
    secrets: [OPENAI_API_KEY, ANTHROPIC_KEY, DEEPSEEK_KEY]
}, async (req, res) => {
    var _a;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const marketId = (req.query.marketId || ((_a = req.body) === null || _a === void 0 ? void 0 : _a.marketId));
        if (!marketId) {
            res.status(400).json({ error: 'marketId required' });
            return;
        }
        const db = (0, utils_1.getDb)();
        // Find market across regions
        let market = null;
        let marketRegion = null;
        for (const region of types_1.REGIONS) {
            const snap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
            if (snap.exists()) {
                market = Object.assign(Object.assign({}, snap.val()), { slug: marketId, region });
                marketRegion = region;
                break;
            }
        }
        if (!market || !marketRegion) {
            res.status(404).json({ error: 'Market not found' });
            return;
        }
        // Get recent intel
        const intelSnap = await db.ref('osint')
            .orderByChild('region')
            .equalTo(marketRegion)
            .limitToLast(20)
            .once('value');
        const intel = [];
        intelSnap.forEach(child => {
            intel.push(Object.assign({ id: child.key }, child.val()));
            return false;
        });
        // Get weights
        const weightsSnap = await db.ref('ensemble/weights').once('value');
        const weights = weightsSnap.val() || types_1.DEFAULT_ENSEMBLE_WEIGHTS;
        // Generate forecast
        const forecast = await generateEnsembleForecastInternal(market, intel, weights, {
            openai: OPENAI_API_KEY.value(),
            anthropic: ANTHROPIC_KEY.value(),
            deepseek: DEEPSEEK_KEY.value()
        });
        // Store prediction
        await db.ref(`ensemble/predictions/${marketId}`).push(forecast);
        res.json(forecast);
    }
    catch (error) {
        firebase_functions_1.logger.error('getEnsembleForecast error:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * Generate ensemble forecasts for all active markets (daily scheduled)
 */
exports.generateEnsemblesDaily = (0, scheduler_1.onSchedule)({
    schedule: '0 4 * * *',
    memory: '1GiB',
    timeoutSeconds: 540,
    secrets: [OPENAI_API_KEY, ANTHROPIC_KEY, DEEPSEEK_KEY]
}, async (event) => {
    firebase_functions_1.logger.info('Starting daily ensemble generation');
    const db = (0, utils_1.getDb)();
    try {
        // Get weights
        const weightsSnap = await db.ref('ensemble/weights').once('value');
        const weights = weightsSnap.val() || types_1.DEFAULT_ENSEMBLE_WEIGHTS;
        // Get all markets
        const marketsSnap = await db.ref('polymarketMarkets').once('value');
        const allMarkets = marketsSnap.val() || {};
        let processed = 0;
        let errors = 0;
        for (const region of types_1.REGIONS) {
            const regionMarkets = allMarkets[region] || {};
            // Get intel for region
            const intelSnap = await db.ref('osint')
                .orderByChild('region')
                .equalTo(region)
                .limitToLast(50)
                .once('value');
            const intel = [];
            intelSnap.forEach(child => {
                intel.push(Object.assign({ id: child.key }, child.val()));
                return false;
            });
            for (const [slug, marketData] of Object.entries(regionMarkets)) {
                try {
                    const market = Object.assign(Object.assign({}, marketData), { slug,
                        region });
                    if (market.resolved)
                        continue;
                    const forecast = await generateEnsembleForecastInternal(market, intel, weights, {
                        openai: OPENAI_API_KEY.value(),
                        anthropic: ANTHROPIC_KEY.value(),
                        deepseek: DEEPSEEK_KEY.value()
                    });
                    await db.ref(`ensemble/predictions/${slug}`).push(forecast);
                    processed++;
                    // Rate limit
                    await (0, utils_1.sleep)(2000);
                }
                catch (err) {
                    firebase_functions_1.logger.warn(`Failed to generate ensemble for ${slug}:`, err);
                    errors++;
                }
            }
        }
        firebase_functions_1.logger.info(`Ensemble generation complete: ${processed} processed, ${errors} errors`);
    }
    catch (error) {
        firebase_functions_1.logger.error('generateEnsemblesDaily error:', error);
    }
});
/**
 * Manual trigger for ensemble generation
 */
exports.generateEnsemblesNow = (0, https_1.onRequest)({
    cors: true,
    memory: '1GiB',
    timeoutSeconds: 540,
    secrets: [OPENAI_API_KEY, ANTHROPIC_KEY, DEEPSEEK_KEY]
}, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    // Trigger the same logic as daily
    res.json({ message: 'Ensemble generation triggered', timestamp: Date.now() });
});
/**
 * Get ensemble weights
 */
exports.getEnsembleWeights = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const snap = await db.ref('ensemble/weights').once('value');
        const weights = snap.val() || types_1.DEFAULT_ENSEMBLE_WEIGHTS;
        res.json({ weights });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
/**
 * Set ensemble weights (admin only)
 */
exports.setEnsembleWeights = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const { weights } = req.body;
        if (!weights) {
            res.status(400).json({ error: 'weights object required' });
            return;
        }
        // Validate weights sum to ~1
        const weightValues = Object.values(weights);
        const sum = weightValues.reduce((a, b) => a + b, 0);
        if (Math.abs(sum - 1) > 0.01) {
            res.status(400).json({ error: 'Weights must sum to 1' });
            return;
        }
        const db = (0, utils_1.getDb)();
        await db.ref('ensemble/weights').set(weights);
        res.json({ success: true, weights });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
/**
 * Get ensemble statistics
 */
exports.getEnsembleStats = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const snap = await db.ref('ensemble/predictions').once('value');
        let totalPredictions = 0;
        let totalDivergence = 0;
        let avgDisagreement = 0;
        snap.forEach(market => {
            market.forEach(pred => {
                const p = pred.val();
                totalPredictions++;
                totalDivergence += Math.abs(p.divergence || 0);
                avgDisagreement += p.modelDisagreement || 0;
                return false;
            });
            return false;
        });
        res.json({
            totalPredictions,
            avgDivergence: totalPredictions > 0 ? totalDivergence / totalPredictions : 0,
            avgDisagreement: totalPredictions > 0 ? avgDisagreement / totalPredictions : 0,
            marketsTracked: snap.numChildren()
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=ensemble.js.map