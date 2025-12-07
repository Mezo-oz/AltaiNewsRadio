/**
 * ensemble.js - Ensemble Forecasting for AIE
 * 
 * Multi-model prediction layer:
 * - Combines multiple forecasting approaches
 * - Weighted ensemble based on historical performance
 * - Model disagreement detection
 * - Automatic weight adjustment
 */

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { logger } = require("firebase-functions");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");

if (!admin.apps.length) {
  admin.initializeApp();
}

// API Keys for all three LLMs
const ANTHROPIC_API_KEY = defineSecret("ANTHROPIC_KEY");
const OPENAI_API_KEY = defineSecret("OPENAI_API_KEY");
const DEEPSEEK_API_KEY = defineSecret("DEEPSEEK_KEY");

function getDb() {
  return admin.database();
}

function setCorsHeaders(req, res) {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

// ============================================================
// ENSEMBLE CONFIGURATION
// ============================================================

/**
 * Available forecasting models/methods
 */
const ENSEMBLE_MODELS = {
  // LLM 1: GPT-4o-mini (primary - cheap & good)
  llm_gpt4mini: {
    name: 'GPT-4o-mini',
    description: 'OpenAI GPT-4o-mini reasoning',
    defaultWeight: 0.20,
    type: 'llm'
  },
  
  // LLM 2: DeepSeek V3 (very cheap, good at reasoning)
  llm_deepseek: {
    name: 'DeepSeek V3',
    description: 'DeepSeek reasoning model',
    defaultWeight: 0.15,
    type: 'llm'
  },
  
  // LLM 3: Claude Haiku (cheap Anthropic)
  llm_haiku: {
    name: 'Claude Haiku',
    description: 'Anthropic Claude 3.5 Haiku',
    defaultWeight: 0.15,
    type: 'llm'
  },
  
  // Bayesian base rate
  bayesian_base: {
    name: 'Bayesian Base Rate',
    description: 'Historical base rates with Bayesian updates',
    defaultWeight: 0.15,
    type: 'statistical'
  },
  
  // Market momentum
  market_momentum: {
    name: 'Market Momentum',
    description: 'Polymarket price trend extrapolation',
    defaultWeight: 0.10,
    type: 'technical'
  },
  
  // OSINT signal aggregation
  osint_signals: {
    name: 'OSINT Signals',
    description: 'Weighted intel signal aggregation',
    defaultWeight: 0.15,
    type: 'signal'
  },
  
  // Crowd wisdom (Polymarket)
  crowd_wisdom: {
    name: 'Crowd Wisdom',
    description: 'Raw Polymarket probability',
    defaultWeight: 0.10,
    type: 'market'
  }
};

// ============================================================
// INDIVIDUAL MODEL FORECASTS
// ============================================================

/**
 * Standard prompt for all LLMs (consistency)
 */
function getLLMPrompt(market, intel) {
  return `You are a geopolitical forecaster. Analyze this prediction market and provide a probability estimate.

Market: ${market.question}
Current Polymarket Price: ${(market.probability * 100).toFixed(1)}%
Region: ${market.region}

Recent Intelligence:
${intel.slice(0, 5).map(i => `- ${i.title || i.summary}`).join('\n')}

Based on the evidence, what is your probability estimate (0-100%) that this market resolves YES?

Respond with ONLY a JSON object:
{"probability": <number 0-100>, "confidence": "<low|medium|high>", "reasoning": "<brief explanation>"}`;
}

/**
 * GPT-4o-mini forecast
 */
async function forecastGPT4Mini(market, intel, apiKey) {
  if (!apiKey) {
    return { probability: null, error: 'No OpenAI API key', skipped: true };
  }
  
  const prompt = getLLMPrompt(market, intel);
  
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 300,
        temperature: 0.3
      })
    });
    
    const data = await response.json();
    const text = data.choices?.[0]?.message?.content || '';
    
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        probability: parsed.probability / 100,
        confidence: parsed.confidence,
        reasoning: parsed.reasoning,
        model: 'gpt-4o-mini'
      };
    }
    
    return { probability: null, error: 'Could not parse response' };
  } catch (e) {
    return { probability: null, error: e.message };
  }
}

/**
 * DeepSeek V3 forecast
 */
