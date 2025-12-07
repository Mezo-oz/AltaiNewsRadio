/**
 * Calibration Module
 * 
 * Reliability curves, Brier scores, and prediction tracking.
 */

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
  { cors: true },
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
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const region = req.query.region as string;
      
      if (region) {
        const snap = await db.ref(`calibration/reports/${region}`).once('value');
        res.json(snap.val() || { error: 'No calibration data' });
      } else {
        const snap = await db.ref('calibration/reports').once('value');
        res.json(snap.val() || {});
      }
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

export const getCalibrationByRegion = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const region = (req.query.region || 'ukraine') as Region;
      
      const snap = await db.ref(`calibration/reports/${region}`).once('value');
      const report = snap.val();
      
      if (!report) {
        res.json({ error: 'No calibration data for this region' });
        return;
      }
      
      res.json(report);
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  }
);

export const getCalibrationDrift = onRequest(
  { cors: true },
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
  { cors: true },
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
      const diagram = report.buckets.map(b => ({
        predicted: b.predicted * 100,
        actual: b.actual * 100,
        count: b.count,
        error: Math.abs(b.predicted - b.actual) * 100
      }));
      
      res.json({
        buckets: diagram,
        brierScore: report.brierScore,
        calibrationError: report.calibrationError,
        sampleSize: report.sampleSize
      });
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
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
