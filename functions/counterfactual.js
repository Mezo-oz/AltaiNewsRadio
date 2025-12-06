/**
 * counterfactual.js - Counterfactual Tracking for AIE
 * 
 * Tracks what went wrong in predictions:
 * - Missing signals that would have changed forecasts
 * - Indicator failures
 * - Negative evidence tracking
 * - Post-mortem analysis
 * - Learning from mistakes
 */

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { logger } = require("firebase-functions");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");

if (!admin.apps.length) {
  admin.initializeApp();
}

const ANTHROPIC_API_KEY = defineSecret("ANTHROPIC_KEY");

function getDb() {
  return admin.database();
}

function setCorsHeaders(req, res) {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

// ============================================================
// COUNTERFACTUAL CONFIGURATION
// ============================================================

const COUNTERFACTUAL_CONFIG = {
  // Thresholds for significant prediction errors
  errorThresholds: {
    minor: 0.15,    // 15% off
    moderate: 0.25, // 25% off
    major: 0.40     // 40% off
  },
  
  // Signal types to track
  signalTypes: [
    'military_movement',
    'diplomatic_statement',
    'economic_indicator',
    'osint_report',
    'satellite_imagery',
    'social_media_trend',
    'official_announcement',
    'leak_or_rumor'
  ],
  
  // Analysis categories
  failureCategories: [
    'missing_signal',      // Signal existed but wasn't captured
    'misinterpreted',      // Signal captured but wrong conclusion
    'overweighted',        // Gave too much weight to signal
    'underweighted',       // Gave too little weight to signal
    'timing_error',        // Right direction, wrong timing
    'source_failure',      // Source was unreliable
    'model_limitation'     // Systematic model issue
  ]
};

// ============================================================
// POST-MORTEM ANALYSIS
// ============================================================

/**
 * Generate post-mortem analysis for a resolved market
 */
async function generatePostMortem(marketId, options = {}) {
  const { apiKey } = options;
  const db = getDb();
  
  // Get market
  const marketSnap = await db.ref(`markets/${marketId}`).once('value');
  const market = marketSnap.val();
  
  if (!market) {
    return { error: 'Market not found' };
  }
  
  if (!market.resolved) {
    return { error: 'Market not yet resolved' };
  }
  
  const outcome = market.outcome === 'YES' || market.outcome === true;
  const finalPrediction = market.aieProbability || market.probability;
  const predictionError = Math.abs(finalPrediction - (outcome ? 1 : 0));
  
  // Determine error severity
  let severity = 'accurate';
  if (predictionError > COUNTERFACTUAL_CONFIG.errorThresholds.major) severity = 'major_error';
  else if (predictionError > COUNTERFACTUAL_CONFIG.errorThresholds.moderate) severity = 'moderate_error';
  else if (predictionError > COUNTERFACTUAL_CONFIG.errorThresholds.minor) severity = 'minor_error';
  
  // Get historical intel for this market
  const intelSnap = await db.ref(`regions/${market.region}/intel`)
    .orderByChild('timestamp')
    .once('value');
  
  const intel = [];
  intelSnap.forEach(child => intel.push(child.val()));
  
  // Get prediction history
  const priceHistory = market.priceHistory || [];
  
  // Build timeline
  const timeline = [];
  
  // Add intel events
  for (const item of intel) {
    const relevance = assessRelevance(item, market);
    if (relevance > 0.3) {
      timeline.push({
        timestamp: item.timestamp,
        type: 'intel',
        source: item.source,
        summary: item.title || item.summary,
        relevance,
        signal: item.signal
      });
    }
  }
  
  // Add price changes
  for (let i = 1; i < priceHistory.length; i++) {
    const change = priceHistory[i].probability - priceHistory[i-1].probability;
    if (Math.abs(change) > 0.05) {
      timeline.push({
        timestamp: priceHistory[i].timestamp,
        type: 'price_change',
        change,
        newPrice: priceHistory[i].probability
      });
    }
  }
  
  // Sort by timestamp
  timeline.sort((a, b) => a.timestamp - b.timestamp);
  
  // LLM analysis if available
  let llmAnalysis = null;
  if (apiKey && severity !== 'accurate') {
    llmAnalysis = await generateLLMPostMortem(market, intel, outcome, apiKey);
  }
  
  const postMortem = {
    marketId,
    question: market.question,
    outcome: outcome ? 'YES' : 'NO',
    finalPrediction: (finalPrediction * 100).toFixed(1) + '%',
    predictionError: (predictionError * 100).toFixed(1) + '%',
    severity,
    timeline: timeline.slice(-20), // Last 20 events
    analysis: llmAnalysis,
    timestamp: Date.now()
  };
  
  // Store post-mortem
  await db.ref(`counterfactual/postmortems/${marketId}`).set(postMortem);
  
  return postMortem;
}

/**
 * Assess relevance of intel to market
 */
function assessRelevance(intel, market) {
  const marketText = `${market.question} ${market.description || ''}`.toLowerCase();
  const intelText = `${intel.title || ''} ${intel.summary || ''}`.toLowerCase();
  
  // Simple keyword overlap
  const marketWords = new Set(marketText.split(/\s+/).filter(w => w.length > 3));
  const intelWords = new Set(intelText.split(/\s+/).filter(w => w.length > 3));
  
  let overlap = 0;
  for (const word of intelWords) {
    if (marketWords.has(word)) overlap++;
  }
  
  return Math.min(1, overlap / 5);
}

/**
 * Generate LLM-based post-mortem analysis
 */
async function generateLLMPostMortem(market, intel, outcome, apiKey) {
  const prompt = `You are analyzing a prediction market that has resolved. Identify what signals were missed or misinterpreted.

MARKET: ${market.question}
OUTCOME: ${outcome ? 'YES' : 'NO'}
FINAL PREDICTION: ${((market.aieProbability || market.probability) * 100).toFixed(1)}%

INTELLIGENCE THAT WAS AVAILABLE:
${intel.slice(-15).map(i => `- [${i.source}] ${i.title || i.summary}`).join('\n')}

ANALYSIS REQUIRED:
1. What key signals were missed that could have improved the prediction?
2. What signals were present but misinterpreted?
3. What signals were overweighted (given too much importance)?
4. What was the primary failure mode?

Respond with JSON:
{
  "missedSignals": ["<signal 1>", "<signal 2>"],
  "misinterpretedSignals": ["<signal that was misread>"],
  "overweightedSignals": ["<signal given too much weight>"],
  "primaryFailure": "<main reason for error>",
  "lessonLearned": "<key takeaway for future predictions>",
  "confidenceInAnalysis": "<low|medium|high>"
}`;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 500,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    
    const data = await response.json();
    const text = data.content?.[0]?.text || '';
    
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    
    return null;
  } catch (e) {
    logger.warn("LLM post-mortem failed:", e.message);
    return null;
  }
}

