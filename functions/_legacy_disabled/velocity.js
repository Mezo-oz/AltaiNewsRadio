/**
 * velocity.js - Temporal Velocity & Momentum Detection for AIE
 * 
 * Tracks rate-of-change signals:
 * - Price velocity (how fast probability is changing)
 * - Momentum indicators
 * - Acceleration detection (trend intensifying)
 * - OSINT sentiment velocity
 * - Anomaly detection for sudden shifts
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
// VELOCITY CONFIGURATION
// ============================================================

const VELOCITY_CONFIG = {
  // Time windows for velocity calculation (in hours)
  windows: {
    short: 6,
    medium: 24,
    long: 72
  },
  
  // Thresholds for alerts
  thresholds: {
    rapidChange: 0.10,      // 10% change triggers rapid change alert
    extremeChange: 0.20,    // 20% change triggers extreme alert
    acceleration: 0.05,     // 5% increase in velocity = acceleration
    volumeSpike: 3.0        // 3x normal volume = spike
  },
  
  // Momentum calculation settings
  momentum: {
    lookback: 24,           // Hours to look back for momentum
    smoothingFactor: 0.3    // EMA smoothing
  }
};

// ============================================================
// VELOCITY CALCULATIONS
// ============================================================

/**
 * Calculate velocity (rate of change) for a market
 */
function calculateVelocity(priceHistory, windowHours) {
  if (!priceHistory || priceHistory.length < 2) {
    return null;
  }
  
  const now = Date.now();
  const windowMs = windowHours * 60 * 60 * 1000;
  const cutoff = now - windowMs;
  
  // Get points within window
  const inWindow = priceHistory.filter(p => p.timestamp >= cutoff);
  
  if (inWindow.length < 2) {
    return null;
  }
  
  // Sort by timestamp
  inWindow.sort((a, b) => a.timestamp - b.timestamp);
  
  const first = inWindow[0];
  const last = inWindow[inWindow.length - 1];
  
  const priceChange = last.probability - first.probability;
  const timeSpan = (last.timestamp - first.timestamp) / (60 * 60 * 1000); // Hours
  
  if (timeSpan === 0) return null;
  
  const velocityPerHour = priceChange / timeSpan;
  
  return {
    change: priceChange,
    startPrice: first.probability,
    endPrice: last.probability,
    timeSpanHours: timeSpan,
    velocityPerHour,
    velocityPer24h: velocityPerHour * 24,
    dataPoints: inWindow.length
  };
}

/**
 * Calculate momentum (trend strength and direction)
 */
function calculateMomentum(priceHistory, lookbackHours = 24) {
  if (!priceHistory || priceHistory.length < 3) {
    return null;
  }
  
  const now = Date.now();
  const cutoff = now - (lookbackHours * 60 * 60 * 1000);
  
  const inWindow = priceHistory
    .filter(p => p.timestamp >= cutoff)
    .sort((a, b) => a.timestamp - b.timestamp);
  
  if (inWindow.length < 3) return null;
  
  // Calculate changes between consecutive points
  const changes = [];
  for (let i = 1; i < inWindow.length; i++) {
    changes.push(inWindow[i].probability - inWindow[i-1].probability);
  }
  
  // Momentum = sum of changes weighted by recency
  let weightedSum = 0;
  let weightSum = 0;
  
  for (let i = 0; i < changes.length; i++) {
    const weight = (i + 1) / changes.length; // More recent = higher weight
    weightedSum += changes[i] * weight;
    weightSum += weight;
  }
  
  const momentum = weightedSum / weightSum;
  
  // Trend consistency (how consistent is the direction?)
  const positiveChanges = changes.filter(c => c > 0).length;
  const negativeChanges = changes.filter(c => c < 0).length;
  const consistency = Math.abs(positiveChanges - negativeChanges) / changes.length;
  
  // Trend direction
  let direction = 'neutral';
  if (momentum > 0.005) direction = 'bullish';
  else if (momentum < -0.005) direction = 'bearish';
  
  return {
    momentum,
    direction,
    consistency,
    positiveChanges,
    negativeChanges,
    totalChanges: changes.length,
    strength: Math.abs(momentum) * consistency
  };
}

