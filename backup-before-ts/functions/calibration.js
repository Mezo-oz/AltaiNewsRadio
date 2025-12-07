/**
 * calibration.js - Calibration Engine for AIE
 * 
 * Tracks prediction calibration:
 * - Reliability curves (are 70% predictions correct 70% of the time?)
 * - Decile bucket analysis
 * - Over/under-confidence detection
 * - Sharpness analysis
 * - Calibration scoring
 */

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { logger } = require("firebase-functions");
const admin = require("firebase-admin");

if (!admin.apps.length) {
  admin.initializeApp();
}

function getDb() {
  return admin.database();
}

function setCorsHeaders(req, res) {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

// ============================================================
// CALIBRATION BUCKETS
// ============================================================

/**
 * Bucket configuration for calibration analysis
 * Each bucket represents a prediction confidence range
 */
const CALIBRATION_BUCKETS = [
  { name: '0-10%', low: 0.00, high: 0.10, midpoint: 0.05 },
  { name: '10-20%', low: 0.10, high: 0.20, midpoint: 0.15 },
  { name: '20-30%', low: 0.20, high: 0.30, midpoint: 0.25 },
  { name: '30-40%', low: 0.30, high: 0.40, midpoint: 0.35 },
  { name: '40-50%', low: 0.40, high: 0.50, midpoint: 0.45 },
  { name: '50-60%', low: 0.50, high: 0.60, midpoint: 0.55 },
  { name: '60-70%', low: 0.60, high: 0.70, midpoint: 0.65 },
  { name: '70-80%', low: 0.70, high: 0.80, midpoint: 0.75 },
  { name: '80-90%', low: 0.80, high: 0.90, midpoint: 0.85 },
  { name: '90-100%', low: 0.90, high: 1.00, midpoint: 0.95 }
];

/**
 * Get bucket for a prediction probability
 */
function getBucket(probability) {
  for (const bucket of CALIBRATION_BUCKETS) {
    if (probability >= bucket.low && probability < bucket.high) {
      return bucket;
    }
  }
  // Handle edge case of exactly 1.0
  return CALIBRATION_BUCKETS[CALIBRATION_BUCKETS.length - 1];
}

// ============================================================
// CALIBRATION TRACKING
// ============================================================

/**
 * Record a prediction for calibration tracking
 * Called when a market resolves
 */
async function recordPredictionForCalibration(marketId, prediction, outcome, metadata = {}) {
  const db = getDb();
  
  const prob = typeof prediction === 'number' ? prediction : parseFloat(prediction);
  const wasYes = outcome === 'YES' || outcome === true || outcome === 1;
  
  // Normalize prediction to YES probability
  const yesProbability = prob > 1 ? prob / 100 : prob;
  
  const bucket = getBucket(yesProbability);
  
  const record = {
    marketId,
    prediction: yesProbability,
    outcome: wasYes ? 1 : 0,
    wasCorrect: (yesProbability >= 0.5) === wasYes,
    bucket: bucket.name,
    timestamp: Date.now(),
    region: metadata.region || 'unknown',
    ...metadata
  };
  
  // Store in calibration history
  await db.ref('calibration/predictions').push(record);
  
  // Update bucket stats
  await db.ref(`calibration/buckets/${bucket.name}`).transaction(stats => {
    stats = stats || {
      name: bucket.name,
      midpoint: bucket.midpoint,
      totalPredictions: 0,
      positiveOutcomes: 0,
      sumPredictions: 0,
      sumSquaredError: 0
    };
    
    stats.totalPredictions++;
    if (wasYes) stats.positiveOutcomes++;
    stats.sumPredictions += yesProbability;
    stats.sumSquaredError += Math.pow(yesProbability - (wasYes ? 1 : 0), 2);
    
    return stats;
  });
  
  // Update overall stats
  await db.ref('calibration/overall').transaction(stats => {
    stats = stats || {
      totalPredictions: 0,
      sumBrierScore: 0,
      sumLogScore: 0,
      correctDirectional: 0
    };
    
    stats.totalPredictions++;
    stats.sumBrierScore += Math.pow(yesProbability - (wasYes ? 1 : 0), 2);
    
    // Log score (avoid log(0))
    const clampedProb = Math.max(0.001, Math.min(0.999, yesProbability));
    if (wasYes) {
      stats.sumLogScore += Math.log(clampedProb);
    } else {
      stats.sumLogScore += Math.log(1 - clampedProb);
    }
    
    if ((yesProbability >= 0.5) === wasYes) {
      stats.correctDirectional++;
    }
    
    return stats;
  });
  
  logger.info(`Calibration recorded: ${marketId} - ${(yesProbability * 100).toFixed(0)}% -> ${wasYes ? 'YES' : 'NO'}`);
  
  return record;
}

// ============================================================
// CALIBRATION ANALYSIS
// ============================================================

/**
 * Calculate full calibration report
 */
async function calculateCalibrationReport(options = {}) {
  const { days = 90, minSamples = 5 } = options;
  const db = getDb();
  
  const cutoff = Date.now() - (days * 24 * 60 * 60 * 1000);
  
  // Get predictions in time range
  const snap = await db.ref('calibration/predictions')
    .orderByChild('timestamp')
    .startAt(cutoff)
    .once('value');
  
  const predictions = [];
  snap.forEach(child => predictions.push(child.val()));
  
  if (predictions.length === 0) {
    return {
      error: 'No predictions in time range',
      days,
      cutoff
    };
  }
  
  // Build bucket analysis
  const bucketAnalysis = {};
  for (const bucket of CALIBRATION_BUCKETS) {
    bucketAnalysis[bucket.name] = {
      name: bucket.name,
      midpoint: bucket.midpoint,
      predictions: [],
      count: 0,
      positiveOutcomes: 0,
      expectedRate: bucket.midpoint,
      actualRate: null,
      calibrationError: null
    };
  }
  
  // Populate buckets
  for (const pred of predictions) {
    const bucket = getBucket(pred.prediction);
    const analysis = bucketAnalysis[bucket.name];
    analysis.predictions.push(pred);
    analysis.count++;
    if (pred.outcome === 1) {
      analysis.positiveOutcomes++;
    }
  }
  
  // Calculate rates and errors
  let totalCalibrationError = 0;
  let bucketsWithData = 0;
  
  for (const bucket of Object.values(bucketAnalysis)) {
    if (bucket.count >= minSamples) {
      bucket.actualRate = bucket.positiveOutcomes / bucket.count;
      bucket.calibrationError = Math.abs(bucket.actualRate - bucket.expectedRate);
      totalCalibrationError += bucket.calibrationError * bucket.count;
      bucketsWithData++;
    }
    // Remove raw predictions from output (too large)
    delete bucket.predictions;
  }
  
  // Calculate overall metrics
  const brierScore = predictions.reduce((sum, p) => 
    sum + Math.pow(p.prediction - p.outcome, 2), 0) / predictions.length;
  
  const correctDirectional = predictions.filter(p => 
    (p.prediction >= 0.5) === (p.outcome === 1)).length;
  
  // Calculate sharpness (how extreme are predictions?)
  const sharpness = predictions.reduce((sum, p) => 
    sum + Math.abs(p.prediction - 0.5), 0) / predictions.length;
  
  // Reliability diagram data points
  const reliabilityDiagram = Object.values(bucketAnalysis)
    .filter(b => b.count >= minSamples)
    .map(b => ({
      x: b.expectedRate,
      y: b.actualRate,
      n: b.count
    }));
  
  // Calibration score (lower is better, 0 = perfect)
  const calibrationScore = predictions.length > 0 
    ? totalCalibrationError / predictions.length 
    : null;
  
  // Confidence analysis
  const overconfident = Object.values(bucketAnalysis)
    .filter(b => b.count >= minSamples && b.actualRate !== null)
    .filter(b => {
      if (b.expectedRate > 0.5) return b.actualRate < b.expectedRate;
      if (b.expectedRate < 0.5) return b.actualRate > b.expectedRate;
      return false;
    });
  
  const underconfident = Object.values(bucketAnalysis)
    .filter(b => b.count >= minSamples && b.actualRate !== null)
    .filter(b => {
      if (b.expectedRate > 0.5) return b.actualRate > b.expectedRate;
      if (b.expectedRate < 0.5) return b.actualRate < b.expectedRate;
      return false;
    });
  
  return {
    period: {
      days,
      start: new Date(cutoff).toISOString(),
      end: new Date().toISOString()
    },
    summary: {
      totalPredictions: predictions.length,
      brierScore: brierScore.toFixed(4),
      calibrationScore: calibrationScore?.toFixed(4),
      sharpness: sharpness.toFixed(4),
      directionalAccuracy: ((correctDirectional / predictions.length) * 100).toFixed(1) + '%',
      bucketsWithData
    },
    diagnosis: {
      overconfidentBuckets: overconfident.map(b => b.name),
      underconfidentBuckets: underconfident.map(b => b.name),
      recommendation: getCalibrationRecommendation(overconfident, underconfident, brierScore)
    },
    buckets: bucketAnalysis,
    reliabilityDiagram
  };
}

/**
 * Generate calibration recommendation
 */
function getCalibrationRecommendation(overconfident, underconfident, brierScore) {
  const issues = [];
  
  if (overconfident.length > underconfident.length) {
    issues.push('Model is overconfident - predictions are too extreme');
  } else if (underconfident.length > overconfident.length) {
    issues.push('Model is underconfident - predictions are too moderate');
  }
  
  if (brierScore > 0.25) {
    issues.push('Brier score is high - consider improving signal sources');
  }
  
  if (issues.length === 0) {
    return 'Calibration is good - predictions match outcomes well';
  }
  
  return issues.join('. ');
}

/**
 * Calculate calibration by region
 */
async function getCalibrationByRegion(options = {}) {
  const { days = 90 } = options;
  const db = getDb();
  
  const cutoff = Date.now() - (days * 24 * 60 * 60 * 1000);
  
  const snap = await db.ref('calibration/predictions')
    .orderByChild('timestamp')
    .startAt(cutoff)
    .once('value');
  
  const byRegion = {};
  
  snap.forEach(child => {
    const pred = child.val();
    const region = pred.region || 'unknown';
    
    if (!byRegion[region]) {
      byRegion[region] = {
        region,
        predictions: 0,
        sumBrier: 0,
        correct: 0
      };
    }
    
    byRegion[region].predictions++;
    byRegion[region].sumBrier += Math.pow(pred.prediction - pred.outcome, 2);
    if ((pred.prediction >= 0.5) === (pred.outcome === 1)) {
      byRegion[region].correct++;
    }
  });
  
  // Calculate final metrics
  for (const region of Object.values(byRegion)) {
    region.brierScore = (region.sumBrier / region.predictions).toFixed(4);
    region.accuracy = ((region.correct / region.predictions) * 100).toFixed(1) + '%';
    delete region.sumBrier;
  }
  
  return Object.values(byRegion).sort((a, b) => parseFloat(a.brierScore) - parseFloat(b.brierScore));
}

/**
 * Detect calibration drift over time
 */
async function detectCalibrationDrift(options = {}) {
  const { windowDays = 7, periods = 8 } = options;
  const db = getDb();
  
  const windows = [];
  const now = Date.now();
  
  for (let i = 0; i < periods; i++) {
    const windowEnd = now - (i * windowDays * 24 * 60 * 60 * 1000);
    const windowStart = windowEnd - (windowDays * 24 * 60 * 60 * 1000);
    
    const snap = await db.ref('calibration/predictions')
      .orderByChild('timestamp')
      .startAt(windowStart)
      .endAt(windowEnd)
      .once('value');
    
    const predictions = [];
    snap.forEach(child => predictions.push(child.val()));
    
    if (predictions.length > 0) {
      const brierScore = predictions.reduce((sum, p) => 
        sum + Math.pow(p.prediction - p.outcome, 2), 0) / predictions.length;
      
      windows.push({
        period: `${i * windowDays}-${(i + 1) * windowDays} days ago`,
        start: new Date(windowStart).toISOString().split('T')[0],
        end: new Date(windowEnd).toISOString().split('T')[0],
        predictions: predictions.length,
        brierScore: brierScore.toFixed(4)
      });
    }
  }
  
  // Detect trend
  const scores = windows.map(w => parseFloat(w.brierScore)).filter(s => !isNaN(s));
  let trend = 'stable';
  
  if (scores.length >= 3) {
    const recent = scores.slice(0, Math.floor(scores.length / 2));
    const older = scores.slice(Math.floor(scores.length / 2));
    const recentAvg = recent.reduce((a, b) => a + b, 0) / recent.length;
    const olderAvg = older.reduce((a, b) => a + b, 0) / older.length;
    
    if (recentAvg > olderAvg + 0.02) trend = 'degrading';
    else if (recentAvg < olderAvg - 0.02) trend = 'improving';
  }
  
  return {
    windowDays,
    periods: windows.reverse(),
    trend,
    alert: trend === 'degrading' ? 'Calibration quality is declining' : null
  };
}

// ============================================================
// SCHEDULED JOBS
// ============================================================

/**
 * Daily calibration check
 */
exports.dailyCalibrationCheck = onSchedule({
  schedule: "0 6 * * *", // 6 AM UTC daily
  timeZone: "UTC",
  memory: "512MiB",
  timeoutSeconds: 120
}, async (event) => {
  logger.info("Running daily calibration check");
  
  try {
    const db = getDb();
    
    // Calculate 30-day report
    const report = await calculateCalibrationReport({ days: 30 });
    
    // Store daily snapshot
    const today = new Date().toISOString().split('T')[0];
    await db.ref(`calibration/daily_snapshots/${today}`).set({
      timestamp: Date.now(),
      brierScore: report.summary?.brierScore,
      calibrationScore: report.summary?.calibrationScore,
      totalPredictions: report.summary?.totalPredictions
    });
    
    // Check for drift
    const drift = await detectCalibrationDrift();
    
    if (drift.trend === 'degrading') {
      // Create alert
      try {
        const alerts = require('./alerts');
        await alerts.createAlert('calibration_drift', 'warning', {
          summary: 'Calibration quality is declining over recent weeks',
          title: 'Calibration Drift Detected',
          brierTrend: drift.periods.map(p => p.brierScore)
        });
      } catch (e) {
        logger.warn('Could not create calibration alert:', e.message);
      }
    }
    
    logger.info(`Daily calibration: Brier=${report.summary?.brierScore}, Trend=${drift.trend}`);
    
  } catch (error) {
    logger.error("Daily calibration check failed:", error);
  }
});

// ============================================================
// HTTP ENDPOINTS
// ============================================================

/**
 * Get full calibration report
 */
exports.getCalibrationReport = onRequest({
  timeoutSeconds: 60,
  memory: "512MiB"
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { days = 90, minSamples = 3 } = req.query;
    
    const report = await calculateCalibrationReport({
      days: parseInt(days),
      minSamples: parseInt(minSamples)
    });
    
    return res.json({
      ok: true,
      report
    });
    
  } catch (error) {
    logger.error("getCalibrationReport error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get calibration by region
 */
exports.getCalibrationByRegion = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { days = 90 } = req.query;
    
    const regions = await getCalibrationByRegion({ days: parseInt(days) });
    
    return res.json({
      ok: true,
      days: parseInt(days),
      regions
    });
    
  } catch (error) {
    logger.error("getCalibrationByRegion error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get calibration drift analysis
 */
exports.getCalibrationDrift = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { windowDays = 7, periods = 8 } = req.query;
    
    const drift = await detectCalibrationDrift({
      windowDays: parseInt(windowDays),
      periods: parseInt(periods)
    });
    
    return res.json({
      ok: true,
      drift
    });
    
  } catch (error) {
    logger.error("getCalibrationDrift error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get reliability diagram data for visualization
 */
exports.getReliabilityDiagram = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { days = 90 } = req.query;
    
    const report = await calculateCalibrationReport({ days: parseInt(days) });
    
    // Format for charting
    const diagramData = {
      perfect: CALIBRATION_BUCKETS.map(b => ({ x: b.midpoint, y: b.midpoint })),
      actual: report.reliabilityDiagram || [],
      bucketStats: Object.values(report.buckets || {}).map(b => ({
        name: b.name,
        expected: b.expectedRate,
        actual: b.actualRate,
        count: b.count,
        error: b.calibrationError
      }))
    };
    
    return res.json({
      ok: true,
      period: report.period,
      summary: report.summary,
      diagram: diagramData
    });
    
  } catch (error) {
    logger.error("getReliabilityDiagram error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Manually record a prediction (for testing/backfill)
 */
exports.recordCalibrationPrediction = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId, prediction, outcome, region } = req.body;
    
    if (!marketId || prediction === undefined || outcome === undefined) {
      return res.status(400).json({ 
        error: "marketId, prediction, and outcome required" 
      });
    }
    
    const record = await recordPredictionForCalibration(
      marketId, 
      prediction, 
      outcome,
      { region }
    );
    
    return res.json({
      ok: true,
      recorded: record
    });
    
  } catch (error) {
    logger.error("recordCalibrationPrediction error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Backfill calibration from existing prediction history
 */
exports.backfillCalibration = onRequest({
  timeoutSeconds: 300,
  memory: "1GiB"
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { limit = 1000 } = req.body;
    const db = getDb();
    
    // Get existing prediction history
    const snap = await db.ref('system/reliability/history')
      .orderByChild('timestamp')
      .limitToLast(parseInt(limit))
      .once('value');
    
    let processed = 0;
    let errors = 0;
    
    const promises = [];
    snap.forEach(child => {
      const history = child.val();
      
      if (history.prediction !== undefined && history.outcome !== undefined) {
        promises.push(
          recordPredictionForCalibration(
            history.marketId || child.key,
            history.prediction,
            history.outcome === 'YES' || history.outcome === true ? 1 : 0,
            { region: history.region, backfilled: true }
          ).then(() => processed++)
           .catch(e => { errors++; })
        );
      }
    });
    
    await Promise.all(promises);
    
    return res.json({
      ok: true,
      message: `Backfilled ${processed} predictions`,
      processed,
      errors
    });
    
  } catch (error) {
    logger.error("backfillCalibration error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// MODULE EXPORTS
// ============================================================

module.exports = {
  // Scheduled
  dailyCalibrationCheck: exports.dailyCalibrationCheck,
  
  // HTTP endpoints
  getCalibrationReport: exports.getCalibrationReport,
  getCalibrationByRegion: exports.getCalibrationByRegion,
  getCalibrationDrift: exports.getCalibrationDrift,
  getReliabilityDiagram: exports.getReliabilityDiagram,
  recordCalibrationPrediction: exports.recordCalibrationPrediction,
  backfillCalibration: exports.backfillCalibration,
  
  // Functions for other modules
  recordPredictionForCalibration,
  calculateCalibrationReport,
  getCalibrationByRegion,
  detectCalibrationDrift,
  getBucket,
  CALIBRATION_BUCKETS
};