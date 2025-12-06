// functions/reliability.js - Reliability Learning Subsystem
// Tracks source and indicator performance, updates weights based on outcomes

const { onRequest } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions");
const { getDb, setCorsHeaders, requireAdminUser } = require('./utils');

// ============================================================
// CONFIGURATION
// ============================================================

const CONFIG = {
  // Learning rate for Bayesian updates (0.1 = 10% weight on new data)
  LEARNING_RATE: 0.1,
  
  // Decay half-life in days (older outcomes matter less)
  DECAY_HALF_LIFE_DAYS: 30,
  
  // Minimum observations before we trust learned values
  MIN_OBSERVATIONS: 5,
  
  // Keep last N outcomes in history
  MAX_HISTORY_SIZE: 100,
  
  // Bounds for reliability (never go below/above)
  MIN_RELIABILITY: 0.1,
  MAX_RELIABILITY: 0.95,
  
  // Bounds for indicator weights
  MIN_INDICATOR_WEIGHT: 0.02,
  MAX_INDICATOR_WEIGHT: 0.30
};

// Static fallback matrix (same as diagnostics.js)
const STATIC_SOURCE_MATRIX = {
  'ISW': 0.85,
  'Rybar': 0.70,
  'DeepState': 0.75,
  'Reuters': 0.90,
  'BBC': 0.85,
  'Al Jazeera': 0.80,
  'TASS': 0.50,
  'Xinhua': 0.50,
  'AP': 0.90,
  'AFP': 0.88,
  'UK_MOD': 0.85,
  'Telegram': 0.60,
  'Twitter': 0.50,
  'Altai Map Marker': 0.70
};

// Default sources by region (for bootstrapping learning)
function getDefaultSourcesForRegion(region) {
  const sourceMap = {
    'ukraine': ['ISW', 'UK_MOD', 'Reuters', 'DeepState'],
    'gaza': ['Reuters', 'Al Jazeera', 'AP', 'BBC'],
    'israel': ['Reuters', 'AP', 'BBC'],
    'iran': ['Reuters', 'AP', 'BBC', 'Al Jazeera'],
    'china': ['Reuters', 'AP', 'BBC', 'Xinhua'],
    'yemen': ['Reuters', 'Al Jazeera', 'AP'],
    'syria': ['Reuters', 'AP', 'ISW'],
    'south_korea': ['Reuters', 'AP', 'BBC'],
    'india_pakistan': ['Reuters', 'AP', 'BBC'],
    'venezuela': ['Reuters', 'AP']
  };
  return sourceMap[region] || ['Reuters', 'AP', 'BBC'];
}

// ============================================================
// CORE LEARNING FUNCTIONS
// ============================================================

/**
 * Track which sources and indicators contributed to a prediction
 * Called when an assessment is generated
 */
async function trackPredictionContributions(marketId, region, prediction, contributions) {
  const db = getDb();
  const { sources = [], indicators = [], osintPacketIds = [] } = contributions;
  
  const record = {
    marketId,
    region,
    prediction,  // The probability we predicted (0-1)
    sources: sources.map(s => typeof s === 'string' ? s : s.sourceName),
    indicators: indicators.map(i => typeof i === 'string' ? i : i.type),
    osintPacketIds,
    createdAt: Date.now(),
    outcome: null,  // Will be filled when market resolves
    resolvedAt: null
  };
  
  await db.ref(`system/reliability/predictions/${marketId}`).set(record);
  
  logger.info(`Tracked contributions for ${marketId}:`, {
    sources: record.sources.length,
    indicators: record.indicators.length
  });
  
  return record;
}

/**
 * Learn from a resolved market
 * Called by checkMarketResolutions when a market resolves
 */
