/**
 * HEALTH MONITORING MODULE
 * System health, heartbeats, pipeline inspector
 */

const { onRequest } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions");
const { getDb, setCorsHeaders, recordIngestionSuccess, recordIngestionError, cachedGet } = require('./utils');

// ============================================================
// DATA SOURCE DEFINITIONS
// ============================================================

const DATA_SOURCES = {
  osint_isw: { name: 'ISW', type: 'osint', expectedFrequency: 24, regions: ['ukraine'] },
  osint_rybar: { name: 'Rybar', type: 'osint', expectedFrequency: 12, regions: ['ukraine'] },
  osint_deepstate: { name: 'DeepState', type: 'osint', expectedFrequency: 24, regions: ['ukraine'] },
  osint_reuters: { name: 'Reuters', type: 'osint', expectedFrequency: 6, regions: ['all'] },
  osint_bbc: { name: 'BBC', type: 'osint', expectedFrequency: 12, regions: ['all'] },
  osint_aljazeera: { name: 'Al Jazeera', type: 'osint', expectedFrequency: 12, regions: ['gaza', 'israel', 'iran'] },
  polymarket_gamma: { name: 'Polymarket Gamma API', type: 'market', expectedFrequency: 1, regions: ['all'] },
  rss_generic: { name: 'RSS Feeds', type: 'rss', expectedFrequency: 4, regions: ['all'] },
  manual_url: { name: 'Manual URL Ingestion', type: 'manual', expectedFrequency: 168, regions: ['all'] }
};

// ============================================================
// INGESTION HEALTH
// ============================================================

