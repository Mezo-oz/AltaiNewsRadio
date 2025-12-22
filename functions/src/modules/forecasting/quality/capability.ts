/**
 * CAPABILITY SNAPSHOT
 * 
 * Computes objective readiness metrics for advanced forecast features.
 * 
 * This module answers: "What can we safely enable given our current data?"
 * 
 * All gates are conservative - we'd rather disable a feature that could
 * work than enable one that could fail.
 * 
 * Storage:
 * - system/forecast_capabilities/latest
 * - system/forecast_capabilities/history/{pushId}
 */

import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';
import {
  ForecastCapabilitiesV1,
  CapabilityCalibration,
  CapabilityReadiness,
  CapabilityThresholds,
  DEFAULT_THRESHOLDS,
  FEATURE_THRESHOLDS,
  isForecastCapabilitiesV1,
} from './types';
import {
  computeCalibrationFromBrierScores,
  loadLatestCalibration,
  loadWeeklySnapshots,
  countStableWeeksFromSnapshots,
  MIN_WEEKLY_SAMPLE,
} from './calibration';

// ============================================================
// CONSTANTS
// ============================================================

/** Default lookback window in days */
const DEFAULT_WINDOW_DAYS = 90;

/** Maximum history entries to keep */
const MAX_HISTORY_ENTRIES = 30;

/** Number of weeks ECE must be stable for advanced features */
const REQUIRED_STABLE_WEEKS = 4;

// ============================================================
// DATA LOADING
// ============================================================

/**
 * Count total Brier results (resolved predictions).
 */
async function countBrierResults(since?: number): Promise<number> {
  const db = admin.database();
  const snapshot = await db.ref('brier_scores').once('value');
  const data = snapshot.val();
  
  if (!data) return 0;
  
  let count = 0;
  
  // Traverse: brier_scores/{region}/{marketId}/{hash}
  for (const region of Object.keys(data)) {
    const markets = data[region];
    if (typeof markets !== 'object') continue;
    
    for (const marketId of Object.keys(markets)) {
      const hashes = markets[marketId];
      if (typeof hashes !== 'object') continue;
      
      for (const hash of Object.keys(hashes)) {
        const result = hashes[hash];
        
        // Apply time filter if specified
        if (since && result.scoredAt < since) continue;
        
        count++;
      }
    }
  }
  
  return count;
}

/**
 * Count unique resolved markets.
 */
async function countResolvedMarkets(since?: number): Promise<number> {
  const db = admin.database();
  const snapshot = await db.ref('brier_scores').once('value');
  const data = snapshot.val();
  
  if (!data) return 0;
  
  const marketKeys = new Set<string>();
  
  // Traverse: brier_scores/{region}/{marketId}/{hash}
  for (const region of Object.keys(data)) {
    const markets = data[region];
    if (typeof markets !== 'object') continue;
    
    for (const marketId of Object.keys(markets)) {
      const hashes = markets[marketId];
      if (typeof hashes !== 'object') continue;
      
      // Check if any result is within time window
      let hasRecentResult = !since; // If no filter, include all
      
      if (since) {
        for (const hash of Object.keys(hashes)) {
          const result = hashes[hash];
          if (result.scoredAt >= since) {
            hasRecentResult = true;
            break;
          }
        }
      }
      
      if (hasRecentResult) {
        marketKeys.add(`${region}/${marketId}`);
      }
    }
  }
  
  return marketKeys.size;
}

/**
 * Count consecutive stable weeks using weekly snapshots.
 * 
 * A week is "stable" only if:
 * - sampleSize >= MIN_WEEKLY_SAMPLE (25)
 * - ece !== null && ece <= threshold
 * 
 * This is more defensible than using arbitrary history entries.
 */
async function countStableWeeks(threshold: number): Promise<number> {
  // Load weekly snapshots (last 8 weeks)
  const snapshots = await loadWeeklySnapshots(8);
  
  if (snapshots.length === 0) {
    logger.debug('[Capability] No weekly snapshots available for stableWeeks');
    return 0;
  }
  
  // Count consecutive stable weeks from most recent
  const stableWeeks = countStableWeeksFromSnapshots(snapshots, threshold);
  
  logger.debug(`[Capability] stableWeeks=${stableWeeks} from ${snapshots.length} weekly snapshots`);
  
  return stableWeeks;
}

// ============================================================
// READINESS COMPUTATION
// ============================================================

/**
 * Compute readiness flags based on data and calibration.
 */
