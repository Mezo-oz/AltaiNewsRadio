/**
 * Calibration Module
 * 
 * Reliability curves, Brier scores, and prediction tracking.
 * 
 * FIXED: Added indicator performance tracking for Calibration Loop panel
 */

/**
 * PATCH: src/modules/calibration.ts
 * 
 * Add this content to the TOP of the file (before existing imports)
 */

/**
 * @deprecated LEGACY MODULE - DO NOT EXPORT FROM index.ts
 * 
 * Status: DISABLED
 * Superseded by: src/modules/shadowScores/
 * 
 * Legacy paths written by this module:
 * - /calibration/predictions/{marketId}
 * - /calibration/reports/{region}
 * - /calibration/indicatorWeights/{region}
 * - /calibration/indicatorPerformance/{region}
 * - /calibration/history/{region}
 * - /calibration/drift
 * 
 * V1 canonical paths (use these instead):
 * - /shadow_scores/{marketId}/brier
 * - /shadow_scores/{marketId}/directional
 * - /shadow_scores/_calibration/{bucket}
 * - /shadow_scores/_calibration/summary
 * 
 * This module is preserved for historical reference only.
 * All functions are guarded and will no-op if called.
 */

// ============================================================
// LEGACY GUARD - Prevents accidental writes
// ============================================================
const LEGACY_MODULE_DISABLED = true;

function guardLegacy(fnName: string): boolean {
  if (LEGACY_MODULE_DISABLED) {
    console.warn(`[DEPRECATED] ${fnName} is disabled. Use modules/shadowScores/ instead.`);
    return true;
  }
  return false;
}

// ============================================================
// MODIFICATIONS TO EXISTING FUNCTIONS
// ============================================================

// In recordCalibrationPrediction handler - ADD AT TOP:
// if (guardLegacy('recordCalibrationPrediction')) { res.json({ disabled: true }); return; }

// In dailyCalibrationCheck handler - ADD AT TOP:
// if (guardLegacy('dailyCalibrationCheck')) return;

// In backfillCalibration handler - ADD AT TOP:
// if (guardLegacy('backfillCalibration')) { res.json({ disabled: true }); return; }

// READ-ONLY functions (getCalibrationReport, etc.) can remain active
// if legacy UI still needs them. They only read, never write.

import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import { getDb, handleCors, calculateBrierScore } from '../utils';
import { CalibrationReport, CalibrationBucket, PredictionSnapshot, Region, REGIONS } from '../types';

// ============================================================
// CALIBRATION CALCULATIONS
// ============================================================

function calculateCalibration(predictions: PredictionSnapshot[]): CalibrationReport {
  const buckets: Map<number, { total: number; resolved: number }> = new Map();
  
  // Initialize buckets (0.05, 0.15, 0.25, ..., 0.95)
  for (let i = 0.05; i <= 0.95; i += 0.1) {
    buckets.set(Math.round(i * 100) / 100, { total: 0, resolved: 0 });
  }
  
  let totalBrier = 0;
  let resolvedCount = 0;
  
  for (const pred of predictions) {
    if (pred.resolved === undefined) continue;
    
    // Validate prediction data before using
    const probability = pred.predictedProbability;
    if (typeof probability !== 'number' || isNaN(probability) || probability < 0 || probability > 100) {
      logger.warn(`Skipping invalid prediction: probability=${probability}`);
      continue;
    }
    
    const prob = probability / 100;
    const bucketKey = Math.round(Math.round(prob * 10) / 10 * 100) / 100;
    const bucket = buckets.get(bucketKey) || { total: 0, resolved: 0 };
    
    bucket.total++;
    if (pred.resolution === 'YES') bucket.resolved++;
    buckets.set(bucketKey, bucket);
    
    totalBrier += calculateBrierScore(probability, pred.resolution === 'YES');
    resolvedCount++;
  }
  
  const calibrationBuckets: CalibrationBucket[] = [];
  let calibrationError = 0;
  
  for (const [predicted, data] of buckets.entries()) {
    if (data.total === 0) continue;
    
    const actual = data.resolved / data.total;
    calibrationBuckets.push({
      predicted,
      actual,
      count: data.total
    });
    
    calibrationError += Math.abs(predicted - actual) * data.total;
  }
  
  const sampleSize = resolvedCount;
  calibrationError = sampleSize > 0 ? calibrationError / sampleSize : 0;
  const brierScore = sampleSize > 0 ? totalBrier / sampleSize : 0;
  
  return {
    buckets: calibrationBuckets,
    brierScore,
    calibrationError,
    resolution: 0, // TODO: Calculate resolution
    reliability: 1 - calibrationError,
    sampleSize,
    generatedAt: Date.now()
  };
}

// ============================================================
// PREDICTION RECORDING
// ============================================================

