// functions/diagnostics.js - System diagnostics and debugging tools
// Provides admin tools for inspecting data, assessments, and system state

const { onRequest } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions");
const { getDb, setCorsHeaders, requireAdminUser, cachedGet } = require('./utils');

// ============================================================
// SOURCE MATRIX - Reliability ratings for OSINT sources
// ============================================================
const SOURCE_MATRIX = {
  'ISW': { reliability: 0.85, bias: 'pro-western', type: 'think_tank' },
  'Rybar': { reliability: 0.70, bias: 'pro-russian', type: 'telegram' },
  'DeepState': { reliability: 0.75, bias: 'pro-ukrainian', type: 'osint' },
  'Reuters': { reliability: 0.90, bias: 'neutral', type: 'wire_service' },
  'BBC': { reliability: 0.85, bias: 'western', type: 'mainstream' },
  'Al Jazeera': { reliability: 0.80, bias: 'pro-arab', type: 'mainstream' },
  'TASS': { reliability: 0.50, bias: 'pro-russian', type: 'state_media' },
  'Xinhua': { reliability: 0.50, bias: 'pro-chinese', type: 'state_media' },
  'AP': { reliability: 0.90, bias: 'neutral', type: 'wire_service' },
  'AFP': { reliability: 0.88, bias: 'neutral', type: 'wire_service' }
};