async function forecastDeepSeek(market, intel, apiKey) {
  if (!apiKey) {
    return { probability: null, error: 'No DeepSeek API key', skipped: true };
  }
  
  const prompt = getLLMPrompt(market, intel);
  
  try {
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 300,
        temperature: 0.3
      })
    });
    
    const data = await response.json();
    const text = data.choices?.[0]?.message?.content || '';
    
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        probability: parsed.probability / 100,
        confidence: parsed.confidence,
        reasoning: parsed.reasoning,
        model: 'deepseek-v3'
      };
    }
    
    return { probability: null, error: 'Could not parse response' };
  } catch (e) {
    return { probability: null, error: e.message };
  }
}

/**
 * Claude Haiku forecast
 */
async function forecastClaudeHaiku(market, intel, apiKey) {
  if (!apiKey) {
    return { probability: null, error: 'No Anthropic API key', skipped: true };
  }
  
  const prompt = getLLMPrompt(market, intel);
  
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-3-5-haiku-20241022',
        max_tokens: 300,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    
    const data = await response.json();
    const text = data.content?.[0]?.text || '';
    
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        probability: parsed.probability / 100,
        confidence: parsed.confidence,
        reasoning: parsed.reasoning,
        model: 'claude-3.5-haiku'
      };
    }
    
    return { probability: null, error: 'Could not parse response' };
  } catch (e) {
    return { probability: null, error: e.message };
  }
}

/**
 * Bayesian Base Rate forecast
 */
async function forecastBayesianBase(market, historicalData) {
  // Get base rate for similar markets
  const region = market.region || 'global';
  
  // Default base rates by region/type
  const baseRates = {
    'ukraine': 0.45,    // Conflict outcomes uncertain
    'russia': 0.40,
    'china': 0.35,
    'taiwan': 0.25,     // Low base rate for invasion
    'iran': 0.35,
    'israel': 0.40,
    'middle-east': 0.40,
    'europe': 0.50,
    'us': 0.50,
    'global': 0.45
  };
  
  let baseRate = baseRates[region] || 0.45;
  
  // Adjust based on historical resolution data
  if (historicalData && historicalData.length > 0) {
    const resolvedYes = historicalData.filter(h => h.outcome === 'YES').length;
    const historicalRate = resolvedYes / historicalData.length;
    
    // Weighted average: 60% historical, 40% default
    baseRate = (historicalRate * 0.6) + (baseRate * 0.4);
  }
  
  // Apply Bayesian update based on current market price
  // Prior = base rate, Likelihood = market signal
  const marketPrice = market.probability || 0.5;
  const prior = baseRate;
  const likelihood = marketPrice;
  
  // Simple Bayesian combination
  const posterior = (prior * likelihood) / 
    ((prior * likelihood) + ((1 - prior) * (1 - likelihood)));
  
  return {
    probability: posterior,
    baseRate,
    marketInfluence: marketPrice,
    confidence: historicalData && historicalData.length > 10 ? 'medium' : 'low'
  };
}

/**
 * Market Momentum forecast
 */
function forecastMarketMomentum(market) {
  const priceHistory = market.priceHistory || [];
  
  if (priceHistory.length < 3) {
    return {
      probability: market.probability || 0.5,
      momentum: 0,
      confidence: 'low'
    };
  }
  
  // Calculate recent momentum
  const sorted = [...priceHistory].sort((a, b) => a.timestamp - b.timestamp);
  const recent = sorted.slice(-10);
  
  // Linear regression for trend
  const n = recent.length;
  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
  
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += recent[i].probability;
    sumXY += i * recent[i].probability;
    sumX2 += i * i;
  }
  
  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;
  
  // Project forward (next 5 periods)
  const projected = intercept + slope * (n + 5);
  
  // Clamp to valid range
  const probability = Math.max(0.01, Math.min(0.99, projected));
  
  // Confidence based on R-squared
  const yMean = sumY / n;
  let ssTot = 0, ssRes = 0;
  for (let i = 0; i < n; i++) {
    ssTot += Math.pow(recent[i].probability - yMean, 2);
    ssRes += Math.pow(recent[i].probability - (intercept + slope * i), 2);
  }
  const rSquared = 1 - (ssRes / ssTot);
  
  return {
    probability,
    momentum: slope * 100, // % change per period
    rSquared,
    confidence: rSquared > 0.5 ? 'medium' : 'low'
  };
}

/**
 * OSINT Signal Aggregation forecast
 */