async function learnFromResolution(marketId, outcome, actualProbability = null) {
  const db = getDb();
  
  // 1. Get the prediction record
  const predSnap = await db.ref(`system/reliability/predictions/${marketId}`).once('value');
  const prediction = predSnap.val();
  
  if (!prediction) {
    logger.warn(`No prediction record found for ${marketId}, cannot learn`);
    return { learned: false, reason: 'no_prediction_record' };
  }
  
  if (prediction.outcome != null) {
    logger.info(`Market ${marketId} already processed for learning`);
    return { learned: false, reason: 'already_processed' };
  }
  
  // 2. Determine if prediction was correct
  const predictedYes = prediction.prediction > 0.5;
  const actualYes = outcome === 'YES' || outcome === true || outcome === 1;
  const wasCorrect = predictedYes === actualYes;
  
  // Calculate Brier-style error (lower is better)
  const actualProb = actualYes ? 1 : 0;
  const brierError = Math.pow(prediction.prediction - actualProb, 2);
  
  // Calculate confidence-weighted correctness (for more granular learning)
  const confidence = Math.abs(prediction.prediction - 0.5) * 2; // 0-1 scale
  const confidenceWeightedScore = wasCorrect ? confidence : -confidence;
  
  logger.info(`Learning from ${marketId}:`, {
    predicted: prediction.prediction,
    outcome,
    wasCorrect,
    brierError,
    confidence
  });
  
  // 3. Update source reliabilities
  const sourceUpdates = [];
  for (const sourceName of (prediction.sources || [])) {
    const update = await updateSourceReliability(sourceName, wasCorrect, marketId, confidence);
    sourceUpdates.push({ source: sourceName, ...update });
  }
  
  // 4. Update indicator weights
  const indicatorUpdates = [];
  for (const indicatorType of (prediction.indicators || [])) {
    const update = await updateIndicatorWeight(indicatorType, wasCorrect, marketId, confidence);
    indicatorUpdates.push({ indicator: indicatorType, ...update });
  }
  
  // 5. Update individual packet sources and Telegram channels
  const packetUpdates = [];
  if (prediction.osintPacketIds && prediction.osintPacketIds.length > 0) {
    for (const packetId of prediction.osintPacketIds) {
      try {
        // Find the packet and update its source
        const packetSnap = await db.ref(`intel/raw/${prediction.region}/${packetId}`).once('value');
        const packet = packetSnap.val();
        
        if (packet) {
          // Update packet with outcome info
          await db.ref(`intel/raw/${prediction.region}/${packetId}`).update({
            contributedToMarkets: [...(packet.contributedToMarkets || []), marketId],
            lastOutcome: wasCorrect ? 'correct' : 'incorrect'
          });
          
          // If it's a Telegram channel, update channel reliability
          if (packet.channel) {
            await updateTelegramChannelReliability(packet.channel, wasCorrect, confidence);
            packetUpdates.push({ packetId, channel: packet.channel, wasCorrect });
          }
        }
      } catch (e) {
        logger.warn(`Failed to update packet ${packetId}:`, e.message);
      }
    }
  }
  
  // 6. Mark prediction as processed
  await db.ref(`system/reliability/predictions/${marketId}`).update({
    outcome: actualYes ? 'YES' : 'NO',
    resolvedAt: Date.now(),
    wasCorrect,
    brierError,
    confidence,
    learned: true
  });
  
  // 7. Log to learning history
  await db.ref(`system/reliability/history`).push({
    marketId,
    timestamp: Date.now(),
    outcome: actualYes ? 'YES' : 'NO',
    prediction: prediction.prediction,
    wasCorrect,
    brierError,
    confidence,
    sourcesUpdated: sourceUpdates.length,
    indicatorsUpdated: indicatorUpdates.length,
    packetsUpdated: packetUpdates.length
  });
  
  return {
    learned: true,
    marketId,
    wasCorrect,
    brierError,
    confidence,
    sourceUpdates,
    indicatorUpdates,
    packetUpdates
  };
}

/**
 * Update Telegram channel reliability based on prediction outcome
 */
async function updateTelegramChannelReliability(channelId, wasCorrect, confidence = 0.5) {
  const db = getDb();
  
  const snap = await db.ref(`telegram_channels/${channelId}`).once('value');
  const channel = snap.val();
  
  if (!channel) {
    return { updated: false, reason: 'channel_not_found' };
  }
  
  const stats = channel.stats || { messagesIngested: 0, correctPredictions: 0, totalPredictions: 0 };
  
  // Update stats
  stats.totalPredictions++;
  if (wasCorrect) stats.correctPredictions++;
  
  // Bayesian update of reliability
  const prior = channel.learnedReliability || channel.baseReliability || 0.5;
  const evidence = wasCorrect ? (0.5 + confidence * 0.5) : (0.5 - confidence * 0.5);
  const sampleWeight = Math.min(stats.totalPredictions / 20, 1);
  
  const newReliability = prior * (1 - sampleWeight * 0.1) + evidence * sampleWeight * 0.1;
  const clampedReliability = Math.max(0.1, Math.min(0.95, newReliability));
  
  await db.ref(`telegram_channels/${channelId}`).update({
    learnedReliability: clampedReliability,
    stats,
    lastReliabilityUpdate: Date.now()
  });
  
  logger.info(`Channel ${channelId} reliability: ${prior.toFixed(3)} -> ${clampedReliability.toFixed(3)}`);
  
  return {
    updated: true,
    channelId,
    previousReliability: prior,
    newReliability: clampedReliability
  };
}