// ============================================================
// HTTP: Get source matrix with empirical accuracy + learned reliabilities
// ============================================================
exports.getSourceMatrix = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  
  try {
    // Cache source matrix for 10 min (includes learning data now)
    const result = await cachedGet(
      'source:matrix:v2',
      async () => {
        const db = getDb();
        const enhancedMatrix = {};
        
        // Try to get learned reliabilities
        let learnedReliabilities = {};
        try {
          const reliability = require('./reliability');
          learnedReliabilities = await reliability.getAllSourceReliabilities();
        } catch (e) {
          logger.warn('Could not load learned reliabilities:', e.message);
        }
        
        for (const [key, config] of Object.entries(SOURCE_MATRIX)) {
          // Start with static config
          const entry = {
            ...config,
            staticReliability: config.reliability
          };
          
          // Add learned data if available
          const learned = learnedReliabilities[key];
          if (learned && learned.source === 'learned') {
            entry.learnedReliability = learned.reliability;
            entry.effectiveReliability = learned.reliability;
            entry.learningObservations = learned.observations;
            entry.learningAccuracy = learned.accuracy;
            entry.reliabilitySource = 'learned';
          } else {
            entry.effectiveReliability = config.reliability;
            entry.reliabilitySource = 'static';
          }
          
          // Also get legacy empirical data
          try {
            const snap = await db.ref(`source_accuracy/${key}`).once("value");
            const accuracy = snap.val();
            if (accuracy && accuracy.accuracyRate !== null && accuracy.totalPredictions >= 5) {
              entry.legacyEmpiricalAccuracy = accuracy.accuracyRate;
              entry.legacyPredictionsSampled = accuracy.totalPredictions;
            }
          } catch (e) {
            // Ignore
          }
          
          enhancedMatrix[key] = entry;
        }
        
        // Count learning stats
        const learnedCount = Object.values(enhancedMatrix)
          .filter(e => e.reliabilitySource === 'learned').length;
        
        return {
          sources: enhancedMatrix,
          totalSources: Object.keys(SOURCE_MATRIX).length,
          sourcesWithLearning: learnedCount,
          learningEnabled: true
        };
      },
      600 // 10 minutes (shorter cache since learning updates)
    );
    
    return res.json({ ok: true, ...result });
    
  } catch (error) {
    logger.error("getSourceMatrix error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Diagnose assessment status for a region
// ============================================================
exports.diagAssessmentStatus = onRequest({
  timeoutSeconds: 30
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  
  const db = getDb();
  const region = req.query.region || 'ukraine';
  
  try {
    const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
    const markets = marketsSnap.val() || {};
    
    const results = {
      region,
      total: 0,
      withAssessment: 0,
      withoutAssessment: 0,
      sampleWithout: [],
      sampleWith: []
    };
    
    for (const [id, market] of Object.entries(markets)) {
      results.total++;
      if (market.assessment && market.assessment.timestamp) {
        results.withAssessment++;
        if (results.sampleWith.length < 3) {
          results.sampleWith.push({
            id,
            question: market.question?.substring(0, 50),
            assessedAt: new Date(market.assessment.timestamp).toISOString(),
            probability: market.assessment.probability ?? market.assessment.assessedProbability
          });
        }
      } else {
        results.withoutAssessment++;
        if (results.sampleWithout.length < 5) {
          results.sampleWithout.push({
            id,
            question: market.question?.substring(0, 50)
          });
        }
      }
    }
    
    return res.json({ ok: true, ...results });
    
  } catch (error) {
    logger.error("diagAssessmentStatus error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Diagnose intel data for a region
// ============================================================
exports.diagnoseIntelData = onRequest({
  timeoutSeconds: 60,
  memory: "256MiB",
  invoker: "public"
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    const db = getDb();
    const { region = 'iran' } = req.body || req.query;
    
    const results = {
      region,
      timestamp: new Date().toISOString(),
      dataSources: {}
    };
    
    // Check intel/raw/{region}
    try {
      const snap = await db.ref(`intel/raw/${region}`).once('value');
      const data = snap.val() || {};
      const keys = Object.keys(data);
      results.dataSources['intel/raw'] = {
        count: keys.length,
        sample: keys.slice(0, 3),
        hasData: keys.length > 0
      };
    } catch (e) {
      results.dataSources['intel/raw'] = { error: e.message };
    }
    
    // Check osint_packets/{region}/packets
    try {
      const snap = await db.ref(`osint_packets/${region}/packets`).once('value');
      const data = snap.val() || {};
      const keys = Object.keys(data);
      results.dataSources['osint_packets'] = {
        count: keys.length,
        sample: keys.slice(0, 3),
        hasData: keys.length > 0
      };
    } catch (e) {
      results.dataSources['osint_packets'] = { error: e.message };
    }
    
    // Check intelEmbeddings/ISW/{region}
    try {
      const snap = await db.ref(`intelEmbeddings/ISW/${region}`).once('value');
      const data = snap.val() || {};
      const keys = Object.keys(data);
      results.dataSources['intelEmbeddings/ISW'] = {
        count: keys.length,
        sample: keys.slice(0, 3),
        hasData: keys.length > 0
      };
    } catch (e) {
      results.dataSources['intelEmbeddings/ISW'] = { error: e.message };
    }
    
    // Check indicators/{region}/_auto
    try {
      const snap = await db.ref(`indicators/${region}/_auto`).once('value');
      const data = snap.val() || {};
      const keys = Object.keys(data);
      results.dataSources['indicators/_auto'] = {
        count: keys.length,
        sample: keys.slice(0, 3),
        hasData: keys.length > 0
      };
    } catch (e) {
      results.dataSources['indicators/_auto'] = { error: e.message };
    }
    
    // Check intelligence_cache/{region}
    try {
      const snap = await db.ref(`intelligence_cache/${region}`).once('value');
      const data = snap.val() || {};
      const keys = Object.keys(data);
      results.dataSources['intelligence_cache'] = {
        count: keys.length,
        sample: keys.slice(0, 3),
        hasData: keys.length > 0
      };
    } catch (e) {
      results.dataSources['intelligence_cache'] = { error: e.message };
    }
    
    // Summary
    const totalData = Object.values(results.dataSources)
      .filter(d => d.count)
      .reduce((sum, d) => sum + d.count, 0);
    
    results.summary = {
      totalItems: totalData,
      sourcesWithData: Object.entries(results.dataSources)
        .filter(([_, d]) => d.hasData)
        .map(([name]) => name),
      recommendation: totalData < 50 
        ? 'LOW DATA - Run backfill and scrapers before assessing'
        : totalData < 200
        ? 'MODERATE DATA - Results may be unreliable'
        : 'GOOD DATA - Ready for assessment'
    };
    
    return res.json(results);
    
  } catch (error) {
    logger.error("diagnoseIntelData error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Get calibration statistics
// ============================================================
exports.getCalibrationStats = onRequest({
  timeoutSeconds: 60
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const db = getDb();
    
    // Get indicator performance
    const indicatorSnap = await db.ref('indicatorPerformance').once('value');
    const indicators = indicatorSnap.val() || {};
    
    // Get LLM calibration
    const llmSnap = await db.ref('llmCalibration').once('value');
    const llmCalibration = llmSnap.val() || {};
    
    // Get global calibration metrics
    const globalSnap = await db.ref('globalCalibration').once('value');
    const globalCalibration = globalSnap.val() || {
      totalMarkets: 0,
      correctPredictions: 0,
      avgBrierScore: null
    };
    
    // Calculate indicator summary
    const indicatorSummary = {
      totalIndicators: Object.keys(indicators).length,
      calibrated: Object.values(indicators).filter(i => i.timesFired >= 10).length,
      topPerformers: Object.entries(indicators)
        .filter(([_, i]) => i.timesFired >= 5)
        .sort((a, b) => b[1].accuracyRate - a[1].accuracyRate)
        .slice(0, 5)
        .map(([type, data]) => ({
          type,
          accuracy: (data.accuracyRate * 100).toFixed(1) + '%',
          sampleSize: data.timesFired,
          calibratedWeight: data.calibratedWeight
        }))
    };
    
    return res.json({
      ok: true,
      indicatorSummary,
      llmCalibration: {
        totalAssessments: llmCalibration.totalAssessments || 0,
        recommendedBand: llmCalibration.recommendedBand || 0.15,
        adjustUpAccuracy: llmCalibration.adjustUpCorrect && llmCalibration.llmAdjustedUp ?
          ((llmCalibration.adjustUpCorrect / llmCalibration.llmAdjustedUp) * 100).toFixed(1) + '%' : 'N/A',
        adjustDownAccuracy: llmCalibration.adjustDownCorrect && llmCalibration.llmAdjustedDown ?
          ((llmCalibration.adjustDownCorrect / llmCalibration.llmAdjustedDown) * 100).toFixed(1) + '%' : 'N/A'
      },
      globalCalibration,
      indicators: Object.fromEntries(
        Object.entries(indicators)
          .filter(([_, i]) => i.timesFired >= 3)
          .map(([type, data]) => [type, {
            accuracy: (data.accuracyRate * 100).toFixed(1) + '%',
            sampleSize: data.timesFired,
            baseWeight: data.baseWeight,
            calibratedWeight: data.calibratedWeight
          }])
      )
    });
    
  } catch (error) {
    logger.error("getCalibrationStats error:", error);
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================
// HTTP: Backfill calibration data
// ============================================================
exports.backfillCalibration = onRequest({
  timeoutSeconds: 300,
  memory: "512MiB"
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    return res.status(204).send('');
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    const db = getDb();
    const regions = ['ukraine', 'gaza', 'israel', 'iran', 'china', 'yemen', 'syria'];
    
    const results = {
      processed: 0,
      calibrated: 0,
      errors: []
    };
    
    for (const region of regions) {
      try {
        const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
        const markets = marketsSnap.val() || {};
        
        for (const [id, market] of Object.entries(markets)) {
          results.processed++;
          
          if (market.resolution && market.assessment) {
            // This market is resolved - can be used for calibration
            results.calibrated++;
          }
        }
      } catch (err) {
        results.errors.push({ region, error: err.message });
      }
    }
    
    return res.json({
      ok: true,
      ...results
    });
    
  } catch (error) {
    logger.error("backfillCalibration error:", error);
    return res.status(500).json({ error: error.message });
  }
});

module.exports.SOURCE_MATRIX = SOURCE_MATRIX;