async function forecastOSINTSignals(market, intel) {
  if (!intel || intel.length === 0) {
    return {
      probability: 0.5,
      signalCount: 0,
      confidence: 'low'
    };
  }
  
  // Aggregate signals
  let weightedSum = 0;
  let weightTotal = 0;
  
  for (const item of intel) {
    const signal = item.signal || {};
    const direction = signal.direction || 0; // -1 to 1
    const strength = signal.strength || 0.5;
    const reliability = item.sourceReliability || 0.5;
    
    // Weight by strength and reliability
    const weight = strength * reliability;
    
    // Convert direction to probability adjustment
    // direction: -1 (bearish) to +1 (bullish)
    const adjustment = direction * 0.5; // Max ±50% from baseline
    
    weightedSum += adjustment * weight;
    weightTotal += weight;
  }
  
  // Base probability adjusted by signals
  const baseProb = market.probability || 0.5;
  const signalAdjustment = weightTotal > 0 ? weightedSum / weightTotal : 0;
  
  const probability = Math.max(0.01, Math.min(0.99, baseProb + signalAdjustment));
  
  return {
    probability,
    signalCount: intel.length,
    netSignal: signalAdjustment,
    confidence: intel.length > 5 ? 'medium' : 'low'
  };
}

/**
 * Crowd Wisdom forecast (just Polymarket price)
 */
function forecastCrowdWisdom(market) {
  return {
    probability: market.probability || 0.5,
    volume: market.volume || 0,
    confidence: market.volume > 100000 ? 'high' : market.volume > 10000 ? 'medium' : 'low'
  };
}

// ============================================================
// ENSEMBLE COMBINATION
// ============================================================

/**
 * Get model weights (from stored performance or defaults)
 */
async function getModelWeights(region) {
  const db = getDb();
  
  const snap = await db.ref(`ensemble/weights/${region || 'global'}`).once('value');
  const stored = snap.val();
  
  const weights = {};
  for (const [modelId, config] of Object.entries(ENSEMBLE_MODELS)) {
    weights[modelId] = stored?.[modelId] || config.defaultWeight;
  }
  
  // Normalize to sum to 1
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  for (const modelId of Object.keys(weights)) {
    weights[modelId] /= total;
  }
  
  return weights;
}

/**
 * Generate ensemble forecast for a market
 */