/**
 * Bayesian update of source reliability
 */
async function updateSourceReliability(sourceName, wasCorrect, marketId, confidence = 0.5) {
  const db = getDb();
  const path = `system/reliability/sources/${encodeSourceName(sourceName)}`;
  
  // Get current state
  const snap = await db.ref(path).once('value');
  let state = snap.val() || {
    sourceName,
    baseReliability: STATIC_SOURCE_MATRIX[sourceName] || 0.5,
    learnedReliability: null,
    correctPredictions: 0,
    totalPredictions: 0,
    history: []
  };
  
  // Add to history
  const historyEntry = {
    timestamp: Date.now(),
    marketId,
    wasCorrect,
    confidence
  };
  
  state.history = state.history || [];
  state.history.push(historyEntry);
  
  // Trim history if too long
  if (state.history.length > CONFIG.MAX_HISTORY_SIZE) {
    state.history = state.history.slice(-CONFIG.MAX_HISTORY_SIZE);
  }
  
  // Update counts
  state.totalPredictions += 1;
  if (wasCorrect) {
    state.correctPredictions += 1;
  }
  
  // Calculate new reliability using time-weighted average
  const newReliability = calculateTimeWeightedReliability(state.history, state.baseReliability);
  
  state.learnedReliability = Math.max(
    CONFIG.MIN_RELIABILITY,
    Math.min(CONFIG.MAX_RELIABILITY, newReliability)
  );
  state.lastUpdated = Date.now();
  
  await db.ref(path).set(state);
  
  return {
    previousReliability: snap.val()?.learnedReliability || state.baseReliability,
    newReliability: state.learnedReliability,
    totalPredictions: state.totalPredictions,
    accuracy: state.correctPredictions / state.totalPredictions
  };
}

/**
 * Bayesian update of indicator weight
 */
async function updateIndicatorWeight(indicatorType, wasCorrect, marketId, confidence = 0.5) {
  const db = getDb();
  const path = `system/reliability/indicators/${indicatorType}`;
  
  // Get current state
  const snap = await db.ref(path).once('value');
  let state = snap.val() || {
    indicatorType,
    baseWeight: 0.10,  // Default base weight
    learnedWeight: null,
    correctActivations: 0,
    totalActivations: 0,
    history: []
  };
  
  // Add to history
  state.history = state.history || [];
  state.history.push({
    timestamp: Date.now(),
    marketId,
    wasCorrect,
    confidence
  });
  
  // Trim history
  if (state.history.length > CONFIG.MAX_HISTORY_SIZE) {
    state.history = state.history.slice(-CONFIG.MAX_HISTORY_SIZE);
  }
  
  // Update counts
  state.totalActivations += 1;
  if (wasCorrect) {
    state.correctActivations += 1;
  }
  
  // Calculate new weight
  // Indicators that are frequently correct get higher weights
  const accuracy = calculateTimeWeightedAccuracy(state.history);
  
  // Scale weight based on accuracy (0.5 accuracy = base weight, higher = higher weight)
  const accuracyMultiplier = accuracy / 0.5;  // 1.0 at 50% accuracy, 2.0 at 100%
  const newWeight = state.baseWeight * Math.pow(accuracyMultiplier, 0.5);  // Damped adjustment
  
  state.learnedWeight = Math.max(
    CONFIG.MIN_INDICATOR_WEIGHT,
    Math.min(CONFIG.MAX_INDICATOR_WEIGHT, newWeight)
  );
  state.lastUpdated = Date.now();
  
  await db.ref(path).set(state);
  
  return {
    previousWeight: snap.val()?.learnedWeight || state.baseWeight,
    newWeight: state.learnedWeight,
    totalActivations: state.totalActivations,
    accuracy: state.correctActivations / state.totalActivations
  };
}