// ============================================================
// MISSING SIGNAL DETECTION
// ============================================================

/**
 * Record a missing signal (for manual entry)
 */
async function recordMissingSignal(marketId, signal) {
  const db = getDb();
  
  const record = {
    marketId,
    timestamp: Date.now(),
    signalType: signal.type || 'unknown',
    description: signal.description,
    source: signal.source,
    wouldHaveChanged: signal.impact || 'unknown',
    dateOfSignal: signal.dateOfSignal || Date.now(),
    discoveredAfter: true
  };
  
  await db.ref('counterfactual/missing_signals').push(record);
  
  // Update market's counterfactual record
  await db.ref(`counterfactual/by_market/${marketId}/missing_signals`).push(record);
  
  return record;
}

/**
 * Detect potentially missing signals
 */
async function detectMissingSignals(marketId) {
  const db = getDb();
  
  const marketSnap = await db.ref(`markets/${marketId}`).once('value');
  const market = marketSnap.val();
  
  if (!market) {
    return { error: 'Market not found' };
  }
  
  // Get intel from related regions/topics
  const relatedRegions = getRelatedRegions(market.region);
  const possibleMissing = [];
  
  for (const region of relatedRegions) {
    const intelSnap = await db.ref(`regions/${region}/intel`)
      .orderByChild('timestamp')
      .limitToLast(50)
      .once('value');
    
    intelSnap.forEach(child => {
      const item = child.val();
      const relevance = assessRelevance(item, market);
      
      // Check if this intel was used in market assessment
      const wasUsed = market.intelUsed?.includes(child.key);
      
      if (relevance > 0.4 && !wasUsed) {
        possibleMissing.push({
          intelId: child.key,
          source: item.source,
          summary: item.title || item.summary,
          relevance,
          timestamp: item.timestamp,
          region
        });
      }
    });
  }
  
  return {
    marketId,
    question: market.question,
    possibleMissingSignals: possibleMissing.sort((a, b) => b.relevance - a.relevance).slice(0, 10),
    count: possibleMissing.length
  };
}

