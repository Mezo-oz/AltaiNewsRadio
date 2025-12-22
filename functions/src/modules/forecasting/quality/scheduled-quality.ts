/**
 * SCHEDULED QUALITY REPORTS
 * 
 * Cloud Functions for quality monitoring:
 * - scheduledWeeklyQualityReport: Sunday 04:00 UTC
 * - getCalibrationReport: HTTP GET endpoint
 * - getForecastCapabilities: HTTP GET endpoint
 * 
 * All endpoints are READ-ONLY - they measure but do not modify.
 */

import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';

import {
  computeCalibrationFromBrierScores,
  storeCalibrationReport,
  loadLatestCalibration,
  getRegionsWithScores,
  assessCalibrationQuality,
  // A) Rollups
  storeCalibrationRollups,
  // B) Weekly snapshots
  computeAndStoreWeeklySnapshots,
} from './calibration';

import {
  computeCapabilities,
  storeCapabilities,
  loadLatestCapabilities,
  getCapabilityStatus,
  getFeatureRequirements,
} from './capability';

import {
  getExtensionStatusSummary,
  getExtensionRequirements,
  // C) Extension skip audit
  recordAllSkippedExtensions,
  getExtensionSkipSummary,
} from './extension-registry';

import { CapabilityReadiness } from './types';

// Initialize admin if needed
if (!admin.apps.length) {
  admin.initializeApp();
}

// ============================================================
// SCHEDULED FUNCTION
// ============================================================

/**
 * Weekly quality report job.
 * 
 * Schedule: Every Sunday at 04:00 UTC (1 hour after backtest)
 * 
 * This timing ensures:
 * - Backtest has completed (03:00 UTC)
 * - Fresh Brier scores are available
 * - Calibration reflects latest data
 * 
 * Enhancements:
 * - (A) Stores weekly/monthly rollups
 * - (B) Computes weekly snapshots for stableWeeks
 * - (C) Records skipped extensions for audit
 */
export const scheduledWeeklyQualityReport = onSchedule(
  {
    schedule: 'every sunday 04:00',
    timeZone: 'UTC',
    memory: '512MiB',
    timeoutSeconds: 300,
  },
  async (event) => {
    logger.info('[WeeklyQuality] Starting scheduled quality report');
    const startTime = Date.now();
    
    const status = {
      startedAt: startTime,
      calibrationGlobal: false,
      calibrationRegions: 0,
      weeklySnapshots: 0,
      rollups: false,
      capabilities: false,
      skippedExtensions: 0,
      errors: [] as string[],
    };
    
    try {
      // 1. Compute global calibration
      logger.info('[WeeklyQuality] Computing global calibration...');
      const globalCalibration = await computeCalibrationFromBrierScores();
      await storeCalibrationReport(globalCalibration, true);
      status.calibrationGlobal = true;
      
      const qualityAssessment = assessCalibrationQuality(globalCalibration);
      logger.info(`[WeeklyQuality] Global calibration: ${qualityAssessment.quality} - ${qualityAssessment.reason}`);
      
      // 1b. (A) Store weekly/monthly rollups
      try {
        await storeCalibrationRollups(globalCalibration);
        status.rollups = true;
        logger.info('[WeeklyQuality] Stored weekly/monthly rollups');
      } catch (rollupError: any) {
        logger.warn(`[WeeklyQuality] Failed to store rollups: ${rollupError.message}`);
        status.errors.push(`Rollups: ${rollupError.message}`);
      }
      
      // 1c. (B) Compute and store weekly snapshots for stableWeeks
      try {
        const weeklySnapshots = await computeAndStoreWeeklySnapshots(8);
        status.weeklySnapshots = weeklySnapshots.length;
        logger.info(`[WeeklyQuality] Stored ${weeklySnapshots.length} weekly snapshots`);
      } catch (weeklyError: any) {
        logger.warn(`[WeeklyQuality] Failed to compute weekly snapshots: ${weeklyError.message}`);
        status.errors.push(`WeeklySnapshots: ${weeklyError.message}`);
      }
      
      // 2. Compute per-region calibration
      logger.info('[WeeklyQuality] Computing per-region calibration...');
      const regions = await getRegionsWithScores();
      
      for (const region of regions) {
        try {
          const regionCalibration = await computeCalibrationFromBrierScores({ region });
          if (regionCalibration.sampleSize > 0) {
            await storeCalibrationReport(regionCalibration, false);
            status.calibrationRegions++;
          }
        } catch (error: any) {
          logger.warn(`[WeeklyQuality] Failed to compute calibration for ${region}: ${error.message}`);
          status.errors.push(`${region}: ${error.message}`);
        }
      }
      
      logger.info(`[WeeklyQuality] Computed calibration for ${status.calibrationRegions} regions`);
      
      // 3. Compute capabilities snapshot
      logger.info('[WeeklyQuality] Computing capabilities snapshot...');
      const capabilities = await computeCapabilities();
      await storeCapabilities(capabilities);
      status.capabilities = true;
      
      const capStatus = getCapabilityStatus(capabilities);
      logger.info(`[WeeklyQuality] Capabilities: ${capStatus.summary}`);
      
      // 3b. (C) Record skipped extensions for audit
      try {
        const skipped = await recordAllSkippedExtensions(capabilities);
        status.skippedExtensions = skipped;
        if (skipped > 0) {
          logger.info(`[WeeklyQuality] Recorded ${skipped} skipped extensions`);
        }
      } catch (skipError: any) {
        logger.warn(`[WeeklyQuality] Failed to record skipped extensions: ${skipError.message}`);
        status.errors.push(`SkipAudit: ${skipError.message}`);
      }
      
    } catch (error: any) {
      logger.error(`[WeeklyQuality] Fatal error: ${error.message}`);
      status.errors.push(`Fatal: ${error.message}`);
    }
    
    // 4. Store run status
    const duration = Date.now() - startTime;
    const runStatus = {
      ...status,
      completedAt: Date.now(),
      duration,
      success: status.calibrationGlobal && status.capabilities,
    };
    
    try {
      const db = admin.database();
      await db.ref('system/quality_reports/latest').set(runStatus);
      await db.ref('system/quality_reports/history').push({
        ...runStatus,
        archivedAt: Date.now(),
      });
    } catch (error: any) {
      logger.warn(`[WeeklyQuality] Failed to store run status: ${error.message}`);
    }
    
    logger.info(`[WeeklyQuality] Complete in ${duration}ms`);
  }
);