/**
 * Calculate time-weighted reliability from history
 * Recent outcomes matter more than old ones
 */
function calculateTimeWeightedReliability(history, baseReliability) {
  if (!history || history.length === 0) {
    return baseReliability;
  }
  
  const now = Date.now();
  const halfLifeMs = CONFIG.DECAY_HALF_LIFE_DAYS * 24 * 60 * 60 * 1000;
  
  let weightedSum = 0;
  let totalWeight = 0;
  
  for (const entry of history) {
    const age = now - entry.timestamp;
    const decayWeight = Math.exp(-0.693 * age / halfLifeMs);  // 0.693 = ln(2)
    
    weightedSum += (entry.wasCorrect ? 1 : 0) * decayWeight;
    totalWeight += decayWeight;
  }
  
  if (totalWeight < CONFIG.MIN_OBSERVATIONS) {
    // Not enough data, blend with base reliability
    const dataWeight = totalWeight / CONFIG.MIN_OBSERVATIONS;
    const empiricalReliability = weightedSum / Math.max(totalWeight, 0.001);
    return (1 - dataWeight) * baseReliability + dataWeight * empiricalReliability;
  }
  
  return weightedSum / totalWeight;
}

/**
 * Calculate time-weighted accuracy from history
 */
function calculateTimeWeightedAccuracy(history) {
  if (!history || history.length === 0) {
    return 0.5;  // Neutral baseline
  }
  
  const now = Date.now();
  const halfLifeMs = CONFIG.DECAY_HALF_LIFE_DAYS * 24 * 60 * 60 * 1000;
  
  let weightedSum = 0;
  let totalWeight = 0;
  
  for (const entry of history) {
    const age = now - entry.timestamp;
    const decayWeight = Math.exp(-0.693 * age / halfLifeMs);
    
    weightedSum += (entry.wasCorrect ? 1 : 0) * decayWeight;
    totalWeight += decayWeight;
  }
  
  return totalWeight > 0 ? weightedSum / totalWeight : 0.5;
}

// ============================================================
// RETRIEVAL FUNCTIONS (Use learned values in assessments)
// ============================================================

/**
 * Get the effective reliability for a source
 * Returns learned value if sufficient data, otherwise static
 */
async function getSourceReliability(sourceName) {
  const db = getDb();
  const path = `system/reliability/sources/${encodeSourceName(sourceName)}`;
  
  const snap = await db.ref(path).once('value');
  const state = snap.val();
  
  if (!state || state.totalPredictions < CONFIG.MIN_OBSERVATIONS) {
    // Not enough data, use static
    return {
      reliability: STATIC_SOURCE_MATRIX[sourceName] || 0.5,
      source: 'static',
      observations: state?.totalPredictions || 0
    };
  }
  
  return {
    reliability: state.learnedReliability,
    source: 'learned',
    observations: state.totalPredictions,
    accuracy: state.correctPredictions / state.totalPredictions
  };
}

/**
 * Get all source reliabilities (for use in assessments)
 */
async function getAllSourceReliabilities() {
  const db = getDb();
  
  const snap = await db.ref('system/reliability/sources').once('value');
  const learned = snap.val() || {};
  
  const result = {};
  
  // Start with static matrix
  for (const [source, reliability] of Object.entries(STATIC_SOURCE_MATRIX)) {
    result[source] = {
      reliability,
      source: 'static',
      observations: 0
    };
  }
  
  // Override with learned values where available
  for (const [encodedSource, state] of Object.entries(learned)) {
    const sourceName = state.sourceName || decodeSourceName(encodedSource);
    
    if (state.totalPredictions >= CONFIG.MIN_OBSERVATIONS) {
      result[sourceName] = {
        reliability: state.learnedReliability,
        source: 'learned',
        observations: state.totalPredictions,
        accuracy: state.correctPredictions / state.totalPredictions,
        baseReliability: state.baseReliability
      };
    }
  }
  
  return result;
}

/**
 * Get the effective weight for an indicator
 */
