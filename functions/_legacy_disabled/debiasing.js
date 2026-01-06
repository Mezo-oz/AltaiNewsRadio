/**
 * debiasing.js - LLM Debiasing & Correction for AIE
 * 
 * Addresses systematic LLM biases:
 * - Correction curves for over/under-confidence
 * - Consistency checks (multiple prompts)
 * - Recency bias detection
 * - Drift monitoring
 * - Standardized reasoning templates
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
// BIAS CONFIGURATION
// ============================================================

const BIAS_CONFIG = {
  // Known LLM biases to correct for
  biases: {
    recency: {
      name: 'Recency Bias',
      description: 'Overweighting recent events',
      correctionFactor: 0.85 // Dampen recent signal by 15%
    },
    extremity: {
      name: 'Extremity Aversion',
      description: 'Reluctance to give extreme probabilities',
      correctionCurve: 'stretch' // Stretch probabilities away from 0.5
    },
    anchoring: {
      name: 'Anchoring Bias',
      description: 'Overweighting initial information (market price)',
      correctionFactor: 0.8 // Reduce anchor influence by 20%
    },
    availability: {
      name: 'Availability Bias',
      description: 'Overweighting memorable/dramatic events',
      correctionFactor: 0.9
    }
  },
  
  // Consistency check settings
  consistency: {
    numPrompts: 3,
    maxVariance: 0.10, // Max acceptable variance across prompts
    alertThreshold: 0.15 // Alert if variance exceeds this
  },
  
  // Drift detection
  drift: {
    windowDays: 7,
    maxDrift: 0.05 // Max acceptable average drift
  }
};

// ============================================================
// CORRECTION CURVES
// ============================================================

/**
 * Apply extremity correction (stretch toward extremes)
 */
function correctExtremity(probability, strength = 1.0) {
  // Logistic stretch: moves probabilities away from 0.5
  const centered = probability - 0.5;
  const stretched = centered * (1 + strength * 0.3);
  return Math.max(0.01, Math.min(0.99, stretched + 0.5));
}

/**
 * Apply anchoring correction
 */
function correctAnchoring(llmProbability, anchorProbability, strength = BIAS_CONFIG.biases.anchoring.correctionFactor) {
  // Reduce influence of anchor
  const anchorInfluence = llmProbability - anchorProbability;
  const correctedInfluence = anchorInfluence / strength;
  return Math.max(0.01, Math.min(0.99, anchorProbability + correctedInfluence));
}

/**
 * Apply recency correction
 */
function correctRecency(probability, recentWeight, historicalWeight) {
  // If recent events are overweighted, dampen
  const recencyRatio = recentWeight / (historicalWeight + 0.01);
  
  if (recencyRatio > 2.0) {
    // Heavy recency bias detected - dampen
    const correction = BIAS_CONFIG.biases.recency.correctionFactor;
    return probability * correction + 0.5 * (1 - correction);
  }
  
  return probability;
}

/**
 * Full correction pipeline
 */
function applyAllCorrections(rawProbability, context = {}) {
  let corrected = rawProbability;
  const corrections = [];
  
  // 1. Extremity correction
  const afterExtremity = correctExtremity(corrected, 0.5);
  if (Math.abs(afterExtremity - corrected) > 0.01) {
    corrections.push({
      type: 'extremity',
      before: corrected,
      after: afterExtremity,
      change: afterExtremity - corrected
    });
    corrected = afterExtremity;
  }
  
  // 2. Anchoring correction (if anchor provided)
  if (context.anchorProbability !== undefined) {
    const afterAnchoring = correctAnchoring(corrected, context.anchorProbability);
    if (Math.abs(afterAnchoring - corrected) > 0.01) {
      corrections.push({
        type: 'anchoring',
        anchor: context.anchorProbability,
        before: corrected,
        after: afterAnchoring,
        change: afterAnchoring - corrected
      });
      corrected = afterAnchoring;
    }
  }
  
  // 3. Recency correction (if weights provided)
  if (context.recentWeight !== undefined && context.historicalWeight !== undefined) {
    const afterRecency = correctRecency(corrected, context.recentWeight, context.historicalWeight);
    if (Math.abs(afterRecency - corrected) > 0.01) {
      corrections.push({
        type: 'recency',
        before: corrected,
        after: afterRecency,
        change: afterRecency - corrected
      });
      corrected = afterRecency;
    }
  }
  
  return {
    original: rawProbability,
    corrected,
    totalCorrection: corrected - rawProbability,
    corrections
  };
}