/**
 * Calculate acceleration (is velocity increasing?)
 */
function calculateAcceleration(priceHistory) {
  // Compare short-term velocity to medium-term velocity
  const shortVelocity = calculateVelocity(priceHistory, VELOCITY_CONFIG.windows.short);
  const mediumVelocity = calculateVelocity(priceHistory, VELOCITY_CONFIG.windows.medium);
  
  if (!shortVelocity || !mediumVelocity) {
    return null;
  }
  
  const acceleration = shortVelocity.velocityPerHour - mediumVelocity.velocityPerHour;
  
  let status = 'stable';
  if (acceleration > VELOCITY_CONFIG.thresholds.acceleration) {
    status = 'accelerating';
  } else if (acceleration < -VELOCITY_CONFIG.thresholds.acceleration) {
    status = 'decelerating';
  }
  
  return {
    acceleration,
    shortTermVelocity: shortVelocity.velocityPerHour,
    mediumTermVelocity: mediumVelocity.velocityPerHour,
    status,
    isAccelerating: status === 'accelerating',
    isDecelerating: status === 'decelerating'
  };
}

/**
 * Detect anomalies in price movement
 */
function detectAnomalies(priceHistory, recentHours = 6) {
  if (!priceHistory || priceHistory.length < 10) {
    return { anomalies: [], hasAnomaly: false };
  }
  
  const sorted = [...priceHistory].sort((a, b) => a.timestamp - b.timestamp);
  
  // Calculate historical volatility
  const changes = [];
  for (let i = 1; i < sorted.length; i++) {
    changes.push(Math.abs(sorted[i].probability - sorted[i-1].probability));
  }
  
  const avgChange = changes.reduce((a, b) => a + b, 0) / changes.length;
  const stdDev = Math.sqrt(
    changes.reduce((sum, c) => sum + Math.pow(c - avgChange, 2), 0) / changes.length
  );
  
  // Check recent points for anomalies
  const now = Date.now();
  const cutoff = now - (recentHours * 60 * 60 * 1000);
  
  const anomalies = [];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].timestamp < cutoff) continue;
    
    const change = Math.abs(sorted[i].probability - sorted[i-1].probability);
    const zScore = (change - avgChange) / stdDev;
    
    if (zScore > 2.5) { // 2.5 standard deviations
      anomalies.push({
        timestamp: sorted[i].timestamp,
        change: sorted[i].probability - sorted[i-1].probability,
        zScore,
        severity: zScore > 3.5 ? 'extreme' : 'significant'
      });
    }
  }
  
  return {
    anomalies,
    hasAnomaly: anomalies.length > 0,
    historicalVolatility: avgChange,
    stdDev
  };
}

/**
 * Full velocity analysis for a market
 */