async function generateEnsembleForecast(marketId, options = {}) {
  const { includeDetails = true } = options;
  const db = getDb();
  
  // Get market - check multiple locations
  let market = null;
  let marketPath = null;
  
  // Try direct markets path
  let marketSnap = await db.ref(`markets/${marketId}`).once('value');
  market = marketSnap.val();
  if (market) marketPath = `markets/${marketId}`;
  
  // If not found, check polymarketMarkets (nested by region)
  if (!market) {
    const regions = ['ukraine', 'israel', 'iran', 'gaza', 'china', 'syria', 'yemen', 'korea', 'venezuela', 'global'];
    for (const region of regions) {
      marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
      market = marketSnap.val();
      if (market) {
        market.region = region;
        marketPath = `polymarketMarkets/${region}/${marketId}`;
        break;
      }
    }
  }
  
  if (!market) {
    return { error: 'Market not found' };
  }
  
  // Normalize market data
  market.probability = market.probability || market.outcomePrices?.[0] || 0.5;
  if (market.probability > 1) market.probability = market.probability / 100;
  market.question = market.question || market.title;
  
  // Get recent intel
  const intelSnap = await db.ref(`regions/${market.region}/intel`)
    .orderByChild('timestamp')
    .limitToLast(20)
    .once('value');
  
  const intel = [];
  intelSnap.forEach(child => intel.push(child.val()));
  intel.reverse();
  
  // Get historical data for similar markets
  const historySnap = await db.ref('system/reliability/history')
    .orderByChild('region')
    .equalTo(market.region)
    .limitToLast(50)
    .once('value');
  
  const historicalData = [];
  historySnap.forEach(child => historicalData.push(child.val()));
  
  // Get weights
  const weights = await getModelWeights(market.region);
  
  // Generate individual forecasts
  const forecasts = {};
  
  // Bayesian Base Rate
  forecasts.bayesian_base = await forecastBayesianBase(market, historicalData);
  
  // Market Momentum
  forecasts.market_momentum = forecastMarketMomentum(market);
  
  // OSINT Signals
  forecasts.osint_signals = await forecastOSINTSignals(market, intel);
  
  // Crowd Wisdom
  forecasts.crowd_wisdom = forecastCrowdWisdom(market);
  
  // LLM 1: GPT-4o-mini
  if (options.openaiKey) {
    forecasts.llm_gpt4mini = await forecastGPT4Mini(market, intel, options.openaiKey);
  } else {
    forecasts.llm_gpt4mini = { probability: null, skipped: true };
  }
  
  // LLM 2: DeepSeek
  if (options.deepseekKey) {
    forecasts.llm_deepseek = await forecastDeepSeek(market, intel, options.deepseekKey);
  } else {
    forecasts.llm_deepseek = { probability: null, skipped: true };
  }
  
  // LLM 3: Claude Haiku
  if (options.anthropicKey) {
    forecasts.llm_haiku = await forecastClaudeHaiku(market, intel, options.anthropicKey);
  } else {
    forecasts.llm_haiku = { probability: null, skipped: true };
  }
  
  // Combine forecasts
  let weightedSum = 0;
  let weightTotal = 0;
  const contributions = {};
  
  for (const [modelId, forecast] of Object.entries(forecasts)) {
    if (forecast.probability !== null && !isNaN(forecast.probability)) {
      const weight = weights[modelId] || 0;
      weightedSum += forecast.probability * weight;
      weightTotal += weight;
      contributions[modelId] = {
        probability: forecast.probability,
        weight,
        contribution: forecast.probability * weight
      };
    }
  }
  
  // Final ensemble probability
  const ensembleProbability = weightTotal > 0 ? weightedSum / weightTotal : 0.5;
  
  // Calculate model disagreement
  const probs = Object.values(forecasts)
    .map(f => f.probability)
    .filter(p => p !== null && !isNaN(p));
  
  const disagreement = probs.length > 1 
    ? Math.sqrt(probs.reduce((sum, p) => sum + Math.pow(p - ensembleProbability, 2), 0) / probs.length)
    : 0;
  
  const result = {
    marketId,
    question: market.question,
    ensembleProbability,
    currentPolymarket: market.probability,
    divergence: ensembleProbability - market.probability,
    modelDisagreement: disagreement,
    confidence: disagreement < 0.1 ? 'high' : disagreement < 0.2 ? 'medium' : 'low',
    timestamp: Date.now()
  };
  
  if (includeDetails) {
    result.models = forecasts;
    result.weights = weights;
    result.contributions = contributions;
  }
  
  return result;
}

/**
 * Update model weights based on performance
 */
async function updateModelWeights(region, modelPerformance) {
  const db = getDb();
  
  // modelPerformance: { modelId: brierScore, ... }
  // Lower Brier = better, so invert for weights
  
  const scores = {};
  let totalInverse = 0;
  
  for (const [modelId, brier] of Object.entries(modelPerformance)) {
    // Inverse Brier (add small constant to avoid division by zero)
    const inverse = 1 / (brier + 0.01);
    scores[modelId] = inverse;
    totalInverse += inverse;
  }
  
  // Normalize to weights
  const newWeights = {};
  for (const [modelId, inverse] of Object.entries(scores)) {
    newWeights[modelId] = inverse / totalInverse;
  }
  
  // Store
  await db.ref(`ensemble/weights/${region || 'global'}`).update(newWeights);
  
  // Log update
  await db.ref('ensemble/weight_updates').push({
    timestamp: Date.now(),
    region: region || 'global',
    weights: newWeights,
    basedOn: modelPerformance
  });
  
  return newWeights;
}

/**
 * Record ensemble prediction for later scoring
 */
async function recordEnsemblePrediction(marketId, ensemble) {
  const db = getDb();
  
  const record = {
    marketId,
    timestamp: Date.now(),
    ensembleProbability: ensemble.ensembleProbability,
    polymarketProbability: ensemble.currentPolymarket,
    models: {}
  };
  
  // Store individual model predictions
  for (const [modelId, forecast] of Object.entries(ensemble.models || {})) {
    if (forecast.probability !== null) {
      record.models[modelId] = forecast.probability;
    }
  }
  
  await db.ref(`ensemble/predictions/${marketId}`).push(record);
  
  return record;
}

/**
 * Score ensemble after market resolution
 */