// ============================================================
// CONSISTENCY CHECKS
// ============================================================

/**
 * Generate multiple prompt variants for consistency check
 */
function generatePromptVariants(market, intel) {
  const baseInfo = `Market: ${market.question}\nRegion: ${market.region}`;
  const intelSummary = intel.slice(0, 5).map(i => `- ${i.title || i.summary}`).join('\n');
  
  return [
    // Variant 1: Standard
    `You are a geopolitical forecaster. Analyze this prediction market.

${baseInfo}
Current market price: ${(market.probability * 100).toFixed(1)}%

Recent intelligence:
${intelSummary}

What probability (0-100%) do you assign to YES? Respond with JSON: {"probability": <number>}`,

    // Variant 2: Without anchor
    `You are a geopolitical analyst making a probability forecast. DO NOT consider what others think - provide your independent assessment.

${baseInfo}

Recent developments:
${intelSummary}

Based purely on the evidence, what's your probability estimate (0-100%) for YES? JSON only: {"probability": <number>}`,

    // Variant 3: Devil's advocate framing
    `You are conducting a red team analysis. Consider reasons why this market might NOT resolve as expected.

${baseInfo}
Current consensus: ${(market.probability * 100).toFixed(1)}%

Evidence:
${intelSummary}

After considering counterarguments, what's your probability for YES (0-100%)? JSON: {"probability": <number>}`
  ];
}

/**
 * Run consistency check with multiple prompts
 */
async function runConsistencyCheck(market, intel, apiKey) {
  const prompts = generatePromptVariants(market, intel);
  const responses = [];
  
  for (const prompt of prompts) {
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
          max_tokens: 200,
          messages: [{ role: 'user', content: prompt }]
        })
      });
      
      const data = await response.json();
      const text = data.content?.[0]?.text || '';
      
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        responses.push(parsed.probability / 100);
      }
      
      // Rate limit
      await new Promise(r => setTimeout(r, 500));
      
    } catch (e) {
      logger.warn("Consistency check prompt failed:", e.message);
    }
  }
  
  if (responses.length < 2) {
    return { error: 'Not enough responses for consistency check' };
  }
  
  // Calculate statistics
  const mean = responses.reduce((a, b) => a + b, 0) / responses.length;
  const variance = responses.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / responses.length;
  const stdDev = Math.sqrt(variance);
  
  const isConsistent = stdDev < BIAS_CONFIG.consistency.maxVariance;
  const needsReview = stdDev > BIAS_CONFIG.consistency.alertThreshold;
  
  return {
    responses,
    mean,
    variance,
    stdDev,
    isConsistent,
    needsReview,
    recommendation: isConsistent 
      ? `Use mean probability: ${(mean * 100).toFixed(1)}%`
      : `High variance (${(stdDev * 100).toFixed(1)}%) - manual review recommended`
  };
}

// ============================================================
// DRIFT DETECTION
// ============================================================

/**
 * Detect systematic drift in LLM predictions
 */