function computeReadiness(
  resolvedPredictions: number,
  ece: number | null,
  stableWeeks: number,
  thresholds: CapabilityThresholds
): CapabilityReadiness {
  // Smoothing: Just need enough predictions
  const allowSmoothing = resolvedPredictions >= FEATURE_THRESHOLDS.smoothing.minPredictions;
  
  // Regime Detection: Need predictions + good ECE
  const allowRegimeDetection = 
    resolvedPredictions >= thresholds.minResolvedPredictionsForRegime &&
    ece !== null &&
    ece <= FEATURE_THRESHOLDS.regimeDetection.maxECE;
  
  // Simulation Bounds: Need more predictions + better ECE
  const allowSimulationBounds = 
    resolvedPredictions >= thresholds.minResolvedPredictionsForSimulation &&
    ece !== null &&
    ece <= FEATURE_THRESHOLDS.simulationBounds.maxECE;
  
  // Neural Flags: Need most predictions + best ECE
  const allowNeuralFlags = 
    resolvedPredictions >= thresholds.minResolvedPredictionsForNeural &&
    ece !== null &&
    ece <= FEATURE_THRESHOLDS.neuralFlags.maxECE;
  
  // Calibration Correction: NOT YET IMPLEMENTED
  // This would require stable weeks and very good ECE
  const allowCalibrationCorrection = false;
  
  return {
    allowSmoothing,
    allowRegimeDetection,
    allowSimulationBounds,
    allowNeuralFlags,
    allowCalibrationCorrection,
  };
}

// ============================================================
// PUBLIC API
// ============================================================

/**
 * Options for capability computation.
 */
export interface CapabilityOptions {
  /** Lookback window in days (default 90) */
  windowDays?: number;
  
  /** Custom thresholds (default uses conservative values) */
  thresholds?: Partial<CapabilityThresholds>;
}

/**
 * Compute capability snapshot from current data.
 * 
 * This is the main entry point for capability assessment.
 * 
 * @param opts - Options for computation
 * @returns Capabilities snapshot
 */
export async function computeCapabilities(
  opts: CapabilityOptions = {}
): Promise<ForecastCapabilitiesV1> {
  const windowDays = opts.windowDays ?? DEFAULT_WINDOW_DAYS;
  const thresholds: CapabilityThresholds = {
    ...DEFAULT_THRESHOLDS,
    ...opts.thresholds,
  };
  
  const since = Date.now() - (windowDays * 24 * 60 * 60 * 1000);
  
  logger.info(`[Capability] Computing capabilities with ${windowDays} day window`);
  
  // Count data
  const resolvedPredictions = await countBrierResults(since);
  const resolvedMarkets = await countResolvedMarkets(since);
  
  logger.info(`[Capability] Found ${resolvedPredictions} predictions, ${resolvedMarkets} markets`);
  
  // Get latest calibration
  const calibrationReport = await loadLatestCalibration();
  const ece = calibrationReport?.ece ?? null;
  const mce = calibrationReport?.mce ?? null;
  
  // Count stable weeks
  const stableWeeks = await countStableWeeks(thresholds.maxECEForAdvanced);
  
  logger.info(`[Capability] ECE: ${ece?.toFixed(4) ?? 'N/A'}, stable weeks: ${stableWeeks}`);
  
  // Compute readiness
  const readiness = computeReadiness(resolvedPredictions, ece, stableWeeks, thresholds);
  
  logger.info(`[Capability] Readiness: smoothing=${readiness.allowSmoothing}, regime=${readiness.allowRegimeDetection}, sim=${readiness.allowSimulationBounds}, neural=${readiness.allowNeuralFlags}`);
  
  // Build snapshot
  const capabilities: ForecastCapabilitiesV1 = {
    schemaVersion: 1,
    computedAt: Date.now(),
    resolvedPredictions,
    resolvedMarkets,
    windowDays,
    calibration: {
      ece,
      mce,
      stableWeeks,
    },
    readiness,
    thresholds,
  };
  
  return capabilities;
}

// ============================================================
// STORAGE
// ============================================================

/**
 * Store capabilities snapshot to Firebase.
 */
export async function storeCapabilities(
  capabilities: ForecastCapabilitiesV1
): Promise<void> {
  const db = admin.database();
  
  // Store latest
  await db.ref('system/forecast_capabilities/latest').set(capabilities);
  logger.info('[Capability] Stored latest capabilities');
  
  // Append to history
  const historyRef = db.ref('system/forecast_capabilities/history');
  await historyRef.push({
    ...capabilities,
    archivedAt: Date.now(),
  });
  
  // Prune old history
  await pruneHistory(historyRef, MAX_HISTORY_ENTRIES);
}

/**
 * Load latest capabilities snapshot.
 */
export async function loadLatestCapabilities(): Promise<ForecastCapabilitiesV1 | null> {
  const db = admin.database();
  
  const snapshot = await db.ref('system/forecast_capabilities/latest').once('value');
  const data = snapshot.val();
  
  if (!data || !isForecastCapabilitiesV1(data)) {
    return null;
  }
  
  return data;
}

/**
 * Prune history to keep only the most recent entries.
 */
