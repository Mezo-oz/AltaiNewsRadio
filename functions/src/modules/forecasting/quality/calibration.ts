/**
 * CALIBRATION TRACKING
 * 
 * Computes calibration metrics from Brier score results.
 * This is READ-ONLY - it measures but does not correct.
 * 
 * Key metrics:
 * - ECE (Expected Calibration Error): Weighted average bucket error
 * - MCE (Maximum Calibration Error): Worst bucket error
 * 
 * Storage:
 * - system/calibration/latest/global
 * - system/calibration/latest/byRegion/{region}
 * - system/calibration/history/{pushId}
 */

import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';
import {
  CalibrationReportV1,
  CalibrationBucket,
  CalibrationFilters,
} from './types';
import { BrierResult } from '../score-resolved-market';

// ============================================================
// CONSTANTS
// ============================================================

/** Number of calibration buckets (deciles) */
const NUM_BUCKETS = 10;

/** Laplace smoothing pseudo-count for small samples */
const LAPLACE_PSEUDO_COUNT = 1;

/** Minimum samples per bucket for reliable calibration */
const MIN_SAMPLES_PER_BUCKET = 5;

/** Maximum history entries to keep */
const MAX_HISTORY_ENTRIES = 30;

/** Minimum samples per week for a week to count as "stable" */
export const MIN_WEEKLY_SAMPLE = 25;

/** Number of weeks to look back for weekly snapshots */
const WEEKLY_LOOKBACK = 8;

// ============================================================
// DATE HELPERS
// ============================================================

/**
 * Get ISO week string (YYYY-WW) using ISO week-year (not calendar year).
 * Correctly handles year boundaries per ISO 8601.
 */