async function getIndicatorWeight(indicatorType) {
  const db = getDb();
  const path = `system/reliability/indicators/${indicatorType}`;
  
  const snap = await db.ref(path).once('value');
  const state = snap.val();
  
  if (!state || state.totalActivations < CONFIG.MIN_OBSERVATIONS) {
    return {
      weight: state?.baseWeight || 0.10,
      source: 'static',
      observations: state?.totalActivations || 0
    };
  }
  
  return {
    weight: state.learnedWeight,
    source: 'learned',
    observations: state.totalActivations,
    accuracy: state.correctActivations / state.totalActivations
  };
}

/**
 * Get all indicator weights
 */
async function getAllIndicatorWeights() {
  const db = getDb();
  
  const snap = await db.ref('system/reliability/indicators').once('value');
  const learned = snap.val() || {};
  
  const result = {};
  
  for (const [indicatorType, state] of Object.entries(learned)) {
    if (state.totalActivations >= CONFIG.MIN_OBSERVATIONS) {
      result[indicatorType] = {
        weight: state.learnedWeight,
        source: 'learned',
        observations: state.totalActivations,
        accuracy: state.correctActivations / state.totalActivations,
        baseWeight: state.baseWeight
      };
    } else {
      result[indicatorType] = {
        weight: state.baseWeight,
        source: 'static',
        observations: state.totalActivations
      };
    }
  }
  
  return result;
}

// ============================================================
// UTILITY FUNCTIONS
// ============================================================