async function detectDrift(region, windowDays = 7) {
  const db = getDb();
  const cutoff = Date.now() - (windowDays * 24 * 60 * 60 * 1000);
  
  // Get recent predictions and their outcomes
  const historySnap = await db.ref('system/reliability/history')
    .orderByChild('timestamp')
    .startAt(cutoff)
    .once('value');
  
  const predictions = [];
  historySnap.forEach(child => {
    const h = child.val();
    if (!region || h.region === region) {
      predictions.push(h);
    }
  });
  
  if (predictions.length < 10) {
    return { error: 'Not enough data for drift detection', count: predictions.length };
  }
  
  // Calculate drift (systematic over/under prediction)
  let sumDrift = 0;
  let countWithOutcome = 0;
  
  for (const pred of predictions) {
    if (pred.outcome !== undefined) {
      const actual = pred.outcome === 'YES' ? 1 : 0;
      const drift = pred.prediction - actual;
      sumDrift += drift;
      countWithOutcome++;
    }
  }
  
  if (countWithOutcome < 5) {
    return { error: 'Not enough resolved predictions', count: countWithOutcome };
  }
  
  const avgDrift = sumDrift / countWithOutcome;
  const hasDrift = Math.abs(avgDrift) > BIAS_CONFIG.drift.maxDrift;
  
  // Determine bias direction
  let biasDirection = 'neutral';
  if (avgDrift > 0.03) biasDirection = 'overconfident';
  else if (avgDrift < -0.03) biasDirection = 'underconfident';
  
  return {
    region: region || 'all',
    windowDays,
    predictionsAnalyzed: countWithOutcome,
    averageDrift: avgDrift.toFixed(4),
    hasDrift,
    biasDirection,
    recommendation: hasDrift 
      ? `Apply ${(-avgDrift * 100).toFixed(1)}% correction to predictions`
      : 'No significant drift detected'
  };
}

/**
 * Get correction factor based on historical drift
 */
async function getDriftCorrection(region) {
  const drift = await detectDrift(region, 14);
  
  if (drift.error || !drift.hasDrift) {
    return { correction: 0, reason: 'No drift correction needed' };
  }
  
  return {
    correction: -parseFloat(drift.averageDrift),
    reason: `Correcting for ${drift.biasDirection} bias`
  };
}

// ============================================================
// STANDARDIZED REASONING TEMPLATES
// ============================================================

/**
 * Standardized assessment template (reduces prompt sensitivity)
 */
function getStandardizedPrompt(market, intel, options = {}) {
  const { includeAnchor = false } = options;
  
  const anchorSection = includeAnchor 
    ? `\nReference: Current market consensus is ${(market.probability * 100).toFixed(1)}%` 
    : '';
  
  return `GEOPOLITICAL PROBABILITY ASSESSMENT

MARKET QUESTION: ${market.question}
REGION: ${market.region}
TIMEFRAME: ${market.endDate ? `Until ${market.endDate}` : 'Ongoing'}
${anchorSection}

INTELLIGENCE SUMMARY:
${intel.slice(0, 8).map((i, idx) => `${idx + 1}. [${i.source || 'Unknown'}] ${i.title || i.summary}`).join('\n')}

ASSESSMENT FRAMEWORK:
1. Base rate: What is the historical frequency of similar events?
2. Evidence strength: How reliable and relevant is the current intelligence?
3. Trend direction: Is probability increasing, decreasing, or stable?
4. Key uncertainties: What could change the outcome?

INSTRUCTIONS:
- Provide a probability estimate between 1% and 99%
- Avoid round numbers (e.g., use 67% not 70%)
- Consider both confirming and disconfirming evidence
- Be willing to deviate significantly from consensus if evidence supports it

Respond ONLY with JSON:
{
  "probability": <number 1-99>,
  "confidence": "<low|medium|high>",
  "baseRate": "<your estimated historical base rate>",
  "keyFactor": "<single most important factor>",
  "uncertainty": "<main source of uncertainty>"
}`;
}

// ============================================================
// DEBIASED ASSESSMENT
// ============================================================

/**
 * Generate fully debiased assessment
 */