async function analyzeMarketVelocity(marketId) {
  const db = getDb();
  
  const snap = await db.ref(`markets/${marketId}`).once('value');
  const market = snap.val();
  
  if (!market) {
    return { error: 'Market not found' };
  }
  
  const priceHistory = market.priceHistory || [];
  
  // Calculate all metrics
  const shortVelocity = calculateVelocity(priceHistory, VELOCITY_CONFIG.windows.short);
  const mediumVelocity = calculateVelocity(priceHistory, VELOCITY_CONFIG.windows.medium);
  const longVelocity = calculateVelocity(priceHistory, VELOCITY_CONFIG.windows.long);
  const momentum = calculateMomentum(priceHistory);
  const acceleration = calculateAcceleration(priceHistory);
  const anomalies = detectAnomalies(priceHistory);
  
  // Determine alerts
  const alerts = [];
  
  if (shortVelocity && Math.abs(shortVelocity.change) >= VELOCITY_CONFIG.thresholds.extremeChange) {
    alerts.push({
      type: 'extreme_change',
      severity: 'critical',
      message: `Extreme ${shortVelocity.change > 0 ? 'increase' : 'decrease'} of ${(Math.abs(shortVelocity.change) * 100).toFixed(1)}% in ${VELOCITY_CONFIG.windows.short}h`
    });
  } else if (shortVelocity && Math.abs(shortVelocity.change) >= VELOCITY_CONFIG.thresholds.rapidChange) {
    alerts.push({
      type: 'rapid_change',
      severity: 'warning',
      message: `Rapid ${shortVelocity.change > 0 ? 'increase' : 'decrease'} of ${(Math.abs(shortVelocity.change) * 100).toFixed(1)}% in ${VELOCITY_CONFIG.windows.short}h`
    });
  }
  
  if (acceleration && acceleration.isAccelerating) {
    alerts.push({
      type: 'acceleration',
      severity: 'info',
      message: 'Price movement is accelerating'
    });
  }
  
  if (anomalies.hasAnomaly) {
    alerts.push({
      type: 'anomaly',
      severity: anomalies.anomalies[0].severity === 'extreme' ? 'critical' : 'warning',
      message: `Anomalous price movement detected (${anomalies.anomalies.length} events)`
    });
  }
  
  return {
    marketId,
    question: market.question,
    currentPrice: market.probability || market.aieProbability,
    velocity: {
      short: shortVelocity,
      medium: mediumVelocity,
      long: longVelocity
    },
    momentum,
    acceleration,
    anomalies,
    alerts,
    summary: generateVelocitySummary(shortVelocity, momentum, acceleration)
  };
}

/**
 * Generate human-readable summary
 */
function generateVelocitySummary(velocity, momentum, acceleration) {
  const parts = [];
  
  if (velocity && velocity.change !== 0) {
    const direction = velocity.change > 0 ? 'up' : 'down';
    const magnitude = Math.abs(velocity.change * 100).toFixed(1);
    parts.push(`Price ${direction} ${magnitude}% over ${velocity.timeSpanHours.toFixed(1)}h`);
  }
  
  if (momentum) {
    parts.push(`Trend: ${momentum.direction} (${(momentum.consistency * 100).toFixed(0)}% consistent)`);
  }
  
  if (acceleration) {
    if (acceleration.status !== 'stable') {
      parts.push(`Movement is ${acceleration.status}`);
    }
  }
  
  return parts.length > 0 ? parts.join('. ') : 'Stable, no significant movement';
}

// ============================================================
// OSINT VELOCITY
// ============================================================

/**
 * Calculate OSINT/Intel velocity (how fast is intel coming in?)
 */
async function calculateIntelVelocity(region, windowHours = 24) {
  const db = getDb();
  
  const now = Date.now();
  const cutoff = now - (windowHours * 60 * 60 * 1000);
  const halfCutoff = now - (windowHours * 60 * 60 * 1000 / 2);
  
  // Get intel in window
  const snap = await db.ref(`regions/${region}/intel`)
    .orderByChild('timestamp')
    .startAt(cutoff)
    .once('value');
  
  const intel = [];
  snap.forEach(child => intel.push(child.val()));
  
  const firstHalf = intel.filter(i => i.timestamp < halfCutoff);
  const secondHalf = intel.filter(i => i.timestamp >= halfCutoff);
  
  // Calculate velocity
  const intelPerHour = intel.length / windowHours;
  const firstHalfRate = firstHalf.length / (windowHours / 2);
  const secondHalfRate = secondHalf.length / (windowHours / 2);
  
  // Sentiment analysis
  const sentimentScores = intel.map(i => i.signal?.direction || 0);
  const avgSentiment = sentimentScores.length > 0 
    ? sentimentScores.reduce((a, b) => a + b, 0) / sentimentScores.length 
    : 0;
  
  // Recent vs older sentiment
  const recentSentiment = secondHalf.length > 0
    ? secondHalf.map(i => i.signal?.direction || 0).reduce((a, b) => a + b, 0) / secondHalf.length
    : 0;
  const olderSentiment = firstHalf.length > 0
    ? firstHalf.map(i => i.signal?.direction || 0).reduce((a, b) => a + b, 0) / firstHalf.length
    : 0;
  
  return {
    region,
    windowHours,
    totalIntel: intel.length,
    intelPerHour,
    velocity: {
      firstHalf: firstHalfRate,
      secondHalf: secondHalfRate,
      acceleration: secondHalfRate - firstHalfRate
    },
    sentiment: {
      average: avgSentiment,
      recent: recentSentiment,
      trend: recentSentiment - olderSentiment
    },
    isAccelerating: secondHalfRate > firstHalfRate * 1.5,
    isSurging: secondHalfRate > firstHalfRate * 2.0
  };
}