async function scoreEnsemble(marketId, outcome) {
  const db = getDb();
  
  const wasYes = outcome === 'YES' || outcome === true || outcome === 1;
  const actualValue = wasYes ? 1 : 0;
  
  // Get predictions
  const predSnap = await db.ref(`ensemble/predictions/${marketId}`)
    .orderByChild('timestamp')
    .once('value');
  
  const predictions = [];
  predSnap.forEach(child => predictions.push(child.val()));
  
  if (predictions.length === 0) {
    return { error: 'No ensemble predictions found' };
  }
  
  // Use most recent prediction
  const latest = predictions[predictions.length - 1];
  
  // Score ensemble
  const ensembleBrier = Math.pow(latest.ensembleProbability - actualValue, 2);
  const polymarketBrier = Math.pow(latest.polymarketProbability - actualValue, 2);
  
  // Score individual models
  const modelScores = {};
  for (const [modelId, prob] of Object.entries(latest.models || {})) {
    modelScores[modelId] = Math.pow(prob - actualValue, 2);
  }
  
  const result = {
    marketId,
    outcome: wasYes ? 'YES' : 'NO',
    ensembleBrier,
    polymarketBrier,
    ensembleWon: ensembleBrier < polymarketBrier,
    modelScores,
    timestamp: Date.now()
  };
  
  // Store result
  await db.ref(`ensemble/scores/${marketId}`).set(result);
  
  // Update running stats
  await db.ref('ensemble/stats').transaction(stats => {
    stats = stats || {
      totalScored: 0,
      ensembleWins: 0,
      sumEnsembleBrier: 0,
      sumPolymarketBrier: 0,
      modelBriers: {}
    };
    
    stats.totalScored++;
    if (ensembleBrier < polymarketBrier) stats.ensembleWins++;
    stats.sumEnsembleBrier += ensembleBrier;
    stats.sumPolymarketBrier += polymarketBrier;
    
    for (const [modelId, brier] of Object.entries(modelScores)) {
      stats.modelBriers[modelId] = stats.modelBriers[modelId] || { sum: 0, count: 0 };
      stats.modelBriers[modelId].sum += brier;
      stats.modelBriers[modelId].count++;
    }
    
    return stats;
  });
  
  return result;
}

// ============================================================
// SCHEDULED JOBS
// ============================================================

/**
 * Daily ensemble generation for all active markets
 */
exports.generateEnsemblesDaily = onSchedule({
  schedule: "0 4 * * *", // 4 AM UTC daily
  timeZone: "UTC",
  memory: "1GiB",
  timeoutSeconds: 540,
  secrets: [ANTHROPIC_API_KEY, OPENAI_API_KEY, DEEPSEEK_API_KEY]
}, async (event) => {
  logger.info("Running daily ensemble generation with 3 LLMs");
  
  try {
    const db = getDb();
    
    // Get all API keys
    const anthropicKey = ANTHROPIC_API_KEY.value();
    const openaiKey = OPENAI_API_KEY.value();
    const deepseekKey = DEEPSEEK_API_KEY.value();
    
    const regions = ['ukraine', 'israel', 'iran', 'gaza', 'china', 'syria', 'yemen', 'korea', 'venezuela', 'global'];
    
    let generated = 0;
    let errors = 0;
    
    for (const region of regions) {
      const marketsSnap = await db.ref(`polymarketMarkets/${region}`)
        .orderByChild('active')
        .equalTo(true)
        .once('value');
      
      for (const [marketId, market] of Object.entries(marketsSnap.val() || {})) {
        try {
          const ensemble = await generateEnsembleForecast(marketId, {
            anthropicKey,
            openaiKey,
            deepseekKey,
            includeDetails: true
          });
          
          if (!ensemble.error) {
            await recordEnsemblePrediction(marketId, ensemble);
            
            // Update market with ensemble probability
            await db.ref(`polymarketMarkets/${region}/${marketId}`).update({
              ensembleProbability: ensemble.ensembleProbability,
              ensembleDisagreement: ensemble.modelDisagreement,
              lastEnsembleUpdate: Date.now()
            });
            
            generated++;
          } else {
            errors++;
          }
          
          // Rate limit (3 LLM calls per market = need more time)
          await new Promise(r => setTimeout(r, 2000));
        
        } catch (e) {
          logger.warn(`Ensemble failed for ${marketId}:`, e.message);
          errors++;
        }
      }
    }
    
    logger.info(`Ensemble generation complete: ${generated} generated, ${errors} errors`);
    
  } catch (error) {
    logger.error("Ensemble generation failed:", error);
  }
});