async function generateDebiasedAssessment(marketId, options = {}) {
  const { runConsistency = false, apiKey } = options;
  const db = getDb();
  
  // Get market
  const marketSnap = await db.ref(`markets/${marketId}`).once('value');
  const market = marketSnap.val();
  
  if (!market) {
    return { error: 'Market not found' };
  }
  
  // Get intel
  const intelSnap = await db.ref(`regions/${market.region}/intel`)
    .orderByChild('timestamp')
    .limitToLast(15)
    .once('value');
  
  const intel = [];
  intelSnap.forEach(child => intel.push(child.val()));
  intel.reverse();
  
  // Get drift correction
  const driftCorrection = await getDriftCorrection(market.region);
  
  let rawProbability;
  let consistencyResult = null;
  
  if (runConsistency && apiKey) {
    // Run consistency check
    consistencyResult = await runConsistencyCheck(market, intel, apiKey);
    rawProbability = consistencyResult.mean;
  } else if (apiKey) {
    // Single standardized prompt
    const prompt = getStandardizedPrompt(market, intel, { includeAnchor: false });
    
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
          max_tokens: 300,
          messages: [{ role: 'user', content: prompt }]
        })
      });
      
      const data = await response.json();
      const text = data.content?.[0]?.text || '';
      
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        rawProbability = parsed.probability / 100;
      }
    } catch (e) {
      return { error: `LLM call failed: ${e.message}` };
    }
  } else {
    return { error: 'API key required' };
  }
  
  if (!rawProbability) {
    return { error: 'Could not extract probability from LLM response' };
  }
  
  // Apply corrections
  const correctionResult = applyAllCorrections(rawProbability, {
    anchorProbability: market.probability,
    recentWeight: intel.filter(i => i.timestamp > Date.now() - 24*60*60*1000).length,
    historicalWeight: intel.length
  });
  
  // Apply drift correction
  let finalProbability = correctionResult.corrected;
  if (driftCorrection.correction !== 0) {
    finalProbability = Math.max(0.01, Math.min(0.99, 
      finalProbability + driftCorrection.correction
    ));
  }
  
  // Store for tracking
  await db.ref('debiasing/assessments').push({
    marketId,
    timestamp: Date.now(),
    rawProbability,
    correctedProbability: correctionResult.corrected,
    finalProbability,
    corrections: correctionResult.corrections,
    driftCorrection: driftCorrection.correction,
    consistencyCheck: consistencyResult ? {
      variance: consistencyResult.variance,
      isConsistent: consistencyResult.isConsistent
    } : null
  });
  
  return {
    marketId,
    question: market.question,
    currentPolymarket: market.probability,
    rawLLMProbability: rawProbability,
    afterBiasCorrection: correctionResult.corrected,
    finalProbability,
    corrections: correctionResult.corrections,
    driftCorrection,
    consistency: consistencyResult,
    divergence: finalProbability - market.probability
  };
}

// ============================================================
// SCHEDULED JOBS
// ============================================================

/**
 * Daily drift monitoring
 */
exports.monitorDriftDaily = onSchedule({
  schedule: "0 7 * * *", // 7 AM UTC
  timeZone: "UTC",
  memory: "512MiB",
  timeoutSeconds: 120
}, async (event) => {
  logger.info("Running daily drift monitoring");
  
  try {
    const db = getDb();
    const regions = ['ukraine', 'russia', 'china', 'taiwan', 'iran', 'israel', 'middle-east'];
    
    const results = [];
    
    for (const region of regions) {
      const drift = await detectDrift(region, 14);
      results.push({ region, ...drift });
      
      if (drift.hasDrift) {
        // Store drift alert
        await db.ref('debiasing/drift_alerts').push({
          timestamp: Date.now(),
          region,
          drift: drift.averageDrift,
          direction: drift.biasDirection
        });
      }
    }
    
    // Global drift
    const globalDrift = await detectDrift(null, 14);
    results.push({ region: 'global', ...globalDrift });
    
    // Store daily snapshot
    const today = new Date().toISOString().split('T')[0];
    await db.ref(`debiasing/daily_snapshots/${today}`).set({
      timestamp: Date.now(),
      results
    });
    
    logger.info(`Drift monitoring complete: ${results.filter(r => r.hasDrift).length} regions with drift`);
    
  } catch (error) {
    logger.error("Drift monitoring failed:", error);
  }
});

// ============================================================
// HTTP ENDPOINTS
// ============================================================

/**
 * Get debiased assessment
 */
