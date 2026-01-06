/**
 * dashboard.js - Dashboard API for AIE Web Interface
 * 
 * Provides endpoints for:
 * - System overview and stats
 * - Market summaries with divergence
 * - Source reliability rankings
 * - Intel activity feed
 * - Performance metrics
 */

const { onRequest } = require("firebase-functions/v2/https");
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
// SYSTEM OVERVIEW
// ============================================================

/**
 * Get complete system overview for dashboard home
 */
exports.getDashboardOverview = onRequest({
  timeoutSeconds: 60,
  memory: "512MiB"
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const db = getDb();
    const overview = {
      timestamp: Date.now(),
      markets: {},
      intel: {},
      sources: {},
      alerts: {},
      performance: {}
    };
    
    // === MARKETS ===
    const regions = ['ukraine', 'gaza', 'israel', 'iran', 'china', 'syria', 'yemen', 'korea', 'venezuela'];
    let totalMarkets = 0;
    let activeMarkets = 0;
    let resolvedMarkets = 0;
    let highDivergence = 0;
    const marketsByRegion = {};
    
    for (const region of regions) {
      const snap = await db.ref(`polymarketMarkets/${region}`).once('value');
      const markets = snap.val() || {};
      const marketList = Object.values(markets);
      
      const active = marketList.filter(m => !m.resolution);
      const resolved = marketList.filter(m => m.resolution);
      
      // Count high divergence (>15%)
      const divergent = active.filter(m => {
        const poly = (m.outcomes?.[0]?.price || 0.5) * 100;
        const aie = m.deepAssessment?.probability || m.assessment?.probability || 50;
        return Math.abs(poly - aie) >= 15;
      });
      
      marketsByRegion[region] = {
        total: marketList.length,
        active: active.length,
        resolved: resolved.length,
        highDivergence: divergent.length
      };
      
      totalMarkets += marketList.length;
      activeMarkets += active.length;
      resolvedMarkets += resolved.length;
      highDivergence += divergent.length;
    }
    
    overview.markets = {
      total: totalMarkets,
      active: activeMarkets,
      resolved: resolvedMarkets,
      highDivergence,
      byRegion: marketsByRegion
    };
    
    // === INTEL ===
    const dayAgo = Date.now() - (24 * 60 * 60 * 1000);
    let totalIntel24h = 0;
    const intelByRegion = {};
    const intelBySource = {};
    
    for (const region of regions) {
      const snap = await db.ref(`intel/raw/${region}`)
        .orderByChild('timestamp')
        .startAt(dayAgo)
        .once('value');
      
      const packets = snap.val() || {};
      const count = Object.keys(packets).length;
      intelByRegion[region] = count;
      totalIntel24h += count;
      
      // Count by source
      for (const packet of Object.values(packets)) {
        const source = packet.sourceName || 'Unknown';
        intelBySource[source] = (intelBySource[source] || 0) + 1;
      }
    }
    
    overview.intel = {
      last24h: totalIntel24h,
      byRegion: intelByRegion,
      topSources: Object.entries(intelBySource)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([name, count]) => ({ name, count }))
    };
    
    // === SOURCES ===
    const sourcesSnap = await db.ref('system/reliability/sources').once('value');
    const sources = sourcesSnap.val() || {};
    const sourceList = Object.values(sources);
    
    const topSources = sourceList
      .filter(s => s.totalPredictions >= 3)
      .map(s => ({
        name: s.sourceName,
        reliability: s.learnedReliability || s.baseReliability,
        predictions: s.totalPredictions,
        correct: s.correctPredictions
      }))
      .sort((a, b) => b.reliability - a.reliability)
      .slice(0, 10);
    
    const bottomSources = sourceList
      .filter(s => s.totalPredictions >= 3)
      .map(s => ({
        name: s.sourceName,
        reliability: s.learnedReliability || s.baseReliability,
        predictions: s.totalPredictions,
        correct: s.correctPredictions
      }))
      .sort((a, b) => a.reliability - b.reliability)
      .slice(0, 5);
    
    overview.sources = {
      total: sourceList.length,
      tracked: sourceList.filter(s => s.totalPredictions > 0).length,
      topPerformers: topSources,
      underperformers: bottomSources
    };
    
    // === ALERTS ===
    const alertsSnap = await db.ref('alerts/counts').once('value');
    overview.alerts = alertsSnap.val() || { total: 0, unread: 0 };
    
    // === PERFORMANCE ===
    const historySnap = await db.ref('system/reliability/history')
      .orderByChild('timestamp')
      .limitToLast(100)
      .once('value');
    
    const history = [];
    historySnap.forEach(child => history.push(child.val()));
    
    if (history.length > 0) {
      const correct = history.filter(h => h.wasCorrect).length;
      const avgBrier = history.reduce((sum, h) => sum + (h.brierError || 0), 0) / history.length;
      
      overview.performance = {
        totalPredictions: history.length,
        accuracy: Math.round((correct / history.length) * 100),
        avgBrierScore: avgBrier.toFixed(3),
        recentTrend: history.slice(-20).filter(h => h.wasCorrect).length / 20
      };
    }
    
    return res.json({
      ok: true,
      overview
    });
    
  } catch (error) {
    logger.error("getDashboardOverview error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// MARKET ENDPOINTS
// ============================================================

/**
 * Get markets with divergence analysis
 */
exports.getMarketsWithDivergence = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { region, minDivergence = 0, sortBy = 'divergence', limit = 50 } = req.query;
    const db = getDb();
    
    const regions = region ? [region] : ['ukraine', 'gaza', 'israel', 'iran', 'china', 'syria', 'yemen', 'korea', 'venezuela'];
    const markets = [];
    
    for (const r of regions) {
      const snap = await db.ref(`polymarketMarkets/${r}`).once('value');
      const regionMarkets = snap.val() || {};
      
      for (const [id, market] of Object.entries(regionMarkets)) {
        if (market.resolution) continue; // Skip resolved
        
        const polyPrice = (market.outcomes?.[0]?.price || 0.5) * 100;
        const aiePrice = market.deepAssessment?.probability || 
                        market.assessment?.probability || 
                        market.assessment?.assessedProbability || 50;
        const divergence = Math.abs(polyPrice - aiePrice);
        
        if (divergence < parseFloat(minDivergence)) continue;
        
        markets.push({
          id,
          region: r,
          question: market.question,
          slug: market.slug,
          polyPrice: Math.round(polyPrice),
          aiePrice: Math.round(aiePrice),
          divergence: Math.round(divergence),
          divergenceDirection: aiePrice > polyPrice ? 'AIE_HIGHER' : 'AIE_LOWER',
          confidence: market.deepAssessment?.confidence || 'medium',
          stance: market.deepAssessment?.stance,
          lastAssessment: market.deepAssessment?.timestamp,
          url: market.url || `https://polymarket.com/event/${market.slug}`,
          volume: market.volume,
          endDate: market.endDate
        });
      }
    }
    
    // Sort
    if (sortBy === 'divergence') {
      markets.sort((a, b) => b.divergence - a.divergence);
    } else if (sortBy === 'volume') {
      markets.sort((a, b) => (b.volume || 0) - (a.volume || 0));
    } else if (sortBy === 'recent') {
      markets.sort((a, b) => (b.lastAssessment || 0) - (a.lastAssessment || 0));
    }
    
    return res.json({
      ok: true,
      total: markets.length,
      markets: markets.slice(0, parseInt(limit))
    });
    
  } catch (error) {
    logger.error("getMarketsWithDivergence error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get single market detail
 */
exports.getMarketDetail = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { region, marketId } = req.query;
    
    if (!region || !marketId) {
      return res.status(400).json({ error: "region and marketId required" });
    }
    
    const db = getDb();
    const snap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
    const market = snap.val();
    
    if (!market) {
      return res.status(404).json({ error: "Market not found" });
    }
    
    // Get price history if available
    const historySnap = await db.ref(`priceHistory/${marketId}`)
      .orderByKey()
      .limitToLast(100)
      .once('value');
    const priceHistory = [];
    historySnap.forEach(child => {
      priceHistory.push({ timestamp: parseInt(child.key), ...child.val() });
    });
    
    // Get related intel
    const intelSnap = await db.ref(`intel/raw/${region}`)
      .orderByChild('timestamp')
      .limitToLast(10)
      .once('value');
    const recentIntel = [];
    intelSnap.forEach(child => {
      recentIntel.push({ id: child.key, ...child.val() });
    });
    
    const polyPrice = (market.outcomes?.[0]?.price || 0.5) * 100;
    const aiePrice = market.deepAssessment?.probability || market.assessment?.probability || 50;
    
    return res.json({
      ok: true,
      market: {
        ...market,
        polyPrice: Math.round(polyPrice),
        aiePrice: Math.round(aiePrice),
        divergence: Math.round(Math.abs(polyPrice - aiePrice))
      },
      priceHistory,
      recentIntel: recentIntel.reverse()
    });
    
  } catch (error) {
    logger.error("getMarketDetail error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// SOURCE RANKINGS
// ============================================================

/**
 * Get source reliability rankings
 */
exports.getSourceRankings = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { minPredictions = 1, sortBy = 'reliability' } = req.query;
    const db = getDb();
    
    const snap = await db.ref('system/reliability/sources').once('value');
    const sources = snap.val() || {};
    
    let sourceList = Object.entries(sources)
      .filter(([_, s]) => (s.totalPredictions || 0) >= parseInt(minPredictions))
      .map(([id, s]) => ({
        id,
        name: s.sourceName,
        baseReliability: s.baseReliability,
        learnedReliability: s.learnedReliability,
        effectiveReliability: s.learnedReliability || s.baseReliability,
        totalPredictions: s.totalPredictions || 0,
        correctPredictions: s.correctPredictions || 0,
        accuracy: s.totalPredictions > 0 
          ? Math.round((s.correctPredictions / s.totalPredictions) * 100)
          : null,
        lastUpdated: s.lastUpdated,
        trend: calculateTrend(s.history || [])
      }));
    
    // Sort
    if (sortBy === 'reliability') {
      sourceList.sort((a, b) => b.effectiveReliability - a.effectiveReliability);
    } else if (sortBy === 'accuracy') {
      sourceList.sort((a, b) => (b.accuracy || 0) - (a.accuracy || 0));
    } else if (sortBy === 'predictions') {
      sourceList.sort((a, b) => b.totalPredictions - a.totalPredictions);
    }
    
    return res.json({
      ok: true,
      total: sourceList.length,
      sources: sourceList
    });
    
  } catch (error) {
    logger.error("getSourceRankings error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Calculate trend from history
 */
function calculateTrend(history) {
  if (!history || history.length < 5) return 'insufficient_data';
  
  const recent = history.slice(-5);
  const older = history.slice(-10, -5);
  
  if (older.length === 0) return 'new';
  
  const recentAccuracy = recent.filter(h => h.wasCorrect).length / recent.length;
  const olderAccuracy = older.filter(h => h.wasCorrect).length / older.length;
  
  const diff = recentAccuracy - olderAccuracy;
  
  if (diff >= 0.15) return 'improving';
  if (diff <= -0.15) return 'declining';
  return 'stable';
}

/**
 * Get single source detail
 */
exports.getSourceDetail = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { sourceId } = req.query;
    
    if (!sourceId) {
      return res.status(400).json({ error: "sourceId required" });
    }
    
    const db = getDb();
    const snap = await db.ref(`system/reliability/sources/${sourceId}`).once('value');
    const source = snap.val();
    
    if (!source) {
      return res.status(404).json({ error: "Source not found" });
    }
    
    // Get prediction history with market details
    const historyWithDetails = [];
    if (source.history) {
      for (const entry of source.history.slice(-20)) {
        historyWithDetails.push({
          timestamp: entry.timestamp,
          marketId: entry.marketId,
          wasCorrect: entry.wasCorrect,
          confidence: entry.confidence
        });
      }
    }
    
    return res.json({
      ok: true,
      source: {
        ...source,
        trend: calculateTrend(source.history || []),
        historyDetails: historyWithDetails.reverse()
      }
    });
    
  } catch (error) {
    logger.error("getSourceDetail error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// INTEL FEED
// ============================================================

/**
 * Get intel activity feed
 */
exports.getIntelFeed = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { region, source, hours = 24, limit = 100 } = req.query;
    const db = getDb();
    
    const regions = region ? [region] : ['ukraine', 'gaza', 'israel', 'iran', 'china'];
    const cutoff = Date.now() - (parseInt(hours) * 60 * 60 * 1000);
    const allIntel = [];
    
    for (const r of regions) {
      const snap = await db.ref(`intel/raw/${r}`)
        .orderByChild('timestamp')
        .startAt(cutoff)
        .once('value');
      
      snap.forEach(child => {
        const packet = child.val();
        
        if (source && packet.sourceName !== source) return;
        
        allIntel.push({
          id: child.key,
          region: r,
          source: packet.sourceName,
          sourceType: packet.sourceType,
          reliability: packet.sourceReliability || packet.effectiveWeight,
          bias: packet.bias,
          summary: packet.summary,
          url: packet.url,
          timestamp: packet.timestamp,
          signalStrength: packet.signalStrength,
          signalDirection: packet.signalDirection
        });
      });
    }
    
    // Sort by timestamp desc
    allIntel.sort((a, b) => b.timestamp - a.timestamp);
    
    return res.json({
      ok: true,
      total: allIntel.length,
      intel: allIntel.slice(0, parseInt(limit))
    });
    
  } catch (error) {
    logger.error("getIntelFeed error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// PERFORMANCE METRICS
// ============================================================

/**
 * Get performance metrics and calibration data
 */
exports.getPerformanceMetrics = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { days = 30 } = req.query;
    const db = getDb();
    
    const cutoff = Date.now() - (parseInt(days) * 24 * 60 * 60 * 1000);
    
    // Get prediction history
    const snap = await db.ref('system/reliability/history')
      .orderByChild('timestamp')
      .startAt(cutoff)
      .once('value');
    
    const history = [];
    snap.forEach(child => history.push(child.val()));
    
    if (history.length === 0) {
      return res.json({
        ok: true,
        message: "No predictions in time range",
        metrics: null
      });
    }
    
    // Calculate metrics
    const correct = history.filter(h => h.wasCorrect).length;
    const accuracy = correct / history.length;
    
    const avgBrier = history.reduce((sum, h) => sum + (h.brierError || 0), 0) / history.length;
    
    // Calibration buckets (0-10%, 10-20%, etc.)
    const calibration = {};
    for (let i = 0; i < 10; i++) {
      const low = i * 0.1;
      const high = (i + 1) * 0.1;
      const bucket = history.filter(h => {
        const p = h.prediction || 0.5;
        return p >= low && p < high;
      });
      
      if (bucket.length > 0) {
        const bucketCorrect = bucket.filter(b => b.wasCorrect).length;
        calibration[`${i*10}-${(i+1)*10}`] = {
          count: bucket.length,
          expectedRate: (low + high) / 2,
          actualRate: bucketCorrect / bucket.length
        };
      }
    }
    
    // Performance by region
    const byRegion = {};
    for (const h of history) {
      const region = h.region || 'unknown';
      byRegion[region] = byRegion[region] || { total: 0, correct: 0, brier: 0 };
      byRegion[region].total++;
      if (h.wasCorrect) byRegion[region].correct++;
      byRegion[region].brier += h.brierError || 0;
    }
    
    for (const region of Object.keys(byRegion)) {
      byRegion[region].accuracy = byRegion[region].correct / byRegion[region].total;
      byRegion[region].avgBrier = byRegion[region].brier / byRegion[region].total;
    }
    
    // Daily breakdown
    const daily = {};
    for (const h of history) {
      const day = new Date(h.timestamp).toISOString().split('T')[0];
      daily[day] = daily[day] || { total: 0, correct: 0 };
      daily[day].total++;
      if (h.wasCorrect) daily[day].correct++;
    }
    
    return res.json({
      ok: true,
      period: {
        days: parseInt(days),
        start: cutoff,
        end: Date.now()
      },
      metrics: {
        totalPredictions: history.length,
        accuracy: Math.round(accuracy * 100),
        avgBrierScore: avgBrier.toFixed(4),
        calibration,
        byRegion,
        dailyBreakdown: daily
      }
    });
    
  } catch (error) {
    logger.error("getPerformanceMetrics error:", error);
    return res.status(500).json({ error: error.message });
  }
});

/**
 * Get AIE vs Polymarket comparison
 */
exports.getAIEvsPolymarket = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const db = getDb();
    
    // Get resolved markets with both AIE and Polymarket prices
    const regions = ['ukraine', 'gaza', 'israel', 'iran', 'china', 'syria', 'yemen', 'korea', 'venezuela'];
    const comparisons = [];
    
    for (const region of regions) {
      const snap = await db.ref(`polymarketMarkets/${region}`).once('value');
      const markets = snap.val() || {};
      
      for (const [id, market] of Object.entries(markets)) {
        if (!market.resolution) continue;
        
        const aiePrice = market.deepAssessment?.probability || 
                        market.assessment?.probability ||
                        market.assessment?.assessedProbability;
        
        if (!aiePrice) continue;
        
        const outcome = market.resolution.outcomeBoolean ? 1 : 0;
        const polyFinal = market.resolution.polymarketPrice || (market.outcomes?.[0]?.price || 0.5);
        
        const aieBrier = Math.pow((aiePrice / 100) - outcome, 2);
        const polyBrier = Math.pow(polyFinal - outcome, 2);
        
        comparisons.push({
          marketId: id,
          region,
          question: market.question?.substring(0, 100),
          outcome: outcome === 1 ? 'YES' : 'NO',
          aiePrice: Math.round(aiePrice),
          polyPrice: Math.round(polyFinal * 100),
          aieBrier,
          polyBrier,
          aieWon: aieBrier < polyBrier
        });
      }
    }
    
    // Summary stats
    const aieWins = comparisons.filter(c => c.aieWon).length;
    const avgAieBrier = comparisons.reduce((s, c) => s + c.aieBrier, 0) / comparisons.length;
    const avgPolyBrier = comparisons.reduce((s, c) => s + c.polyBrier, 0) / comparisons.length;
    
    return res.json({
      ok: true,
      summary: {
        totalMarkets: comparisons.length,
        aieWins,
        polyWins: comparisons.length - aieWins,
        aieWinRate: Math.round((aieWins / comparisons.length) * 100),
        avgAieBrier: avgAieBrier.toFixed(4),
        avgPolyBrier: avgPolyBrier.toFixed(4),
        aieAdvantage: (avgPolyBrier - avgAieBrier).toFixed(4)
      },
      comparisons: comparisons.sort((a, b) => a.aieBrier - b.aieBrier).slice(0, 50)
    });
    
  } catch (error) {
    logger.error("getAIEvsPolymarket error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// REGION DETAIL
// ============================================================

/**
 * Get detailed region overview
 */
exports.getRegionDetail = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).send('');
  
  try {
    const { region } = req.query;
    
    if (!region) {
      return res.status(400).json({ error: "region required" });
    }
    
    const db = getDb();
    
    // Markets
    const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
    const markets = marketsSnap.val() || {};
    const marketList = Object.values(markets);
    
    const activeMarkets = marketList.filter(m => !m.resolution);
    const resolvedMarkets = marketList.filter(m => m.resolution);
    
    // Intel last 24h
    const dayAgo = Date.now() - (24 * 60 * 60 * 1000);
    const intelSnap = await db.ref(`intel/raw/${region}`)
      .orderByChild('timestamp')
      .startAt(dayAgo)
      .once('value');
    
    const recentIntel = [];
    const sourceCounts = {};
    intelSnap.forEach(child => {
      const p = child.val();
      recentIntel.push({ id: child.key, ...p });
      sourceCounts[p.sourceName] = (sourceCounts[p.sourceName] || 0) + 1;
    });
    
    // Indicators
    const indicatorsSnap = await db.ref(`indicators/${region}/_auto`).once('value');
    const indicators = indicatorsSnap.val() || {};
    const activeIndicators = Object.values(indicators)
      .filter(i => i.active && (!i.expiresAt || i.expiresAt > Date.now()));
    
    // Top divergence markets
    const divergentMarkets = activeMarkets
      .map(m => {
        const poly = (m.outcomes?.[0]?.price || 0.5) * 100;
        const aie = m.deepAssessment?.probability || m.assessment?.probability || 50;
        return { ...m, divergence: Math.abs(poly - aie), polyPrice: poly, aiePrice: aie };
      })
      .sort((a, b) => b.divergence - a.divergence)
      .slice(0, 5);
    
    return res.json({
      ok: true,
      region,
      markets: {
        total: marketList.length,
        active: activeMarkets.length,
        resolved: resolvedMarkets.length,
        topDivergence: divergentMarkets.map(m => ({
          id: m.id,
          question: m.question,
          divergence: Math.round(m.divergence),
          polyPrice: Math.round(m.polyPrice),
          aiePrice: Math.round(m.aiePrice)
        }))
      },
      intel: {
        last24h: recentIntel.length,
        bySources: Object.entries(sourceCounts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 10)
          .map(([name, count]) => ({ name, count })),
        latest: recentIntel.slice(0, 5).map(i => ({
          source: i.sourceName,
          summary: i.summary?.substring(0, 150),
          timestamp: i.timestamp
        }))
      },
      indicators: {
        active: activeIndicators.length,
        list: activeIndicators.map(i => ({
          type: i.type,
          signal: i.signal,
          confidence: i.confidence,
          expiresAt: i.expiresAt
        }))
      }
    });
    
  } catch (error) {
    logger.error("getRegionDetail error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// MODULE EXPORTS
// ============================================================

module.exports = {
  getDashboardOverview: exports.getDashboardOverview,
  getMarketsWithDivergence: exports.getMarketsWithDivergence,
  getMarketDetail: exports.getMarketDetail,
  getSourceRankings: exports.getSourceRankings,
  getSourceDetail: exports.getSourceDetail,
  getIntelFeed: exports.getIntelFeed,
  getPerformanceMetrics: exports.getPerformanceMetrics,
  getAIEvsPolymarket: exports.getAIEvsPolymarket,
  getRegionDetail: exports.getRegionDetail
};