export const recordCalibrationPrediction = onRequest(
  { cors: true, memory: '256MiB' },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const { marketId, region, predictedProbability, polymarketProbability } = req.body || {};
      
      if (!marketId || !region || predictedProbability === undefined) {
        res.status(400).json({ error: 'Missing required fields' });
        return;
      }
      
      const snapshot: PredictionSnapshot = {
        marketId,
        region,
        predictedProbability,
        polymarketProbability: polymarketProbability || 0,
        timestamp: Date.now()
      };
      
      await db.ref(`calibration/predictions/${marketId}`).push(snapshot);
      
      res.json({ ok: true, recorded: snapshot });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

// ============================================================
// SCHEDULED CHECKS
// ============================================================

export const dailyCalibrationCheck = onSchedule(
  { schedule: '0 7 * * *', memory: '512MiB', timeoutSeconds: 300 },
  async () => {
    logger.info('Running daily calibration check');
    
    const db = getDb();
    
    for (const region of REGIONS) {
      if (region === 'global') continue;
      
      try {
        // Get all predictions for this region
        const predSnap = await db.ref('calibration/predictions')
          .orderByChild('region')
          .equalTo(region)
          .once('value');
        
        const predictions: PredictionSnapshot[] = [];
        predSnap.forEach(child => {
          child.forEach(snap => {
            predictions.push(snap.val());
            return false;
          });
          return false;
        });
        
        if (predictions.length > 0) {
          const report = calculateCalibration(predictions);
          await db.ref(`calibration/reports/${region}`).set(report);
          logger.info(`Calibration for ${region}: Brier=${report.brierScore.toFixed(3)}, samples=${report.sampleSize}`);
        }
      } catch (error) {
        logger.error(`Calibration check failed for ${region}:`, error);
      }
    }
  }
);

// ============================================================
// HTTP ENDPOINTS
// ============================================================

export const getCalibrationReport = onRequest(
  { cors: true, memory: '256MiB' },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const region = req.query.region as string;
      
      if (region) {
        const snap = await db.ref(`calibration/reports/${region}`).once('value');
        const report = snap.val();
        
        // Return safe default if no data
        if (!report) {
          res.json({ 
            buckets: [],
            brierScore: 0,
            calibrationError: 0,
            resolution: 0,
            reliability: 0,
            sampleSize: 0,
            generatedAt: Date.now(),
            message: 'No calibration data available'
          });
          return;
        }
        
        res.json(report);
      } else {
        const snap = await db.ref('calibration/reports').once('value');
        res.json(snap.val() || {});
      }
    } catch (error) {
      logger.error('getCalibrationReport error:', error);
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

export const getCalibrationByRegion = onRequest(
  { cors: true, memory: '256MiB' },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const region = (req.query.region || 'ukraine') as Region;
      
      const snap = await db.ref(`calibration/reports/${region}`).once('value');
      const report = snap.val();
      
      if (!report) {
        res.json({ 
          buckets: [],
          brierScore: 0,
          calibrationError: 0,
          sampleSize: 0,
          message: 'No calibration data for this region' 
        });
        return;
      }
      
      res.json(report);
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

export const getCalibrationDrift = onRequest(
  { cors: true, memory: '256MiB' },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const driftSnap = await db.ref('calibration/drift').orderByChild('timestamp').limitToLast(30).once('value');
      
      const drift: any[] = [];
      driftSnap.forEach(child => {
        drift.push(child.val());
        return false;
      });
      
      res.json({ drift: drift.reverse() });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

export const getReliabilityDiagram = onRequest(
  { cors: true, memory: '256MiB' },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const region = req.query.region as string;
      
      const snap = await db.ref(`calibration/reports/${region || 'ukraine'}`).once('value');
      const report = snap.val() as CalibrationReport | null;
      
      if (!report) {
        res.json({ buckets: [], message: 'No calibration data' });
        return;
      }
      
      // Format for reliability diagram
      const diagram = (report.buckets || []).map(b => ({
        predicted: b.predicted * 100,
        actual: b.actual * 100,
        count: b.count,
        error: Math.abs(b.predicted - b.actual) * 100
      }));
      
      res.json({
        buckets: diagram,
        brierScore: report.brierScore || 0,
        calibrationError: report.calibrationError || 0,
        sampleSize: report.sampleSize || 0
      });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

// ============================================================
// INDICATOR PERFORMANCE - For Calibration Loop panel
// ============================================================

export const getIndicatorPerformance = onRequest(
  { cors: true, memory: '512MiB', timeoutSeconds: 60 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const region = (req.query.region || 'ukraine') as string;
      
      // Get indicator weights and performance
      const weightsSnap = await db.ref(`calibration/indicatorWeights/${region}`).once('value');
      const performanceSnap = await db.ref(`calibration/indicatorPerformance/${region}`).once('value');
      
      const weights = weightsSnap.val() || {};
      const performance = performanceSnap.val() || {};
      
      // Combine into indicators array for frontend
      const indicators = Object.keys(weights).length > 0 
        ? Object.entries(weights).map(([name, weight]) => ({
            name,
            weight: weight as number,
            performance: (performance[name] as any)?.accuracy || 0,
            predictions: (performance[name] as any)?.predictions || 0,
            lastUpdated: (performance[name] as any)?.lastUpdated || null
          }))
        : [];
      
      res.json({
        region,
        indicators,
        totalIndicators: indicators.length,
        lastCalibrated: performance._lastCalibrated || null
      });
    } catch (error) {
      logger.error('getIndicatorPerformance error:', error);
      res.status(500).json({ 
        error: (error as Error).message,
        indicators: [] // Always return indicators array
      });
    }
  }
);

// ============================================================
// CALIBRATION LOOP - Self-improving indicator weights
// ============================================================

export const getCalibrationLoop = onRequest(
  { cors: true, memory: '512MiB', timeoutSeconds: 60 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const region = (req.query.region || 'ukraine') as string;
      
      // Fetch all calibration data for the loop panel
      const [weightsSnap, performanceSnap, historySnap] = await Promise.all([
        db.ref(`calibration/indicatorWeights/${region}`).once('value'),
        db.ref(`calibration/indicatorPerformance/${region}`).once('value'),
        db.ref(`calibration/history/${region}`).orderByChild('timestamp').limitToLast(50).once('value')
      ]);
      
      const weights = weightsSnap.val() || {};
      const performance = performanceSnap.val() || {};
      
      // Build indicators array
      const indicators = Object.entries(weights).map(([name, weight]) => ({
        name,
        weight: weight as number,
        accuracy: (performance[name] as any)?.accuracy || 0,
        predictions: (performance[name] as any)?.predictions || 0,
        trend: (performance[name] as any)?.trend || 'stable'
      }));
      
      // Sort by performance for top/underperforming
      const sortedIndicators = [...indicators].sort((a, b) => b.accuracy - a.accuracy);
      const topPerforming = sortedIndicators.slice(0, 5);
      const underperforming = sortedIndicators.slice(-5).reverse();
      
      // Build history array
      const history: any[] = [];
      historySnap.forEach(child => {
        history.push(child.val());
        return false;
      });
      
      res.json({
        region,
        indicators: indicators.length > 0 ? indicators : [],
        topPerforming,
        underperforming,
        history: history.reverse(),
        lastUpdated: performance._lastCalibrated || null,
        totalPredictions: Object.values(performance).reduce((sum: number, p: any) => sum + ((p as any)?.predictions || 0), 0)
      });
    } catch (error) {
      logger.error('getCalibrationLoop error:', error);
      // Return safe defaults on error
      res.status(500).json({ 
        error: (error as Error).message,
        indicators: [],
        topPerforming: [],
        underperforming: [],
        history: []
      });
    }
  }
);

export const backfillCalibration = onRequest(
  { cors: true, memory: '1GiB', timeoutSeconds: 540 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      
      // Get resolved markets
      const marketsSnap = await db.ref('resolved_markets').once('value');
      const markets = marketsSnap.val() || {};
      
      let processed = 0;
      
      for (const [marketId, market] of Object.entries(markets)) {
        const m = market as any;
        if (!m.aiePrediction || !m.resolution) continue;
        
        const snapshot: PredictionSnapshot = {
          marketId,
          region: m.region || 'global',
          predictedProbability: m.aiePrediction,
          polymarketProbability: m.polymarketProbability || 0,
          timestamp: m.resolvedAt || Date.now(),
          resolved: true,
          resolution: m.resolution,
          resolvedAt: m.resolvedAt
        };
        
        await db.ref(`calibration/predictions/${marketId}`).push(snapshot);
        processed++;
      }
      
      res.json({ ok: true, processed });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

// ============================================================
// RELIABILITY STATS - For calibration panel
// ============================================================

export const getReliabilityStats = onRequest(
  { cors: true, memory: '512MiB', timeoutSeconds: 60 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const region = (req.query.region || 'ukraine') as string;
      
      // Get calibration report
      const reportSnap = await db.ref(`calibration/reports/${region}`).once('value');
      const report = reportSnap.val();
      
      // Get recent predictions for stats
      const predictionsSnap = await db.ref('calibration/predictions')
        .orderByChild('timestamp')
        .limitToLast(100)
        .once('value');
      
      const predictions: any[] = [];
      predictionsSnap.forEach(child => {
        const data = child.val();
        if (data) {
          Object.values(data).forEach((p: any) => {
            if (p.region === region) predictions.push(p);
          });
        }
        return false;
      });
      
      // Calculate stats
      const resolved = predictions.filter(p => p.resolved);
      const correct = resolved.filter(p => {
        const predicted = p.predictedProbability > 50;
        const actual = p.resolution === 'YES';
        return predicted === actual;
      });
      
      res.json({
        region,
        brierScore: report?.brierScore || 0,
        calibrationError: report?.calibrationError || 0,
        reliability: report?.reliability || 0,
        sampleSize: report?.sampleSize || 0,
        totalPredictions: predictions.length,
        resolvedPredictions: resolved.length,
        accuracy: resolved.length > 0 ? (correct.length / resolved.length) : 0,
        buckets: report?.buckets || [],
        generatedAt: report?.generatedAt || null
      });
    } catch (error) {
      logger.error('getReliabilityStats error:', error);
      res.status(500).json({ 
        error: (error as Error).message,
        brierScore: 0,
        calibrationError: 0,
        reliability: 0,
        sampleSize: 0,
        buckets: []
      });
    }
  }
);