export function getISOWeekString(timestamp: number): string {
  const date = new Date(timestamp);

  // Create UTC date without time
  const d = new Date(Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate()
  ));

  // ISO: week starts Monday, make Sunday = 7
  const dayNum = d.getUTCDay() || 7;

  // Shift to Thursday of this ISO week
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);

  // ISO week-year is the year of that Thursday
  const isoYear = d.getUTCFullYear();

  // Get first Thursday of ISO year
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const yearStartDay = yearStart.getUTCDay() || 7;
  yearStart.setUTCDate(yearStart.getUTCDate() + 4 - yearStartDay);

  // Compute week number
  const weekNo = Math.floor(
    (d.getTime() - yearStart.getTime()) / (7 * 24 * 60 * 60 * 1000)
  ) + 1;

  return `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
}


/**
 * Get month string (YYYY-MM) for a given timestamp.
 */
export function getMonthString(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getUTCFullYear();
  const month = (date.getUTCMonth() + 1).toString().padStart(2, '0');
  return `${year}-${month}`;
}

/**
 * Get start of week (Monday 00:00:00 UTC) for a timestamp.
 */
function getWeekStart(timestamp: number): number {
  const date = new Date(timestamp);
  const day = date.getUTCDay();
  const diff = date.getUTCDate() - day + (day === 0 ? -6 : 1); // Adjust for Monday start
  const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), diff, 0, 0, 0, 0));
  return monday.getTime();
}

/**
 * Get end of week (Sunday 23:59:59 UTC) for a timestamp.
 */
function getWeekEnd(timestamp: number): number {
  const weekStart = getWeekStart(timestamp);
  return weekStart + (7 * 24 * 60 * 60 * 1000) - 1;
}

// ============================================================
// DATA LOADING
// ============================================================

/**
 * Load all Brier scores, optionally filtered.
 */
async function loadBrierScores(
  filters: CalibrationFilters
): Promise<BrierResult[]> {
  const db = admin.database();
  let path = 'brier_scores';
  
  if (filters.region) {
    path = `brier_scores/${filters.region}`;
  }
  
  const snapshot = await db.ref(path).once('value');
  const data = snapshot.val();
  
  if (!data) {
    return [];
  }
  
  const results: BrierResult[] = [];
  
  // Handle nested structure: brier_scores/{region}/{marketId}/{hash}
  const processMarkets = (markets: Record<string, any>) => {
    for (const marketId of Object.keys(markets)) {
      const hashes = markets[marketId];
      if (typeof hashes !== 'object') continue;
      
      for (const hash of Object.keys(hashes)) {
        const result = hashes[hash] as BrierResult;
        
        // Apply filters
        if (filters.since && result.scoredAt < filters.since) continue;
        if (filters.engineVersion && result.engineVersion !== filters.engineVersion) continue;
        
        results.push(result);
      }
    }
  };
  
  if (filters.region) {
    // data is {marketId: {hash: result}}
    processMarkets(data);
  } else {
    // data is {region: {marketId: {hash: result}}}
    for (const region of Object.keys(data)) {
      processMarkets(data[region]);
    }
  }
  
  return results;
}

// ============================================================
// BUCKETING
// ============================================================

/**
 * Assign a probability to its calibration bucket.
 * 
 * bucket = Math.min(9, Math.floor(p * 10))
 * 
 * This maps:
 * - [0.0, 0.1) → bucket 0
 * - [0.1, 0.2) → bucket 1
 * - ...
 * - [0.9, 1.0] → bucket 9
 */
function getBucketIndex(probability: number): number {
  return Math.min(NUM_BUCKETS - 1, Math.floor(probability * NUM_BUCKETS));
}

/**
 * Bucket Brier results into calibration buckets.
 */
function bucketResults(results: BrierResult[]): Map<number, BrierResult[]> {
  const buckets = new Map<number, BrierResult[]>();
  
  // Initialize all buckets
  for (let i = 0; i < NUM_BUCKETS; i++) {
    buckets.set(i, []);
  }
  
  // Assign results to buckets
  for (const result of results) {
    const bucketIdx = getBucketIndex(result.probability);
    buckets.get(bucketIdx)!.push(result);
  }
  
  return buckets;
}

// ============================================================
// CALIBRATION COMPUTATION
// ============================================================

/**
 * Compute average predicted probability in a bucket.
 */
function computePredictedAvg(results: BrierResult[]): number | null {
  if (results.length === 0) return null;
  const sum = results.reduce((acc, r) => acc + r.probability, 0);
  return sum / results.length;
}

/**
 * Compute actual resolution rate in a bucket.
 */
function computeActualRate(results: BrierResult[]): number | null {
  if (results.length === 0) return null;
  const yesCount = results.filter(r => r.outcome === 1).length;
  return yesCount / results.length;
}

/**
 * Compute Laplace-smoothed actual rate.
 * 
 * Smoothed = (yesCount + α) / (total + 2α)
 * 
 * This pulls extreme rates toward 0.5 when sample is small.
 */
function computeSmoothedActualRate(results: BrierResult[]): number | null {
  if (results.length === 0) return null;
  
  const yesCount = results.filter(r => r.outcome === 1).length;
  const total = results.length;
  const alpha = LAPLACE_PSEUDO_COUNT;
  
  return (yesCount + alpha) / (total + 2 * alpha);
}

/**
 * Build calibration bucket from results.
 */
function buildCalibrationBucket(
  bucketIdx: number,
  results: BrierResult[]
): CalibrationBucket {
  const bucket: CalibrationBucket = {
    bucket: bucketIdx / 10, // 0.0, 0.1, ..., 0.9
    count: results.length,
    predictedAvg: computePredictedAvg(results),
    actualRate: computeActualRate(results),
  };
  
  // Add smoothed rate for small samples
  if (results.length > 0 && results.length < MIN_SAMPLES_PER_BUCKET) {
    bucket.smoothedActualRate = computeSmoothedActualRate(results);
  }
  
  return bucket;
}

/**
 * Compute Expected Calibration Error (ECE).
 * 
 * ECE = Σ (count_i / total) * |predictedAvg_i - actualRate_i|
 * 
 * Weighted average of absolute calibration error per bucket.
 */
function computeECE(buckets: CalibrationBucket[], totalSamples: number): number | null {
  if (totalSamples === 0) return null;
  
  let ece = 0;
  for (const bucket of buckets) {
    if (bucket.count === 0 || bucket.predictedAvg === null || bucket.actualRate === null) {
      continue;
    }
    
    const weight = bucket.count / totalSamples;
    const error = Math.abs(bucket.predictedAvg - bucket.actualRate);
    ece += weight * error;
  }
  
  return ece;
}

/**
 * Compute Maximum Calibration Error (MCE).
 * 
 * MCE = max_i |predictedAvg_i - actualRate_i|
 * 
 * Worst-case bucket error.
 */
function computeMCE(buckets: CalibrationBucket[]): number | null {
  let mce: number | null = null;
  
  for (const bucket of buckets) {
    if (bucket.count === 0 || bucket.predictedAvg === null || bucket.actualRate === null) {
      continue;
    }
    
    const error = Math.abs(bucket.predictedAvg - bucket.actualRate);
    if (mce === null || error > mce) {
      mce = error;
    }
  }
  
  return mce;
}

// ============================================================
// PUBLIC API
// ============================================================

/**
 * Options for calibration computation.
 */
export interface CalibrationOptions {
  /** Filter by region (optional) */
  region?: string;
  
  /** Filter by engine version (optional) */
  engineVersion?: string;
  
  /** Only include predictions after this timestamp (optional) */
  since?: number;
}

/**
 * Compute calibration report from Brier scores.
 * 
 * This is the main entry point for calibration tracking.
 * 
 * @param opts - Filtering options
 * @returns Calibration report
 */
export async function computeCalibrationFromBrierScores(
  opts: CalibrationOptions = {}
): Promise<CalibrationReportV1> {
  const filters: CalibrationFilters = {
    region: opts.region,
    engineVersion: opts.engineVersion,
    since: opts.since,
  };
  
  logger.info(`[Calibration] Computing calibration with filters: ${JSON.stringify(filters)}`);
  
  // Load Brier scores
  const results = await loadBrierScores(filters);
  logger.info(`[Calibration] Loaded ${results.length} Brier scores`);
  
  // Bucket results
  const bucketedResults = bucketResults(results);
  
  // Build calibration buckets
  const calibrationBuckets: CalibrationBucket[] = [];
  for (let i = 0; i < NUM_BUCKETS; i++) {
    const bucketResults = bucketedResults.get(i) || [];
    calibrationBuckets.push(buildCalibrationBucket(i, bucketResults));
  }
  
  // Compute metrics
  const totalSamples = results.length;
  const ece = computeECE(calibrationBuckets, totalSamples);
  const mce = computeMCE(calibrationBuckets);
  
  logger.info(`[Calibration] ECE: ${ece?.toFixed(4) ?? 'N/A'}, MCE: ${mce?.toFixed(4) ?? 'N/A'}, samples: ${totalSamples}`);
  
  // Build report
  const report: CalibrationReportV1 = {
    schemaVersion: 1,
    generatedAt: Date.now(),
    sampleSize: totalSamples,
    ece,
    mce,
    buckets: calibrationBuckets,
    filters,
  };
  
  return report;
}

// ============================================================
// STORAGE
// ============================================================

/**
 * Store calibration report to Firebase.
 */
export async function storeCalibrationReport(
  report: CalibrationReportV1,
  isGlobal: boolean = true
): Promise<void> {
  const db = admin.database();
  
  // Determine path
  const latestPath = isGlobal
    ? 'system/calibration/latest/global'
    : `system/calibration/latest/byRegion/${report.filters.region}`;
  
  // Store latest
  await db.ref(latestPath).set(report);
  logger.info(`[Calibration] Stored latest report at ${latestPath}`);
  
  // Append to history (global only)
  if (isGlobal) {
    const historyRef = db.ref('system/calibration/history');
    await historyRef.push({
      ...report,
      archivedAt: Date.now(),
    });
    
    // Prune old history
    await pruneHistory(historyRef, MAX_HISTORY_ENTRIES);
  }
}

/**
 * Load latest calibration report.
 */
export async function loadLatestCalibration(
  region?: string
): Promise<CalibrationReportV1 | null> {
  const db = admin.database();
  
  const path = region
    ? `system/calibration/latest/byRegion/${region}`
    : 'system/calibration/latest/global';
  
  const snapshot = await db.ref(path).once('value');
  const data = snapshot.val();
  
  if (!data || data.schemaVersion !== 1) {
    return null;
  }
  
  return data as CalibrationReportV1;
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
    logger.info(`[Calibration] Pruned ${toDelete.length} old history entries`);
    
  } catch (error: any) {
    logger.warn(`[Calibration] Failed to prune history: ${error.message}`);
  }
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

/**
 * Get all regions that have Brier scores.
 */
export async function getRegionsWithScores(): Promise<string[]> {
  const db = admin.database();
  const snapshot = await db.ref('brier_scores').once('value');
  const data = snapshot.val();
  
  if (!data) return [];
  
  return Object.keys(data);
}

/**
 * Check if we have enough data for meaningful calibration.
 */
export function hasMinimumSamples(report: CalibrationReportV1, minSamples: number = 30): boolean {
  return report.sampleSize >= minSamples;
}

/**
 * Get calibration quality assessment.
 */
export function assessCalibrationQuality(report: CalibrationReportV1): {
  quality: 'excellent' | 'good' | 'fair' | 'poor' | 'insufficient';
  reason: string;
} {
  if (report.sampleSize < 30) {
    return { quality: 'insufficient', reason: 'Need at least 30 scored predictions' };
  }
  
  if (report.ece === null) {
    return { quality: 'insufficient', reason: 'Cannot compute ECE' };
  }
  
  if (report.ece <= 0.05) {
    return { quality: 'excellent', reason: `ECE ${(report.ece * 100).toFixed(1)}% is excellent` };
  }
  
  if (report.ece <= 0.08) {
    return { quality: 'good', reason: `ECE ${(report.ece * 100).toFixed(1)}% is good` };
  }
  
  if (report.ece <= 0.12) {
    return { quality: 'fair', reason: `ECE ${(report.ece * 100).toFixed(1)}% is fair` };
  }
  
  return { quality: 'poor', reason: `ECE ${(report.ece * 100).toFixed(1)}% needs improvement` };
}

// ============================================================
// ROLLUP STORAGE (A)
// 
// Weekly rollup: system/calibration/rollups/weekly/{YYYY-WW}
// Monthly rollup: system/calibration/rollups/monthly/{YYYY-MM}
// ============================================================

/**
 * Store calibration rollups (weekly and monthly).
 * 
 * These are overwritten each time - they represent the "current" snapshot
 * for that time period.
 */
export async function storeCalibrationRollups(
  report: CalibrationReportV1
): Promise<void> {
  const db = admin.database();
  const now = report.generatedAt;
  
  // Weekly rollup
  const weekKey = getISOWeekString(now);
  await db.ref(`system/calibration/rollups/weekly/${weekKey}`).set({
    ...report,
    rollupType: 'weekly',
    periodKey: weekKey,
  });
  
  // Monthly rollup
  const monthKey = getMonthString(now);
  await db.ref(`system/calibration/rollups/monthly/${monthKey}`).set({
    ...report,
    rollupType: 'monthly',
    periodKey: monthKey,
  });
  
  logger.info(`[Calibration] Stored rollups: weekly/${weekKey}, monthly/${monthKey}`);
}

/**
 * Load weekly rollup.
 */
export async function loadWeeklyRollup(
  weekKey: string
): Promise<CalibrationReportV1 | null> {
  const db = admin.database();
  const snapshot = await db.ref(`system/calibration/rollups/weekly/${weekKey}`).once('value');
  const data = snapshot.val();
  
  if (!data || data.schemaVersion !== 1) {
    return null;
  }
  
  return data as CalibrationReportV1;
}

/**
 * Load monthly rollup.
 */
export async function loadMonthlyRollup(
  monthKey: string
): Promise<CalibrationReportV1 | null> {
  const db = admin.database();
  const snapshot = await db.ref(`system/calibration/rollups/monthly/${monthKey}`).once('value');
  const data = snapshot.val();
  
  if (!data || data.schemaVersion !== 1) {
    return null;
  }
  
  return data as CalibrationReportV1;
}

// ============================================================
// WEEKLY SNAPSHOTS (B)
// 
// Storage: system/calibration/weekly/{YYYY-WW}
// Used for defensible stableWeeks calculation
// ============================================================

/**
 * Weekly calibration snapshot with sample requirements.
 */
export interface WeeklyCalibrationSnapshot {
  weekKey: string;
  report: CalibrationReportV1;
  meetsMinimumSample: boolean;
  isStable: boolean; // sampleSize >= MIN_WEEKLY_SAMPLE && ece <= threshold
}

/**
 * Compute and store calibration for a specific week.
 * 
 * @param weekKey - Week identifier (YYYY-WW)
 * @param since - Start of week timestamp
 * @param until - End of week timestamp
 */
export async function computeWeeklyCalibration(
  weekKey: string,
  since: number,
  until: number
): Promise<CalibrationReportV1> {
  // Load Brier scores within this week's window
  const allResults = await loadBrierScoresInRange(since, until);
  
  // Bucket and compute
  const bucketedResults = bucketResults(allResults);
  const calibrationBuckets: CalibrationBucket[] = [];
  
  for (let i = 0; i < NUM_BUCKETS; i++) {
    const results = bucketedResults.get(i) || [];
    calibrationBuckets.push(buildCalibrationBucket(i, results));
  }
  
  const totalSamples = allResults.length;
  const ece = computeECE(calibrationBuckets, totalSamples);
  const mce = computeMCE(calibrationBuckets);
  
  const report: CalibrationReportV1 = {
    schemaVersion: 1,
    generatedAt: Date.now(),
    sampleSize: totalSamples,
    ece,
    mce,
    buckets: calibrationBuckets,
    filters: {
      since,
    },
  };
  
  return report;
}

/**
 * Load Brier scores within a time range.
 */
async function loadBrierScoresInRange(
  since: number,
  until: number
): Promise<BrierResult[]> {
  const db = admin.database();
  const snapshot = await db.ref('brier_scores').once('value');
  const data = snapshot.val();
  
  if (!data) return [];
  
  const results: BrierResult[] = [];
  
  for (const region of Object.keys(data)) {
    const markets = data[region];
    if (typeof markets !== 'object') continue;
    
    for (const marketId of Object.keys(markets)) {
      const hashes = markets[marketId];
      if (typeof hashes !== 'object') continue;
      
      for (const hash of Object.keys(hashes)) {
        const result = hashes[hash] as BrierResult;
        
        // Check time range
        if (result.scoredAt >= since && result.scoredAt <= until) {
          results.push(result);
        }
      }
    }
  }
  
  return results;
}

/**
 * Store a weekly calibration snapshot.
 */
export async function storeWeeklySnapshot(
  weekKey: string,
  report: CalibrationReportV1
): Promise<void> {
  const db = admin.database();
  await db.ref(`system/calibration/weekly/${weekKey}`).set({
    ...report,
    weekKey,
    storedAt: Date.now(),
  });
  
  logger.debug(`[Calibration] Stored weekly snapshot: ${weekKey}`);
}

/**
 * Load a weekly calibration snapshot.
 */
export async function loadWeeklySnapshot(
  weekKey: string
): Promise<CalibrationReportV1 | null> {
  const db = admin.database();
  const snapshot = await db.ref(`system/calibration/weekly/${weekKey}`).once('value');
  const data = snapshot.val();
  
  if (!data || data.schemaVersion !== 1) {
    return null;
  }
  
  return data as CalibrationReportV1;
}

/**
 * Compute weekly snapshots for the last N weeks.
 * 
 * OPTIMIZED: Does ONE full scan of brier_scores and buckets by week,
 * instead of N separate scans.
 * 
 * Returns array from oldest to newest.
 */
export async function computeWeeklySnapshots(
  numWeeks: number = WEEKLY_LOOKBACK
): Promise<WeeklyCalibrationSnapshot[]> {
  const now = Date.now();
  
  // Calculate week boundaries
  const weekBoundaries: Array<{ weekKey: string; start: number; end: number }> = [];
  for (let i = numWeeks - 1; i >= 0; i--) {
    const weekOffset = i * 7 * 24 * 60 * 60 * 1000;
    const weekTimestamp = now - weekOffset;
    const weekKey = getISOWeekString(weekTimestamp);
    const weekStart = getWeekStart(weekTimestamp);
    const weekEnd = getWeekEnd(weekTimestamp);
    
    weekBoundaries.push({ weekKey, start: weekStart, end: weekEnd });
  }
  
  // Get earliest and latest boundaries for single scan
  const earliestStart = Math.min(...weekBoundaries.map(w => w.start));
  const latestEnd = Math.max(...weekBoundaries.map(w => w.end));
  
  // ONE full scan, bucket by week
  const allResults = await loadBrierScoresInRange(earliestStart, latestEnd);
  
  // Bucket results by week
  const resultsByWeek = new Map<string, BrierResult[]>();
  for (const boundary of weekBoundaries) {
    resultsByWeek.set(boundary.weekKey, []);
  }
  
  for (const result of allResults) {
    for (const boundary of weekBoundaries) {
      if (result.scoredAt >= boundary.start && result.scoredAt <= boundary.end) {
        resultsByWeek.get(boundary.weekKey)!.push(result);
        break; // A result belongs to only one week
      }
    }
  }
  
  // Build snapshots
  const snapshots: WeeklyCalibrationSnapshot[] = [];
  
  for (const boundary of weekBoundaries) {
    const weekResults = resultsByWeek.get(boundary.weekKey) || [];
    
    // Bucket and compute calibration
    const bucketedResults = bucketResults(weekResults);
    const calibrationBuckets: CalibrationBucket[] = [];
    
    for (let i = 0; i < NUM_BUCKETS; i++) {
      const results = bucketedResults.get(i) || [];
      calibrationBuckets.push(buildCalibrationBucket(i, results));
    }
    
    const totalSamples = weekResults.length;
    const ece = computeECE(calibrationBuckets, totalSamples);
    const mce = computeMCE(calibrationBuckets);
    
    const report: CalibrationReportV1 = {
      schemaVersion: 1,
      generatedAt: Date.now(),
      sampleSize: totalSamples,
      ece,
      mce,
      buckets: calibrationBuckets,
      filters: {
        since: boundary.start,
      },
    };
    
    snapshots.push({
      weekKey: boundary.weekKey,
      report,
      meetsMinimumSample: report.sampleSize >= MIN_WEEKLY_SAMPLE,
      isStable: false, // Will be set by caller with threshold
    });
  }
  
  return snapshots;
}

/**
 * Compute and store weekly snapshots, returning the snapshots.
 */
export async function computeAndStoreWeeklySnapshots(
  numWeeks: number = WEEKLY_LOOKBACK
): Promise<WeeklyCalibrationSnapshot[]> {
  const snapshots = await computeWeeklySnapshots(numWeeks);
  
  for (const snap of snapshots) {
    await storeWeeklySnapshot(snap.weekKey, snap.report);
  }
  
  logger.info(`[Calibration] Computed and stored ${snapshots.length} weekly snapshots`);
  
  return snapshots;
}

/**
 * Load existing weekly snapshots.
 */
export async function loadWeeklySnapshots(
  numWeeks: number = WEEKLY_LOOKBACK
): Promise<WeeklyCalibrationSnapshot[]> {
  const now = Date.now();
  const snapshots: WeeklyCalibrationSnapshot[] = [];
  
  for (let i = numWeeks - 1; i >= 0; i--) {
    const weekOffset = i * 7 * 24 * 60 * 60 * 1000;
    const weekTimestamp = now - weekOffset;
    const weekKey = getISOWeekString(weekTimestamp);
    
    const report = await loadWeeklySnapshot(weekKey);
    
    if (report) {
      snapshots.push({
        weekKey,
        report,
        meetsMinimumSample: report.sampleSize >= MIN_WEEKLY_SAMPLE,
        isStable: false,
      });
    }
  }
  
  return snapshots;
}

/**
 * Count consecutive stable weeks from most recent backwards.
 * 
 * A week is "stable" if:
 * - sampleSize >= MIN_WEEKLY_SAMPLE
 * - ece !== null && ece <= maxECE
 */
export function countStableWeeksFromSnapshots(
  snapshots: WeeklyCalibrationSnapshot[],
  maxECE: number
): number {
  // Snapshots should be oldest to newest, so reverse to count from most recent
  const reversed = [...snapshots].reverse();
  
  let stableCount = 0;
  
  for (const snap of reversed) {
    const { report, meetsMinimumSample } = snap;
    
    if (!meetsMinimumSample) {
      break; // Streak broken - insufficient sample
    }
    
    if (report.ece === null || report.ece > maxECE) {
      break; // Streak broken - ECE too high or missing
    }
    
    stableCount++;
  }
  
  return stableCount;
}