// ============================================================
// HTTP ENDPOINTS
// ============================================================

/**
 * Get calibration report.
 * 
 * GET /getCalibrationReport
 * Query params:
 * - region: (optional) Filter by region
 * - recompute: (optional) If 'true', recompute instead of loading cached
 */
export const getCalibrationReport = onRequest(
  {
    memory: '256MiB',
    timeoutSeconds: 60,
    cors: true,
  },
  async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }
    
    try {
      const region = req.query.region as string | undefined;
      const recompute = req.query.recompute === 'true';
      
      let report;
      
      if (recompute) {
        logger.info(`[CalibrationReport] Recomputing calibration (region=${region || 'global'})`);
        report = await computeCalibrationFromBrierScores({ region });
      } else {
        logger.info(`[CalibrationReport] Loading cached calibration (region=${region || 'global'})`);
        report = await loadLatestCalibration(region);
        
        if (!report) {
          // Compute if no cached report
          logger.info('[CalibrationReport] No cached report, computing...');
          report = await computeCalibrationFromBrierScores({ region });
        }
      }
      
      // Add quality assessment
      const quality = assessCalibrationQuality(report);
      
      res.json({
        ok: true,
        report,
        quality,
        cached: !recompute && !!report,
      });
      
    } catch (error: any) {
      logger.error(`[CalibrationReport] Error: ${error.message}`);
      res.status(500).json({
        ok: false,
        error: error.message,
      });
    }
  }
);

/**
 * Get forecast capabilities.
 * 
 * GET /getForecastCapabilities
 * Query params:
 * - recompute: (optional) If 'true', recompute instead of loading cached
 * - detail: (optional) If 'true', include extension requirements
 */