async function getIngestionHealth() {
  const db = getDb();
  const now = Date.now();
  const today = new Date().toISOString().split('T')[0];
  const yesterday = new Date(now - 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  
  const healthStatus = [];
  
  for (const [sourceId, sourceDef] of Object.entries(DATA_SOURCES)) {
    const snap = await db.ref(`ingestionStatus/${sourceId}`).once('value');
    const status = snap.val() || {};
    
    const countsSnap = await db.ref(`ingestionStatus/${sourceId}/dailyCounts`).once('value');
    const dailyCounts = countsSnap.val() || {};
    
    const errorsSnap = await db.ref(`ingestionStatus/${sourceId}/errorCounts`).once('value');
    const errorCounts = errorsSnap.val() || {};
    
    const todayCount = dailyCounts[today] || 0;
    const yesterdayCount = dailyCounts[yesterday] || 0;
    
    let weekTotal = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(now - i * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      weekTotal += dailyCounts[d] || 0;
    }
    const weekAvg = Math.round(weekTotal / 7 * 10) / 10;
    
    const errorsToday = errorCounts[today] || 0;
    const errorsYesterday = errorCounts[yesterday] || 0;
    const errors24h = errorsToday + (new Date().getHours() < 12 ? errorsYesterday : 0);
    
    const hoursSinceSuccess = status.lastSuccessAt 
      ? Math.round((now - status.lastSuccessAt) / (1000 * 60 * 60) * 10) / 10
      : null;
    
    let health = 'unknown';
    let healthReason = 'No data yet';
    
    if (status.lastSuccessAt) {
      const expectedHours = sourceDef.expectedFrequency;
      
      if (hoursSinceSuccess <= expectedHours) {
        health = 'healthy';
        healthReason = 'Within expected frequency';
      } else if (hoursSinceSuccess <= expectedHours * 2) {
        health = 'degraded';
        healthReason = `${hoursSinceSuccess}h since last success (expected every ${expectedHours}h)`;
      } else {
        health = 'critical';
        healthReason = `${hoursSinceSuccess}h since last success (expected every ${expectedHours}h)`;
      }
      
      if (errors24h > 5) {
        health = 'degraded';
        healthReason = `High error rate: ${errors24h} errors in 24h`;
      }
      
      if (todayCount === 0 && yesterdayCount === 0 && sourceDef.expectedFrequency < 48) {
        health = 'critical';
        healthReason = 'No packets in 48h';
      }
    }
    
    healthStatus.push({
      sourceId,
      name: sourceDef.name,
      type: sourceDef.type,
      regions: sourceDef.regions,
      expectedFrequency: sourceDef.expectedFrequency,
      health,
      healthReason,
      lastSuccessAt: status.lastSuccessAt || null,
      hoursSinceSuccess,
      lastErrorAt: status.lastErrorAt || null,
      lastErrorMessage: status.lastErrorMessage || null,
      packetsToday: todayCount,
      packetsYesterday: yesterdayCount,
      packetsWeek: weekTotal,
      packetsWeekAvg: weekAvg,
      errors24h
    });
  }
  
  const healthOrder = { critical: 0, degraded: 1, unknown: 2, healthy: 3 };
  healthStatus.sort((a, b) => (healthOrder[a.health] || 2) - (healthOrder[b.health] || 2));
  
  return healthStatus;
}

// ============================================================
// SYSTEM HEALTH SUMMARY
// ============================================================

async function getSystemHealthSummary() {
  const db = getDb();
  const now = Date.now();
  
  const ingestionHealth = await getIngestionHealth();
  
  const criticalSources = ingestionHealth.filter(s => s.health === 'critical').length;
  const degradedSources = ingestionHealth.filter(s => s.health === 'degraded').length;
  const healthySources = ingestionHealth.filter(s => s.health === 'healthy').length;
  
  const regionStats = {};
  const regions = ['ukraine', 'gaza', 'israel', 'iran', 'china', 'syria'];
  
  for (const region of regions) {
    try {
      const osintSnap = await db.ref(`osint_packets/${region}/packets`).once('value');
      const osintCount = osintSnap.numChildren();
      
      const recentOsintSnap = await db.ref(`osint_packets/${region}/packets`)
        .orderByChild('timestamp')
        .startAt(now - 24 * 60 * 60 * 1000)
        .once('value');
      const recentOsint = recentOsintSnap.numChildren();
      
      const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
      const marketCount = marketsSnap.numChildren();
      
      const markets = marketsSnap.val() || {};
      const assessedCount = Object.values(markets).filter(m => m.assessment).length;
      
      const indSnap = await db.ref(`indicators/${region}/_auto`).once('value');
      const indicatorCount = indSnap.numChildren();
      
      regionStats[region] = {
        osintTotal: osintCount,
        osintLast24h: recentOsint,
        markets: marketCount,
        marketsAssessed: assessedCount,
        assessmentCoverage: marketCount > 0 ? Math.round((assessedCount / marketCount) * 100) : 0,
        indicators: indicatorCount
      };
    } catch (e) {
      regionStats[region] = { error: e.message };
    }
  }
  
  // Simplified snapshot counting
  let totalSnapshots = 0;
  let recentSnapshots = 0;
  
  try {
    const ukSnap = await db.ref('predictionSnapshots/ukraine').once('value');
    const ukData = ukSnap.val() || {};
    for (const market of Object.values(ukData)) {
      for (const [key, snapshot] of Object.entries(market || {})) {
        if (key !== 'latest') {
          totalSnapshots++;
          if (snapshot.timestamp && snapshot.timestamp > now - 24 * 60 * 60 * 1000) {
            recentSnapshots++;
          }
        }
      }
    }
    totalSnapshots *= 3;
    recentSnapshots *= 3;
  } catch (e) {
    logger.warn('Error counting snapshots:', e.message);
  }
  
  let overallHealth = 'healthy';
  let overallReason = 'All systems operational';
  
  if (criticalSources > 0) {
    overallHealth = 'critical';
    overallReason = `${criticalSources} data source(s) critical`;
  } else if (degradedSources > 2) {
    overallHealth = 'degraded';
    overallReason = `${degradedSources} data source(s) degraded`;
  } else if (recentSnapshots === 0) {
    overallHealth = 'degraded';
    overallReason = 'No forecasts in last 24h';
  }
  
  return {
    timestamp: now,
    overallHealth,
    overallReason,
    sources: {
      total: ingestionHealth.length,
      healthy: healthySources,
      degraded: degradedSources,
      critical: criticalSources
    },
    forecasts: {
      total: totalSnapshots,
      last24h: recentSnapshots
    },
    regions: regionStats,
    ingestionHealth
  };
}

// ============================================================
// PIPELINE AUDIT
// ============================================================

async function getPipelineAuditData(region, marketSlug, timestamp = null) {
  const db = getDb();
  
  let snapshot;
  if (timestamp) {
    const snap = await db.ref(`predictionSnapshots/${region}/${marketSlug}/${timestamp}`).once('value');
    snapshot = snap.val();
  } else {
    const snap = await db.ref(`predictionSnapshots/${region}/${marketSlug}/latest`).once('value');
    snapshot = snap.val();
  }
  
  if (!snapshot) {
    return { error: 'Snapshot not found' };
  }
  
  const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketSlug}`).once('value');
  const currentMarket = marketSnap.val();
  
  return {
    region,
    marketSlug,
    snapshotTimestamp: snapshot.timestamp,
    assessedAt: snapshot.assessedAt,
    inputs: {
      market: {
        question: snapshot.marketState?.question || currentMarket?.question,
        polymarketPrice: snapshot.marketState?.polymarketPrice || snapshot.polymarketBaseline,
        volume: snapshot.marketState?.volume,
        endDate: snapshot.marketState?.endDate
      },
      osint: {
        count: snapshot.osintCount || snapshot.osintUsed?.length || 0,
        cutoffTime: snapshot.osintCutoffTime,
        packets: (snapshot.osintUsed || []).slice(0, 10).map(p => ({
          source: p.source,
          headline: p.headline?.substring(0, 100),
          timestamp: p.timestamp,
          reliability: p.reliability
        }))
      },
      indicators: {
        count: snapshot.indicatorCount || snapshot.indicatorsUsed?.length || 0,
        breakdown: snapshot.indicatorBreakdown || [],
        summary: snapshot.indicatorSummary
      }
    },
    intermediate: {
      mathProbability: snapshot.mathProbability,
      mathBreakdown: snapshot.mathBreakdown,
      llmReasoning: snapshot.reasoning,
      keyFactors: snapshot.keyFactors,
      scenarioAnalysis: snapshot.scenarioAnalysis,
      redTeam: snapshot.redTeam
    },
    output: {
      rawProbability: snapshot.uncalibratedProbability || snapshot.finalProbability,
      calibratedProbability: snapshot.probability || snapshot.finalProbability,
      calibration: snapshot.calibration,
      confidence: snapshot.confidence,
      uncertainty: snapshot.uncertainty,
      confidenceInterval: snapshot.confidenceInterval,
      regime: snapshot.regime,
      divergence: snapshot.divergence,
      divergenceDirection: snapshot.divergenceDirection
    },
    dataQuality: snapshot.dataQuality || {},
    versioning: {
      model: snapshot.model,
      version: snapshot.version,
      assessmentMode: snapshot.assessmentMode
    },
    resolution: snapshot.resolution ? {
      outcome: snapshot.resolution,
      resolvedAt: snapshot.resolvedAt,
      brierScore: snapshot.brierScore,
      wasCorrect: snapshot.wasCorrect
    } : null
  };
}

// ============================================================
// HTTP ENDPOINTS
// ============================================================

exports.getSystemHealth = onRequest({
  timeoutSeconds: 60,
  memory: '512MiB',
  minInstances: 1
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    // Cache health summary for 30 seconds
    const summary = await cachedGet(
      'system:health',
      () => getSystemHealthSummary(),
      30
    );
    res.json({ ok: true, ...summary });
  } catch (error) {
    logger.error('System health error:', error);
    res.status(500).json({ error: error.message, stack: error.stack });
  }
});

exports.getPipelineAudit = onRequest({
  timeoutSeconds: 30,
  memory: '512MiB'
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const region = req.query.region;
  const marketSlug = req.query.marketSlug;
  const timestamp = req.query.timestamp || null;
  
  if (!region || !marketSlug) {
    return res.status(400).json({ error: 'Missing region or marketSlug' });
  }
  
  try {
    const audit = await getPipelineAuditData(region, marketSlug, timestamp);
    
    if (audit.error) {
      return res.status(404).json({ ok: false, error: audit.error });
    }
    
    res.json({ ok: true, audit });
  } catch (error) {
    logger.error('Pipeline audit error:', error);
    res.status(500).json({ error: error.message });
  }
});

exports.recordHeartbeat = onRequest({
  timeoutSeconds: 10,
  memory: '128MiB'
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  const sourceId = req.query.sourceId || req.body?.sourceId;
  const packetCount = parseInt(req.query.packetCount || req.body?.packetCount || '1');
  const isError = req.query.error === 'true' || req.body?.error === true;
  
  if (!sourceId) {
    return res.status(400).json({ error: 'Missing sourceId' });
  }
  
  try {
    if (isError) {
      await recordIngestionError(sourceId, { message: req.body?.errorMessage || 'Manual error record' });
      res.json({ ok: true, type: 'error', sourceId });
    } else {
      await recordIngestionSuccess(sourceId, { packetCount, manual: true });
      res.json({ ok: true, type: 'success', sourceId, packetCount });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// EXPORTS FOR INTERNAL USE
// ============================================================

module.exports = {
  // HTTP endpoints
  getSystemHealth: exports.getSystemHealth,
  getPipelineAudit: exports.getPipelineAudit,
  recordHeartbeat: exports.recordHeartbeat,
  
  // Internal functions
  getIngestionHealth,
  getSystemHealthSummary,
  getPipelineAuditData,
  DATA_SOURCES
};