/**
 * Get related regions for cross-referencing
 */
function getRelatedRegions(region) {
  const relationships = {
    'ukraine': ['russia', 'nato', 'europe'],
    'russia': ['ukraine', 'nato', 'europe', 'china'],
    'taiwan': ['china', 'us', 'asia'],
    'china': ['taiwan', 'us', 'asia', 'russia'],
    'iran': ['israel', 'middle-east', 'us'],
    'israel': ['iran', 'middle-east', 'palestine'],
    'middle-east': ['iran', 'israel', 'saudi-arabia'],
    'north-korea': ['south-korea', 'us', 'asia', 'china']
  };
  
  return [region, ...(relationships[region] || [])];
}

// ============================================================
// INDICATOR FAILURE TRACKING
// ============================================================

/**
 * Track indicator performance
 */
async function trackIndicatorFailure(marketId, indicator) {
  const db = getDb();
  
  const record = {
    marketId,
    timestamp: Date.now(),
    indicatorType: indicator.type,
    indicatorSource: indicator.source,
    expectedSignal: indicator.expected,
    actualOutcome: indicator.actual,
    failureType: indicator.failureType || 'unknown',
    notes: indicator.notes
  };
  
  await db.ref('counterfactual/indicator_failures').push(record);
  
  // Update indicator stats
  await db.ref(`counterfactual/indicator_stats/${indicator.type}`).transaction(stats => {
    stats = stats || { total: 0, failures: 0 };
    stats.total++;
    if (indicator.actual !== indicator.expected) {
      stats.failures++;
    }
    stats.failureRate = stats.failures / stats.total;
    return stats;
  });
  
  return record;
}

/**
 * Get indicator performance stats
 */
async function getIndicatorStats() {
  const db = getDb();
  
  const snap = await db.ref('counterfactual/indicator_stats').once('value');
  const stats = snap.val() || {};
  
  return Object.entries(stats).map(([type, data]) => ({
    indicatorType: type,
    ...data,
    failureRate: (data.failureRate * 100).toFixed(1) + '%'
  })).sort((a, b) => b.failures - a.failures);
}

// ============================================================
// NEGATIVE EVIDENCE TRACKING
// ============================================================

/**
 * Record negative evidence (disconfirming information)
 */
async function recordNegativeEvidence(marketId, evidence) {
  const db = getDb();
  
  const record = {
    marketId,
    timestamp: Date.now(),
    evidenceType: evidence.type,
    description: evidence.description,
    source: evidence.source,
    contradicts: evidence.contradicts, // What it contradicts
    strength: evidence.strength || 'medium',
    wasConsidered: evidence.wasConsidered || false
  };
  
  await db.ref('counterfactual/negative_evidence').push(record);
  await db.ref(`counterfactual/by_market/${marketId}/negative_evidence`).push(record);
  
  return record;
}

/**
 * Find ignored negative evidence for a market
 */
async function findIgnoredEvidence(marketId) {
  const db = getDb();
  
  const snap = await db.ref(`counterfactual/by_market/${marketId}/negative_evidence`)
    .orderByChild('wasConsidered')
    .equalTo(false)
    .once('value');
  
  const ignored = [];
  snap.forEach(child => ignored.push(child.val()));
  
  return {
    marketId,
    ignoredEvidence: ignored,
    count: ignored.length
  };
}

// ============================================================
// LEARNING FROM MISTAKES
// ============================================================