export const getForecastCapabilities = onRequest(
  {
    memory: '256MiB',
    timeoutSeconds: 60,
    cors: true,
  },
  async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }
    
    try {
      const recompute = req.query.recompute === 'true';
      const includeDetail = req.query.detail === 'true';
      
      let capabilities;
      
      if (recompute) {
        logger.info('[ForecastCapabilities] Recomputing capabilities');
        capabilities = await computeCapabilities();
      } else {
        logger.info('[ForecastCapabilities] Loading cached capabilities');
        capabilities = await loadLatestCapabilities();
        
        if (!capabilities) {
          logger.info('[ForecastCapabilities] No cached capabilities, computing...');
          capabilities = await computeCapabilities();
        }
      }
      
      // Add status summary
      const status = getCapabilityStatus(capabilities);
      
      // Build response
      const response: Record<string, unknown> = {
        ok: true,
        capabilities,
        status,
        cached: !recompute && !!capabilities,
      };
      
      // Add extension details if requested
      if (includeDetail) {
        response.extensions = getExtensionStatusSummary(capabilities);
        response.extensionRequirements = getExtensionRequirements(capabilities);
        
        // Add per-feature requirements
        const featureDetails: Record<string, unknown> = {};
        const featureKeys = Object.keys(capabilities.readiness) as (keyof CapabilityReadiness)[];
        
        for (const feature of featureKeys) {
          featureDetails[feature] = getFeatureRequirements(feature, capabilities);
        }
        
        response.featureDetails = featureDetails;
      }
      
      res.json(response);
      
    } catch (error: any) {
      logger.error(`[ForecastCapabilities] Error: ${error.message}`);
      res.status(500).json({
        ok: false,
        error: error.message,
      });
    }
  }
);

/**
 * Manual trigger for quality report (for testing).
 * 
 * POST /triggerQualityReport
 */
export const triggerQualityReport = onRequest(
  {
    memory: '512MiB',
    timeoutSeconds: 300,
    cors: true,
  },
  async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }
    
    logger.info('[TriggerQuality] Manual quality report triggered');
    const startTime = Date.now();
    
    try {
      // 1. Compute global calibration
      const globalCalibration = await computeCalibrationFromBrierScores();
      await storeCalibrationReport(globalCalibration, true);
      
      // 2. Compute per-region calibration
      const regions = await getRegionsWithScores();
      const regionResults: Record<string, { sampleSize: number; ece: number | null }> = {};
      
      for (const region of regions) {
        const regionCalibration = await computeCalibrationFromBrierScores({ region });
        if (regionCalibration.sampleSize > 0) {
          await storeCalibrationReport(regionCalibration, false);
          regionResults[region] = {
            sampleSize: regionCalibration.sampleSize,
            ece: regionCalibration.ece,
          };
        }
      }
      
      // 3. Compute capabilities
      const capabilities = await computeCapabilities();
      await storeCapabilities(capabilities);
      
      const duration = Date.now() - startTime;
      
      res.json({
        ok: true,
        duration,
        globalCalibration: {
          sampleSize: globalCalibration.sampleSize,
          ece: globalCalibration.ece,
          mce: globalCalibration.mce,
          quality: assessCalibrationQuality(globalCalibration),
        },
        regionCalibration: regionResults,
        capabilities: {
          resolvedPredictions: capabilities.resolvedPredictions,
          resolvedMarkets: capabilities.resolvedMarkets,
          readiness: capabilities.readiness,
          status: getCapabilityStatus(capabilities),
        },
      });
      
    } catch (error: any) {
      logger.error(`[TriggerQuality] Error: ${error.message}`);
      res.status(500).json({
        ok: false,
        error: error.message,
      });
    }
  }
);

/**
 * Get quality report run history.
 * 
 * GET /getQualityReportHistory
 */
export const getQualityReportHistory = onRequest(
  {
    memory: '128MiB',
    timeoutSeconds: 30,
    cors: true,
  },
  async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }
    
    try {
      const db = admin.database();
      const limit = parseInt(req.query.limit as string) || 10;
      
      // Get latest status
      const latestSnap = await db.ref('system/quality_reports/latest').once('value');
      const latest = latestSnap.val();
      
      // Get history
      const historySnap = await db.ref('system/quality_reports/history')
        .orderByChild('archivedAt')
        .limitToLast(limit)
        .once('value');
      
      const historyData = historySnap.val() || {};
      const history = Object.values(historyData)
        .sort((a: any, b: any) => (b.archivedAt || 0) - (a.archivedAt || 0));
      
      res.json({
        ok: true,
        latest,
        history,
      });
      
    } catch (error: any) {
      res.status(500).json({
        ok: false,
        error: error.message,
      });
    }
  }
);