/**
 * Weekly weight adjustment based on performance
 */
exports.adjustEnsembleWeightsWeekly = onSchedule({
  schedule: "0 5 * * 0", // 5 AM UTC Sunday
  timeZone: "UTC",
  memory: "512MiB",
  timeoutSeconds: 120
}, async (event) => {
  logger.info("Running weekly ensemble weight adjustment");
  
  try {
    const db = getDb();
    
    const statsSnap = await db.ref('ensemble/stats').once('value');
    const stats = statsSnap.val();
    
    if (!stats || !stats.modelBriers) {
      logger.info("No ensemble stats available for weight adjustment");
      return;
    }
    
    // Calculate average Brier per model
    const modelPerformance = {};
    for (const [modelId, data] of Object.entries(stats.modelBriers)) {
      if (data.count > 0) {
        modelPerformance[modelId] = data.sum / data.count;
      }
    }
    
    if (Object.keys(modelPerformance).length < 2) {
      logger.info("Not enough model data for weight adjustment");
      return;
    }
    
    // Update weights
    const newWeights = await updateModelWeights('global', modelPerformance);
    
    logger.info("Ensemble weights adjusted:", newWeights);
    
  } catch (error) {
    logger.error("Weight adjustment failed:", error);
  }
});

// ============================================================
// HTTP ENDPOINTS
// ============================================================

/**
 * Get ensemble forecast for a market
 */