// ============================================================
// VELOCITY TRACKING & STORAGE
// ============================================================

/**
 * Store velocity snapshot for a market
 */
async function storeVelocitySnapshot(marketId, analysis) {
  const db = getDb();
  
  const snapshot = {
    timestamp: Date.now(),
    velocity: analysis.velocity?.short?.velocityPerHour || 0,
    momentum: analysis.momentum?.momentum || 0,
    acceleration: analysis.acceleration?.acceleration || 0,
    hasAlerts: analysis.alerts?.length > 0
  };
  
  await db.ref(`velocity/markets/${marketId}/snapshots`).push(snapshot);
  
  // Keep only last 168 snapshots (1 week of hourly)
  const snapshotsSnap = await db.ref(`velocity/markets/${marketId}/snapshots`)
    .orderByChild('timestamp')
    .once('value');
  
  const snapshots = [];
  snapshotsSnap.forEach(child => snapshots.push({ key: child.key, ...child.val() }));
  
  if (snapshots.length > 168) {
    const toDelete = snapshots.slice(0, snapshots.length - 168);
    for (const s of toDelete) {
      await db.ref(`velocity/markets/${marketId}/snapshots/${s.key}`).remove();
    }
  }
  
  return snapshot;
}

/**
 * Get velocity history for a market
 */
async function getVelocityHistory(marketId, hours = 24) {
  const db = getDb();
  const cutoff = Date.now() - (hours * 60 * 60 * 1000);
  
  const snap = await db.ref(`velocity/markets/${marketId}/snapshots`)
    .orderByChild('timestamp')
    .startAt(cutoff)
    .once('value');
  
  const history = [];
  snap.forEach(child => history.push(child.val()));
  
  return history.sort((a, b) => a.timestamp - b.timestamp);
}

// ============================================================
// SCHEDULED JOBS
// ============================================================

/**
 * Hourly velocity scan across all markets
 */
exports.scanVelocityHourly = onSchedule({
  schedule: "15 * * * *", // 15 minutes past each hour
  timeZone: "UTC",
  memory: "1GiB",
  timeoutSeconds: 300
}, async (event) => {
  logger.info("Running hourly velocity scan");
  
  try {
    const db = getDb();
    
    const marketsSnap = await db.ref('markets').once('value');
    
    let scanned = 0;
    let alerts = 0;
    
    const velocityAlerts = [];
    
    for (const child of Object.entries(marketsSnap.val() || {})) {
      const [marketId, market] = child;
      
      if (!market.active) continue;
      
      try {
        const analysis = await analyzeMarketVelocity(marketId);
        
        if (analysis.alerts && analysis.alerts.length > 0) {
          alerts += analysis.alerts.length;
          
          for (const alert of analysis.alerts) {
            if (alert.severity === 'critical' || alert.severity === 'warning') {
              velocityAlerts.push({
                marketId,
                question: market.question,
                ...alert
              });
            }
          }
        }
        
        // Store snapshot
        await storeVelocitySnapshot(marketId, analysis);
        scanned++;
        
      } catch (e) {
        logger.warn(`Velocity scan failed for ${marketId}:`, e.message);
      }
    }
    
    // Create alerts if any
    if (velocityAlerts.length > 0) {
      try {
        const alertsModule = require('./alerts');
        for (const va of velocityAlerts.slice(0, 10)) { // Max 10 alerts
          await alertsModule.createAlert('velocity', va.severity, {
            marketId: va.marketId,
            title: `Velocity Alert: ${va.type}`,
            summary: va.message,
            question: va.question
          });
        }
      } catch (e) {
        logger.warn('Could not create velocity alerts:', e.message);
      }
    }
    
    // Store scan summary
    await db.ref('velocity/scans').push({
      timestamp: Date.now(),
      marketsScanned: scanned,
      alertsGenerated: alerts
    });
    
    logger.info(`Velocity scan complete: ${scanned} markets, ${alerts} alerts`);
    
  } catch (error) {
    logger.error("Velocity scan failed:", error);
  }
});