exports.getDebiasedAssessment = onRequest({
  timeoutSeconds: 120,
  memory: "512MiB",
  secrets: [ANTHROPIC_API_KEY]
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId, runConsistency = false } = req.query;
    
    if (!marketId) {
      return res.status(400).json({ error: "marketId required" });
    }
    
    const result = await generateDebiasedAssessment(marketId, {
      runConsistency: runConsistency === 'true',
      apiKey: ANTHROPIC_API_KEY.value()
    });
    
    return res.json({ ok: true, ...result });
    
  } catch (error) {
    logger.error("getDebiasedAssessment error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Apply corrections to a probability
 */
exports.applyCorrections = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { probability, anchor, recentWeight, historicalWeight } = req.body;
    
    if (probability === undefined) {
      return res.status(400).json({ error: "probability required" });
    }
    
    const result = applyAllCorrections(parseFloat(probability), {
      anchorProbability: anchor !== undefined ? parseFloat(anchor) : undefined,
      recentWeight: recentWeight !== undefined ? parseFloat(recentWeight) : undefined,
      historicalWeight: historicalWeight !== undefined ? parseFloat(historicalWeight) : undefined
    });
    
    return res.json({ ok: true, ...result });
    
  } catch (error) {
    logger.error("applyCorrections error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Detect drift
 */
exports.detectDrift = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { region, windowDays = 14 } = req.query;
    
    const drift = await detectDrift(region || null, parseInt(windowDays));
    
    return res.json({ ok: true, ...drift });
    
  } catch (error) {
    logger.error("detectDrift error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Run consistency check
 */
exports.runConsistencyCheck = onRequest({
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
    
    const db = getDb();
    
    const marketSnap = await db.ref(`markets/${marketId}`).once('value');
    const market = marketSnap.val();
    
    if (!market) {
      return res.status(404).json({ error: "Market not found" });
    }
    
    const intelSnap = await db.ref(`regions/${market.region}/intel`)
      .orderByChild('timestamp')
      .limitToLast(10)
      .once('value');
    
    const intel = [];
    intelSnap.forEach(child => intel.push(child.val()));
    
    const result = await runConsistencyCheck(market, intel, ANTHROPIC_API_KEY.value());
    
    return res.json({ ok: true, marketId, ...result });
    
  } catch (error) {
    logger.error("runConsistencyCheck error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get bias configuration
 */
exports.getBiasConfig = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  return res.json({
    ok: true,
    config: BIAS_CONFIG,
    biases: Object.entries(BIAS_CONFIG.biases).map(([id, bias]) => ({
      id,
      ...bias
    }))
  });
});

/**
 * Get drift history
 */
exports.getDriftHistory = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { days = 30 } = req.query;
    const db = getDb();
    
    const cutoff = new Date(Date.now() - parseInt(days) * 24 * 60 * 60 * 1000)
      .toISOString().split('T')[0];
    
    const snap = await db.ref('debiasing/daily_snapshots')
      .orderByKey()
      .startAt(cutoff)
      .once('value');
    
    const history = [];
    snap.forEach(child => {
      history.push({
        date: child.key,
        ...child.val()
      });
    });
    
    return res.json({ ok: true, history });
    
  } catch (error) {
    logger.error("getDriftHistory error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// MODULE EXPORTS
// ============================================================

module.exports = {
  // Scheduled
  monitorDriftDaily: exports.monitorDriftDaily,
  
  // HTTP endpoints
  getDebiasedAssessment: exports.getDebiasedAssessment,
  applyCorrections: exports.applyCorrections,
  detectDrift: exports.detectDrift,
  runConsistencyCheck: exports.runConsistencyCheck,
  getBiasConfig: exports.getBiasConfig,
  getDriftHistory: exports.getDriftHistory,
  
  // Functions for other modules
  applyAllCorrections,
  correctExtremity,
  correctAnchoring,
  correctRecency,
  generateDebiasedAssessment,
  getStandardizedPrompt,
  BIAS_CONFIG
};