async function pruneHistory(
  historyRef: admin.database.Reference,
  maxEntries: number
): Promise<void> {
  try {
    const snapshot = await historyRef.orderByChild('archivedAt').once('value');
    const history = snapshot.val();
    
    if (!history) return;
    
    const keys = Object.keys(history);
    if (keys.length <= maxEntries) return;
    
    // Sort by archivedAt and delete oldest
    const sorted = keys
      .map(k => ({ key: k, archivedAt: history[k].archivedAt || 0 }))
      .sort((a, b) => a.archivedAt - b.archivedAt);
    
    const toDelete = sorted.slice(0, keys.length - maxEntries);
    const updates: Record<string, null> = {};
    
    for (const entry of toDelete) {
      updates[entry.key] = null;
    }
    
    await historyRef.update(updates);
    logger.info(`[Capability] Pruned ${toDelete.length} old history entries`);
    
  } catch (error: any) {
    logger.warn(`[Capability] Failed to prune history: ${error.message}`);
  }
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

/**
 * Check if a specific feature is enabled.
 */
export function isFeatureEnabled(
  capabilities: ForecastCapabilitiesV1,
  feature: keyof CapabilityReadiness
): boolean {
  return capabilities.readiness[feature];
}

/**
 * Get human-readable status for capabilities.
 */
export function getCapabilityStatus(capabilities: ForecastCapabilitiesV1): {
  overall: 'mature' | 'growing' | 'nascent';
  enabledCount: number;
  totalFeatures: number;
  summary: string;
} {
  const readiness = capabilities.readiness;
  const features = Object.keys(readiness) as (keyof CapabilityReadiness)[];
  const enabledCount = features.filter(f => readiness[f]).length;
  const totalFeatures = features.length;
  
  let overall: 'mature' | 'growing' | 'nascent';
  let summary: string;
  
  if (enabledCount >= 4) {
    overall = 'mature';
    summary = `System is mature with ${enabledCount}/${totalFeatures} features enabled`;
  } else if (enabledCount >= 2) {
    overall = 'growing';
    summary = `System is growing with ${enabledCount}/${totalFeatures} features enabled`;
  } else {
    overall = 'nascent';
    summary = `System is nascent with ${enabledCount}/${totalFeatures} features enabled. Need more resolved predictions.`;
  }
  
  return {
    overall,
    enabledCount,
    totalFeatures,
    summary,
  };
}

/**
 * Get requirements for enabling a specific feature.
 */
export function getFeatureRequirements(
  feature: keyof CapabilityReadiness,
  current: ForecastCapabilitiesV1
): {
  isEnabled: boolean;
  requirements: string[];
  progress: string;
} {
  const readiness = current.readiness;
  const isEnabled = readiness[feature];
  const requirements: string[] = [];
  let progress = '';
  
  switch (feature) {
    case 'allowSmoothing':
      requirements.push(`Need ${FEATURE_THRESHOLDS.smoothing.minPredictions}+ predictions`);
      progress = `${current.resolvedPredictions}/${FEATURE_THRESHOLDS.smoothing.minPredictions} predictions`;
      break;
      
    case 'allowRegimeDetection':
      requirements.push(`Need ${FEATURE_THRESHOLDS.regimeDetection.minPredictions}+ predictions`);
      requirements.push(`Need ECE ≤ ${(FEATURE_THRESHOLDS.regimeDetection.maxECE * 100).toFixed(0)}%`);
      progress = `${current.resolvedPredictions}/${FEATURE_THRESHOLDS.regimeDetection.minPredictions} predictions, ECE: ${current.calibration.ece !== null ? (current.calibration.ece * 100).toFixed(1) + '%' : 'N/A'}`;
      break;
      
    case 'allowSimulationBounds':
      requirements.push(`Need ${FEATURE_THRESHOLDS.simulationBounds.minPredictions}+ predictions`);
      requirements.push(`Need ECE ≤ ${(FEATURE_THRESHOLDS.simulationBounds.maxECE * 100).toFixed(0)}%`);
      progress = `${current.resolvedPredictions}/${FEATURE_THRESHOLDS.simulationBounds.minPredictions} predictions, ECE: ${current.calibration.ece !== null ? (current.calibration.ece * 100).toFixed(1) + '%' : 'N/A'}`;
      break;
      
    case 'allowNeuralFlags':
      requirements.push(`Need ${FEATURE_THRESHOLDS.neuralFlags.minPredictions}+ predictions`);
      requirements.push(`Need ECE ≤ ${(FEATURE_THRESHOLDS.neuralFlags.maxECE * 100).toFixed(0)}%`);
      progress = `${current.resolvedPredictions}/${FEATURE_THRESHOLDS.neuralFlags.minPredictions} predictions, ECE: ${current.calibration.ece !== null ? (current.calibration.ece * 100).toFixed(1) + '%' : 'N/A'}`;
      break;
      
    case 'allowCalibrationCorrection':
      requirements.push('Feature not yet implemented');
      progress = 'Coming in future release';
      break;
  }
  
  return { isEnabled, requirements, progress };
}