/**
 * Hourly OSINT velocity check
 */
exports.scanIntelVelocityHourly = onSchedule({
  schedule: "45 * * * *", // 45 minutes past each hour
  timeZone: "UTC",
  memory: "512MiB",
  timeoutSeconds: 120
}, async (event) => {
  logger.info("Running intel velocity scan");
  
  try {
    const db = getDb();
    
    const regions = ['ukraine', 'russia', 'china', 'taiwan', 'iran', 'israel', 'middle-east', 'europe', 'asia'];
    
    const results = [];
    
    for (const region of regions) {
      const velocity = await calculateIntelVelocity(region, 24);
      results.push(velocity);
      
      // Store snapshot
      await db.ref(`velocity/intel/${region}/snapshots`).push({
        timestamp: Date.now(),
        intelPerHour: velocity.intelPerHour,
        sentiment: velocity.sentiment.average,
        isAccelerating: velocity.isAccelerating
      });
      
      // Alert on surge
      if (velocity.isSurging) {
        try {
          const alertsModule = require('./alerts');
          await alertsModule.createAlert('intel_surge', 'warning', {
            region,
            title: `Intel Surge: ${region}`,
            summary: `Intel volume doubled in ${region} (${velocity.velocity.secondHalf.toFixed(1)}/hr vs ${velocity.velocity.firstHalf.toFixed(1)}/hr)`
          });
        } catch (e) {
          logger.warn('Could not create intel surge alert:', e.message);
        }
      }
    }
    
    logger.info(`Intel velocity scan complete: ${regions.length} regions`);
    
  } catch (error) {
    logger.error("Intel velocity scan failed:", error);
  }
});

// ============================================================
// HTTP ENDPOINTS
// ============================================================

/**
 * Get velocity analysis for a market
 */