/**
 * Aggregate lessons learned from post-mortems
 */
async function aggregateLessons(options = {}) {
  const { region, limit = 50 } = options;
  const db = getDb();
  
  const snap = await db.ref('counterfactual/postmortems')
    .orderByChild('timestamp')
    .limitToLast(limit)
    .once('value');
  
  const lessons = {
    missedSignals: {},
    primaryFailures: {},
    recommendations: []
  };
  
  snap.forEach(child => {
    const pm = child.val();
    
    if (region && pm.region !== region) return;
    
    // Aggregate missed signals
    if (pm.analysis?.missedSignals) {
      for (const signal of pm.analysis.missedSignals) {
        lessons.missedSignals[signal] = (lessons.missedSignals[signal] || 0) + 1;
      }
    }
    
    // Aggregate failure types
    if (pm.analysis?.primaryFailure) {
      const failure = pm.analysis.primaryFailure;
      lessons.primaryFailures[failure] = (lessons.primaryFailures[failure] || 0) + 1;
    }
    
    // Collect lessons
    if (pm.analysis?.lessonLearned) {
      lessons.recommendations.push({
        lesson: pm.analysis.lessonLearned,
        market: pm.question,
        severity: pm.severity
      });
    }
  });
  
  // Sort by frequency
  const sortedSignals = Object.entries(lessons.missedSignals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([signal, count]) => ({ signal, count }));
  
  const sortedFailures = Object.entries(lessons.primaryFailures)
    .sort((a, b) => b[1] - a[1])
    .map(([failure, count]) => ({ failure, count }));
  
  return {
    region: region || 'all',
    analyzed: snap.numChildren(),
    commonMissedSignals: sortedSignals,
    commonFailureModes: sortedFailures,
    recentLessons: lessons.recommendations.slice(-10)
  };
}

// ============================================================
// SCHEDULED JOBS
// ============================================================

/**
 * Weekly counterfactual analysis
 */
exports.analyzeCounterfactualsWeekly = onSchedule({
  schedule: "0 8 * * 0", // 8 AM UTC Sunday
  timeZone: "UTC",
  memory: "1GiB",
  timeoutSeconds: 300,
  secrets: [ANTHROPIC_API_KEY]
}, async (event) => {
  logger.info("Running weekly counterfactual analysis");
  
  try {
    const db = getDb();
    const apiKey = ANTHROPIC_API_KEY.value();
    
    // Find recently resolved markets without post-mortems
    const marketsSnap = await db.ref('markets')
      .orderByChild('resolved')
      .equalTo(true)
      .once('value');
    
    let analyzed = 0;
    
    for (const [marketId, market] of Object.entries(marketsSnap.val() || {})) {
      // Check if already has post-mortem
      const pmSnap = await db.ref(`counterfactual/postmortems/${marketId}`).once('value');
      if (pmSnap.exists()) continue;
      
      // Check if resolved within last week
      const resolvedAt = market.resolvedAt || market.lastUpdated;
      if (resolvedAt && Date.now() - resolvedAt > 7 * 24 * 60 * 60 * 1000) continue;
      
      try {
        await generatePostMortem(marketId, { apiKey });
        analyzed++;
        
        // Rate limit
        await new Promise(r => setTimeout(r, 2000));
        
      } catch (e) {
        logger.warn(`Post-mortem failed for ${marketId}:`, e.message);
      }
      
      if (analyzed >= 10) break; // Limit per run
    }
    
    // Aggregate lessons
    const lessons = await aggregateLessons({ limit: 100 });
    await db.ref(`counterfactual/weekly_summary/${new Date().toISOString().split('T')[0]}`).set({
      timestamp: Date.now(),
      analyzed,
      lessons
    });
    
    logger.info(`Counterfactual analysis complete: ${analyzed} markets analyzed`);
    
  } catch (error) {
    logger.error("Counterfactual analysis failed:", error);
  }
});

// ============================================================
// HTTP ENDPOINTS
// ============================================================

/**
 * Generate post-mortem for a market
 */