exports.getEnsembleForecast = onRequest({
  timeoutSeconds: 120,
  memory: "512MiB",
  secrets: [ANTHROPIC_API_KEY, OPENAI_API_KEY, DEEPSEEK_API_KEY]
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId, includeLLM = 'true' } = req.query;
    
    if (!marketId) {
      return res.status(400).json({ error: "marketId required" });
    }
    
    const options = {
      includeDetails: true
    };
    
    // Include all LLMs by default (set includeLLM=false to skip)
    if (includeLLM !== 'false') {
      options.anthropicKey = ANTHROPIC_API_KEY.value();
      options.openaiKey = OPENAI_API_KEY.value();
      options.deepseekKey = DEEPSEEK_API_KEY.value();
    }
    
    const ensemble = await generateEnsembleForecast(marketId, options);
    
    return res.json({ ok: true, ...ensemble });
    
  } catch (error) {
    logger.error("getEnsembleForecast error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get ensemble stats
 */
exports.getEnsembleStats = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const db = getDb();
    
    const statsSnap = await db.ref('ensemble/stats').once('value');
    const stats = statsSnap.val() || {};
    
    // Calculate derived metrics
    const avgEnsembleBrier = stats.totalScored > 0 
      ? stats.sumEnsembleBrier / stats.totalScored 
      : null;
    const avgPolymarketBrier = stats.totalScored > 0 
      ? stats.sumPolymarketBrier / stats.totalScored 
      : null;
    const winRate = stats.totalScored > 0 
      ? stats.ensembleWins / stats.totalScored 
      : null;
    
    // Model performance
    const modelPerformance = {};
    for (const [modelId, data] of Object.entries(stats.modelBriers || {})) {
      modelPerformance[modelId] = {
        avgBrier: data.count > 0 ? (data.sum / data.count).toFixed(4) : null,
        predictions: data.count
      };
    }
    
    // Get current weights
    const weightsSnap = await db.ref('ensemble/weights/global').once('value');
    
    return res.json({
      ok: true,
      stats: {
        totalScored: stats.totalScored || 0,
        ensembleWins: stats.ensembleWins || 0,
        winRate: winRate ? (winRate * 100).toFixed(1) + '%' : null,
        avgEnsembleBrier: avgEnsembleBrier?.toFixed(4),
        avgPolymarketBrier: avgPolymarketBrier?.toFixed(4),
        advantage: avgEnsembleBrier && avgPolymarketBrier 
          ? ((avgPolymarketBrier - avgEnsembleBrier) * 100).toFixed(2) + '% better'
          : null
      },
      modelPerformance,
      currentWeights: weightsSnap.val()
    });
    
  } catch (error) {
    logger.error("getEnsembleStats error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get model weights
 */
exports.getEnsembleWeights = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { region = 'global' } = req.query;
    
    const weights = await getModelWeights(region);
    
    return res.json({
      ok: true,
      region,
      weights,
      models: ENSEMBLE_MODELS
    });
    
  } catch (error) {
    logger.error("getEnsembleWeights error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Manually set model weights
 */
exports.setEnsembleWeights = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { region = 'global', weights } = req.body;
    
    if (!weights || typeof weights !== 'object') {
      return res.status(400).json({ error: "weights object required" });
    }
    
    const db = getDb();
    
    // Normalize weights
    const total = Object.values(weights).reduce((a, b) => a + b, 0);
    const normalized = {};
    for (const [modelId, weight] of Object.entries(weights)) {
      normalized[modelId] = weight / total;
    }
    
    await db.ref(`ensemble/weights/${region}`).set(normalized);
    
    return res.json({
      ok: true,
      region,
      weights: normalized
    });
    
  } catch (error) {
    logger.error("setEnsembleWeights error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Score ensemble after resolution
 */
exports.scoreEnsembleResolution = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId, outcome } = req.body;
    
    if (!marketId || outcome === undefined) {
      return res.status(400).json({ error: "marketId and outcome required" });
    }
    
    const result = await scoreEnsemble(marketId, outcome);
    
    return res.json({ ok: true, ...result });
    
  } catch (error) {
    logger.error("scoreEnsembleResolution error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Generate ensemble for all markets now
 */
exports.generateEnsemblesNow = onRequest({
  timeoutSeconds: 540,
  memory: "1GiB",
  secrets: [ANTHROPIC_API_KEY, OPENAI_API_KEY, DEEPSEEK_API_KEY]
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { region, limit = 20, includeLLM = true } = req.body;
    const db = getDb();
    
    // Get markets from polymarketMarkets (nested by region)
    const regions = region ? [region] : ['ukraine', 'israel', 'iran', 'gaza', 'china', 'syria', 'yemen', 'korea', 'venezuela', 'global'];
    
    let markets = [];
    for (const r of regions) {
      const marketsSnap = await db.ref(`polymarketMarkets/${r}`)
        .orderByChild('active')
        .equalTo(true)
        .once('value');
      
      marketsSnap.forEach(child => {
        markets.push({ id: child.key, region: r, ...child.val() });
      });
    }
    
    markets = markets.slice(0, parseInt(limit));
    
    const results = [];
    
    // Build options with all 3 API keys if includeLLM is true
    const options = { includeDetails: false };
    if (includeLLM) {
      options.anthropicKey = ANTHROPIC_API_KEY.value();
      options.openaiKey = OPENAI_API_KEY.value();
      options.deepseekKey = DEEPSEEK_API_KEY.value();
    }
    
    for (const market of markets) {
      try {
        const ensemble = await generateEnsembleForecast(market.id, options);
        
        if (!ensemble.error) {
          await recordEnsemblePrediction(market.id, ensemble);
          results.push({
            marketId: market.id,
            question: market.question,
            ensemble: ensemble.ensembleProbability,
            polymarket: ensemble.currentPolymarket,
            divergence: ensemble.divergence,
            llmCount: Object.keys(ensemble.models || {}).filter(k => k.startsWith('llm_') && ensemble.models[k]?.probability !== null).length
          });
        }
        
        // Rate limit for 3 LLM calls
        if (includeLLM) {
          await new Promise(r => setTimeout(r, 1500));
        }
        
      } catch (e) {
        logger.warn(`Ensemble failed for ${market.id}:`, e.message);
      }
    }
    
    return res.json({
      ok: true,
      generated: results.length,
      results
    });
    
  } catch (error) {
    logger.error("generateEnsemblesNow error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// MODULE EXPORTS
// ============================================================

module.exports = {
  // Scheduled
  generateEnsemblesDaily: exports.generateEnsemblesDaily,
  adjustEnsembleWeightsWeekly: exports.adjustEnsembleWeightsWeekly,
  
  // HTTP endpoints
  getEnsembleForecast: exports.getEnsembleForecast,
  getEnsembleStats: exports.getEnsembleStats,
  getEnsembleWeights: exports.getEnsembleWeights,
  setEnsembleWeights: exports.setEnsembleWeights,
  scoreEnsembleResolution: exports.scoreEnsembleResolution,
  generateEnsemblesNow: exports.generateEnsemblesNow,
  
  // Functions for other modules
  generateEnsembleForecast,
  recordEnsemblePrediction,
  scoreEnsemble,
  ENSEMBLE_MODELS
};