exports.getMarketVelocity = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId } = req.query;
    
    if (!marketId) {
      return res.status(400).json({ error: "marketId required" });
    }
    
    const analysis = await analyzeMarketVelocity(marketId);
    return res.json({ ok: true, ...analysis });
    
  } catch (error) {
    logger.error("getMarketVelocity error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get velocity for all markets (sorted by movement)
 */
exports.getVelocityRankings = onRequest({
  timeoutSeconds: 120,
  memory: "512MiB"
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { limit = 20, region } = req.query;
    const db = getDb();
    
    let query = db.ref('markets');
    if (region) {
      query = query.orderByChild('region').equalTo(region);
    }
    
    const marketsSnap = await query.once('value');
    
    const rankings = [];
    
    for (const [marketId, market] of Object.entries(marketsSnap.val() || {})) {
      if (!market.active) continue;
      
      const priceHistory = market.priceHistory || [];
      const velocity = calculateVelocity(priceHistory, VELOCITY_CONFIG.windows.short);
      
      if (velocity) {
        rankings.push({
          marketId,
          question: market.question,
          region: market.region,
          currentPrice: market.probability,
          velocity: velocity.velocityPerHour,
          change: velocity.change,
          changePercent: (velocity.change * 100).toFixed(1) + '%'
        });
      }
    }
    
    // Sort by absolute velocity
    rankings.sort((a, b) => Math.abs(b.velocity) - Math.abs(a.velocity));
    
    return res.json({
      ok: true,
      rankings: rankings.slice(0, parseInt(limit)),
      totalMarkets: rankings.length
    });
    
  } catch (error) {
    logger.error("getVelocityRankings error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get intel velocity for a region
 */
exports.getIntelVelocity = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { region, hours = 24 } = req.query;
    
    if (!region) {
      return res.status(400).json({ error: "region required" });
    }
    
    const velocity = await calculateIntelVelocity(region, parseInt(hours));
    return res.json({ ok: true, ...velocity });
    
  } catch (error) {
    logger.error("getIntelVelocity error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get velocity history for a market
 */
exports.getVelocityHistory = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { marketId, hours = 24 } = req.query;
    
    if (!marketId) {
      return res.status(400).json({ error: "marketId required" });
    }
    
    const history = await getVelocityHistory(marketId, parseInt(hours));
    return res.json({ ok: true, marketId, history });
    
  } catch (error) {
    logger.error("getVelocityHistory error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get system-wide velocity summary
 */
exports.getVelocitySummary = onRequest({
  timeoutSeconds: 60,
  memory: "512MiB"
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const db = getDb();
    
    // Get recent scans
    const scansSnap = await db.ref('velocity/scans')
      .orderByChild('timestamp')
      .limitToLast(24)
      .once('value');
    
    const scans = [];
    scansSnap.forEach(child => scans.push(child.val()));
    
    // Get markets with highest velocity
    const marketsSnap = await db.ref('markets').once('value');
    const topMovers = [];
    
    for (const [marketId, market] of Object.entries(marketsSnap.val() || {})) {
      if (!market.active) continue;
      
      const velocity = calculateVelocity(market.priceHistory || [], 6);
      if (velocity && Math.abs(velocity.change) >= 0.05) {
        topMovers.push({
          marketId,
          question: market.question,
          change: velocity.change,
          velocity: velocity.velocityPerHour
        });
      }
    }
    
    topMovers.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
    
    // Get intel velocity by region
    const regions = ['ukraine', 'russia', 'china', 'iran', 'israel'];
    const intelVelocity = {};
    
    for (const region of regions) {
      const v = await calculateIntelVelocity(region, 24);
      intelVelocity[region] = {
        intelPerHour: v.intelPerHour,
        sentiment: v.sentiment.average,
        isAccelerating: v.isAccelerating
      };
    }
    
    return res.json({
      ok: true,
      summary: {
        recentScans: scans.length,
        avgAlerts: scans.length > 0 
          ? (scans.reduce((sum, s) => sum + s.alertsGenerated, 0) / scans.length).toFixed(1)
          : 0
      },
      topMovers: topMovers.slice(0, 10),
      intelVelocity
    });
    
  } catch (error) {
    logger.error("getVelocitySummary error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Detect anomalies across all markets
 */
exports.detectAnomalies = onRequest({
  timeoutSeconds: 120,
  memory: "512MiB"
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { hours = 6 } = req.query;
    const db = getDb();
    
    const marketsSnap = await db.ref('markets').once('value');
    const anomalies = [];
    
    for (const [marketId, market] of Object.entries(marketsSnap.val() || {})) {
      if (!market.active) continue;
      
      const detected = detectAnomalies(market.priceHistory || [], parseInt(hours));
      
      if (detected.hasAnomaly) {
        anomalies.push({
          marketId,
          question: market.question,
          region: market.region,
          ...detected
        });
      }
    }
    
    return res.json({
      ok: true,
      hours: parseInt(hours),
      anomaliesFound: anomalies.length,
      anomalies
    });
    
  } catch (error) {
    logger.error("detectAnomalies error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// MODULE EXPORTS
// ============================================================

module.exports = {
  // Scheduled
  scanVelocityHourly: exports.scanVelocityHourly,
  scanIntelVelocityHourly: exports.scanIntelVelocityHourly,
  
  // HTTP endpoints
  getMarketVelocity: exports.getMarketVelocity,
  getVelocityRankings: exports.getVelocityRankings,
  getIntelVelocity: exports.getIntelVelocity,
  getVelocityHistory: exports.getVelocityHistory,
  getVelocitySummary: exports.getVelocitySummary,
  detectAnomalies: exports.detectAnomalies,
  
  // Functions for other modules
  calculateVelocity,
  calculateMomentum,
  calculateAcceleration,
  analyzeMarketVelocity,
  calculateIntelVelocity,
  VELOCITY_CONFIG
};