exports.generatePostMortem = onRequest({
  timeoutSeconds: 120,
  memory: "512MiB",
  secrets: [ANTHROPIC_API_KEY]
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId } = req.query;
    
    if (!marketId) {
      return res.status(400).json({ error: "marketId required" });
    }
    
    const postMortem = await generatePostMortem(marketId, {
      apiKey: ANTHROPIC_API_KEY.value()
    });
    
    return res.json({ ok: true, ...postMortem });
    
  } catch (error) {
    logger.error("generatePostMortem error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get post-mortem for a market
 */
exports.getPostMortem = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId } = req.query;
    
    if (!marketId) {
      return res.status(400).json({ error: "marketId required" });
    }
    
    const db = getDb();
    const snap = await db.ref(`counterfactual/postmortems/${marketId}`).once('value');
    
    if (!snap.exists()) {
      return res.status(404).json({ error: "Post-mortem not found" });
    }
    
    return res.json({ ok: true, ...snap.val() });
    
  } catch (error) {
    logger.error("getPostMortem error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Record missing signal
 */
exports.recordMissingSignal = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId, type, description, source, impact, dateOfSignal } = req.body;
    
    if (!marketId || !description) {
      return res.status(400).json({ error: "marketId and description required" });
    }
    
    const record = await recordMissingSignal(marketId, {
      type, description, source, impact, dateOfSignal
    });
    
    return res.json({ ok: true, recorded: record });
    
  } catch (error) {
    logger.error("recordMissingSignal error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Detect missing signals
 */
exports.detectMissingSignals = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId } = req.query;
    
    if (!marketId) {
      return res.status(400).json({ error: "marketId required" });
    }
    
    const result = await detectMissingSignals(marketId);
    return res.json({ ok: true, ...result });
    
  } catch (error) {
    logger.error("detectMissingSignals error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get indicator stats
 */
exports.getIndicatorStats = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const stats = await getIndicatorStats();
    return res.json({ ok: true, stats });
  } catch (error) {
    logger.error("getIndicatorStats error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Record indicator failure
 */
exports.recordIndicatorFailure = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId, type, source, expected, actual, failureType, notes } = req.body;
    
    if (!marketId || !type) {
      return res.status(400).json({ error: "marketId and type required" });
    }
    
    const record = await trackIndicatorFailure(marketId, {
      type, source, expected, actual, failureType, notes
    });
    
    return res.json({ ok: true, recorded: record });
    
  } catch (error) {
    logger.error("recordIndicatorFailure error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get aggregated lessons
 */
exports.getAggregatedLessons = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { region, limit = 50 } = req.query;
    
    const lessons = await aggregateLessons({
      region,
      limit: parseInt(limit)
    });
    
    return res.json({ ok: true, ...lessons });
    
  } catch (error) {
    logger.error("getAggregatedLessons error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Record negative evidence
 */
exports.recordNegativeEvidence = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId, type, description, source, contradicts, strength, wasConsidered } = req.body;
    
    if (!marketId || !description) {
      return res.status(400).json({ error: "marketId and description required" });
    }
    
    const record = await recordNegativeEvidence(marketId, {
      type, description, source, contradicts, strength, wasConsidered
    });
    
    return res.json({ ok: true, recorded: record });
    
  } catch (error) {
    logger.error("recordNegativeEvidence error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// MODULE EXPORTS
// ============================================================

module.exports = {
  // Scheduled
  analyzeCounterfactualsWeekly: exports.analyzeCounterfactualsWeekly,
  
  // HTTP endpoints
  generatePostMortem: exports.generatePostMortem,
  getPostMortem: exports.getPostMortem,
  recordMissingSignal: exports.recordMissingSignal,
  detectMissingSignals: exports.detectMissingSignals,
  getIndicatorStats: exports.getIndicatorStats,
  recordIndicatorFailure: exports.recordIndicatorFailure,
  getAggregatedLessons: exports.getAggregatedLessons,
  recordNegativeEvidence: exports.recordNegativeEvidence,
  
  // Functions for other modules
  generatePostMortem: generatePostMortem,
  detectMissingSignals,
  aggregateLessons,
  COUNTERFACTUAL_CONFIG
};