function encodeSourceName(name) {
  // Firebase keys can't contain . $ # [ ] /
  return name.replace(/[.$#\[\]/]/g, '_');
}

function decodeSourceName(encoded) {
  return encoded;  // We lose the original characters, but that's ok
}

// ============================================================
// HTTP ENDPOINTS
// ============================================================

/**
 * Get reliability learning stats
 */
exports.getReliabilityStats = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const db = getDb();
    
    // Get all source reliabilities
    const sources = await getAllSourceReliabilities();
    
    // Get all indicator weights
    const indicators = await getAllIndicatorWeights();
    
    // Get recent learning history
    const historySnap = await db.ref('system/reliability/history')
      .orderByChild('timestamp')
      .limitToLast(20)
      .once('value');
    const history = [];
    historySnap.forEach(child => {
      history.push({ id: child.key, ...child.val() });
    });
    history.reverse();
    
    // Get pending predictions (not yet resolved)
    const pendingSnap = await db.ref('system/reliability/predictions')
      .orderByChild('outcome')
      .equalTo(null)
      .limitToFirst(50)
      .once('value');
    const pending = [];
    pendingSnap.forEach(child => {
      pending.push({ marketId: child.key, ...child.val() });
    });
    
    // Calculate overall stats
    const learnedSources = Object.values(sources).filter(s => s.source === 'learned');
    const learnedIndicators = Object.values(indicators).filter(i => i.source === 'learned');
    
    return res.json({
      ok: true,
      summary: {
        totalSources: Object.keys(sources).length,
        learnedSources: learnedSources.length,
        totalIndicators: Object.keys(indicators).length,
        learnedIndicators: learnedIndicators.length,
        pendingPredictions: pending.length,
        recentLearningEvents: history.length
      },
      sources,
      indicators,
      recentHistory: history,
      pendingPredictions: pending.slice(0, 10),
      config: CONFIG
    });
    
  } catch (error) {
    logger.error('getReliabilityStats error:', error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Manually trigger learning from a resolved market
 */
exports.learnFromMarket = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    
    const { marketId, outcome } = req.body;
    
    if (!marketId || !outcome) {
      return res.status(400).json({ error: 'marketId and outcome required' });
    }
    
    const result = await learnFromResolution(marketId, outcome);
    
    return res.json({ ok: true, ...result });
    
  } catch (error) {
    logger.error('learnFromMarket error:', error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Backfill learning from historical resolutions
 */
exports.backfillLearning = onRequest({
  timeoutSeconds: 540,
  memory: '1GiB'
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    
    const db = getDb();
    const { daysBack = 90 } = req.body || {};
    
    const cutoff = Date.now() - (daysBack * 24 * 60 * 60 * 1000);
    
    // Get resolved markets from all regions
    const regions = [
      'ukraine', 'gaza', 'israel', 'iran', 'china', 'yemen', 'syria',
      'india_pakistan', 'south_korea', 'venezuela', 'turkey', 'sudan',
      'myanmar', 'mali', 'middle_east', 'thailand_cambodia'
    ];
    let processed = 0;
    let learned = 0;
    
    for (const region of regions) {
      const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
      const markets = marketsSnap.val() || {};
      
      const marketCount = Object.keys(markets).length;
      const resolvedCount = Object.values(markets).filter(m => m.resolution).length;
      if (resolvedCount > 0) {
        logger.info(`Region ${region}: ${marketCount} markets, ${resolvedCount} resolved`);
      }
      
      for (const [marketId, market] of Object.entries(markets)) {
        // Check for resolution - resolvedAt can be at top level OR inside resolution object
        if (!market.resolution) continue;
        
        const resolvedAt = market.resolvedAt || market.resolution?.resolvedAt;
        
        // Debug: log first few resolved markets
        if (processed < 3) {
          logger.info(`Found resolved: ${marketId}, resolvedAt=${resolvedAt}, cutoff=${cutoff}`);
        }
        
        if (!resolvedAt) {
          logger.warn(`Market ${marketId} has resolution but no resolvedAt`);
          continue;
        }
        if (resolvedAt < cutoff) continue;
        
        processed++;
        
        // Check if we have a prediction record, if not create one
        const predSnap = await db.ref(`system/reliability/predictions/${marketId}`).once('value');
        
        if (!predSnap.exists()) {
          // Create prediction record
          let sources = [];
          let indicators = [];
          let prediction = 0.5;
          
          if (market.assessment) {
            // Use actual assessment data
            prediction = (market.assessment.probability || market.assessment.assessedProbability || 50) / 100;
            
            // Extract sources from OSINT if available
            if (market.osintUsed) {
              sources.push(...market.osintUsed.map(o => o.source));
            }
            
            // Extract indicators if available
            if (market.indicatorsUsed) {
              indicators.push(...market.indicatorsUsed.map(i => i.type));
            }
          } else if (market.importedFrom === 'resolved_backfill') {
            // Imported market - use default sources for region and final price as prediction
            sources = getDefaultSourcesForRegion(region);
            prediction = market.outcomes?.[0]?.price || 0.5;
            logger.info(`Creating prediction record for imported market ${marketId} with sources: ${sources.join(', ')}`);
          }
          
          if (sources.length > 0) {
            await trackPredictionContributions(marketId, region, prediction, { sources, indicators });
          } else {
            logger.warn(`No sources for ${marketId}, skipping prediction record`);
          }
        }
        
        // Now learn from it - pass the outcome string, not the whole resolution object
        const outcome = typeof market.resolution === 'string' 
          ? market.resolution 
          : market.resolution.outcome;
        
        if (!outcome) {
          logger.warn(`Market ${marketId} has no outcome in resolution`);
          continue;
        }
        
        const result = await learnFromResolution(marketId, outcome);
        if (result.learned) {
          learned++;
          logger.info(`Learned from ${marketId}: ${outcome}`);
        } else {
          logger.info(`Did not learn from ${marketId}: ${result.reason}`);
        }
      }
    }
    
    return res.json({
      ok: true,
      processed,
      learned,
      daysBack
    });
    
  } catch (error) {
    logger.error('backfillLearning error:', error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Reset all learned reliabilities (start fresh)
 */
exports.resetLearning = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    
    const { confirm } = req.body || {};
    
    if (confirm !== 'RESET_ALL_LEARNING') {
      return res.status(400).json({ 
        error: 'Must confirm with body: { confirm: "RESET_ALL_LEARNING" }' 
      });
    }
    
    const db = getDb();
    
    await db.ref('system/reliability').remove();
    
    logger.info('All reliability learning data reset');
    
    return res.json({ ok: true, message: 'All learning data reset' });
    
  } catch (error) {
    logger.error('resetLearning error:', error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  // HTTP endpoints
  getReliabilityStats: exports.getReliabilityStats,
  learnFromMarket: exports.learnFromMarket,
  backfillLearning: exports.backfillLearning,
  resetLearning: exports.resetLearning,
  
  // Functions for use by other modules
  trackPredictionContributions,
  learnFromResolution,
  getSourceReliability,
  getAllSourceReliabilities,
  getIndicatorWeight,
  getAllIndicatorWeights,
  updateSourceReliability,
  updateIndicatorWeight,
  updateTelegramChannelReliability,
  
  // Config
  CONFIG,
  STATIC_SOURCE_MATRIX
};