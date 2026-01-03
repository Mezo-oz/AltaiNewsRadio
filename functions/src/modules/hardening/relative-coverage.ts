/**
 * Relative Coverage Computation
 * 
 * PRESENTATION-LAYER normalization for "Coverage" display.
 * Answers: "How well covered is this market compared to similar events?"
 * 
 * INVARIANT: Does NOT affect probability computation
 * INVARIANT: Does NOT affect abstention logic
 * INVARIANT: Does NOT introduce learning or ML
 * INVARIANT: Does NOT auto-inflate coverage
 * INVARIANT: All normalization is deterministic and auditable
 * 
 * @version 1.0
 */

import { logger } from 'firebase-functions';
import { MarketClass } from './market-ontology';

// ============================================================
// TYPES
// ============================================================

export type CoverageBand = 'LOW' | 'MEDIUM' | 'HIGH';

export interface CoverageInput {
  signalCount: number;
  recencyHours: number;
  sourceDiversity: number;
  avgSourceReliability: number;
}

export interface RelativeCoverageResult {
  band: CoverageBand;
  percentile: number;
  score: number;
  marketClass: MarketClass;
  region?: string;
  provisional: boolean;
  auditLog: string[];
}

export interface CoverageSnapshot {
  coverage: {
    band: CoverageBand;
    percentile: number;
    score: number;
    marketClass: string;
    region?: string;
    provisional: boolean;
  };
}

interface BaselineEntry {
  score: number;
  timestamp: number;
}

// ============================================================
// CONFIGURATION (Fixed Constants - DO NOT tune dynamically)
// ============================================================

const COVERAGE_CAPS = {
  signalCount: 20,       // Max signals to consider
  recencyHours: 72,      // Decay window
  sourceDiversity: 5     // Max unique canonical sources
} as const;

const COVERAGE_WEIGHTS = {
  signal: 0.4,
  recency: 0.3,
  diversity: 0.2,
  reliability: 0.1
} as const;

const BAND_THRESHOLDS = {
  HIGH: 70,    // percentile >= 70
  MEDIUM: 35   // percentile >= 35, < 70
  // LOW: percentile < 35
} as const;

const MIN_HISTORICAL_POINTS = 10;

// ============================================================
// BASELINE STORAGE (In-Memory Rolling Window)
// ============================================================

// Structure: Map<"marketClass:region", BaselineEntry[]>
const coverageBaselines: Map<string, BaselineEntry[]> = new Map();
const MAX_BASELINE_ENTRIES = 100;
const BASELINE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function getBaselineKey(marketClass: MarketClass, region?: string): string {
  return region ? `${marketClass}:${region.toLowerCase()}` : marketClass;
}

function getBaseline(marketClass: MarketClass, region?: string): BaselineEntry[] {
  // Try specific key first
  const specificKey = getBaselineKey(marketClass, region);
  let entries = coverageBaselines.get(specificKey);
  
  // Fall back to class-only if region-specific has too few entries
  if (!entries || entries.length < MIN_HISTORICAL_POINTS) {
    const classKey = marketClass;
    entries = coverageBaselines.get(classKey) || [];
  }
  
  return entries;
}

function recordBaseline(marketClass: MarketClass, region: string | undefined, score: number): void {
  const specificKey = getBaselineKey(marketClass, region);
  const classKey = marketClass;
  const entry: BaselineEntry = { score, timestamp: Date.now() };
  
  // Record in specific bucket
  const specificEntries = coverageBaselines.get(specificKey) || [];
  specificEntries.push(entry);
  
  // Prune old entries
  const cutoff = Date.now() - BASELINE_RETENTION_MS;
  const pruned = specificEntries
    .filter(e => e.timestamp > cutoff)
    .slice(-MAX_BASELINE_ENTRIES);
  coverageBaselines.set(specificKey, pruned);
  
  // Also record in class-only bucket (for fallback)
  if (region) {
    const classEntries = coverageBaselines.get(classKey) || [];
    classEntries.push(entry);
    const classPruned = classEntries
      .filter(e => e.timestamp > cutoff)
      .slice(-MAX_BASELINE_ENTRIES);
    coverageBaselines.set(classKey, classPruned);
  }
}

// ============================================================
// COVERAGE SCORE COMPUTATION (Internal Only)
// ============================================================

/**
 * Compute raw coverage score.
 * 
 * Normalizes each term to [0,1] using fixed caps.
 * Returns scalar coverageScore ∈ [0,1]
 * 
 * DEFENSIVE: Guards against undefined/NaN inputs
 */
export function computeCoverageScore(input: CoverageInput): number {
  // Defensive: ensure input exists and has valid values
  if (!input) {
    logger.warn('[RelativeCoverage] computeCoverageScore called with undefined input');
    return 0;
  }
  
  // Defensive: coerce to valid numbers, default to 0
  const signalCount = typeof input.signalCount === 'number' && !isNaN(input.signalCount) 
    ? Math.max(0, input.signalCount) 
    : 0;
  const recencyHours = typeof input.recencyHours === 'number' && !isNaN(input.recencyHours)
    ? Math.max(0, input.recencyHours)
    : 0;
  const sourceDiversity = typeof input.sourceDiversity === 'number' && !isNaN(input.sourceDiversity)
    ? Math.max(0, input.sourceDiversity)
    : 0;
  const avgSourceReliability = typeof input.avgSourceReliability === 'number' && !isNaN(input.avgSourceReliability)
    ? Math.max(0, Math.min(1, input.avgSourceReliability))
    : 0;
  
  // Normalize signal count (capped at 20)
  const signalNorm = Math.min(signalCount / COVERAGE_CAPS.signalCount, 1);
  
  // Normalize recency (exponential decay over 72h)
  // More recent = higher score
  const recencyNorm = Math.exp(-recencyHours / COVERAGE_CAPS.recencyHours);
  
  // Normalize source diversity (capped at 5)
  const diversityNorm = Math.min(sourceDiversity / COVERAGE_CAPS.sourceDiversity, 1);
  
  // Reliability is already 0-1
  const reliabilityNorm = avgSourceReliability;
  
  // Weighted sum
  const score = 
    COVERAGE_WEIGHTS.signal * signalNorm +
    COVERAGE_WEIGHTS.recency * recencyNorm +
    COVERAGE_WEIGHTS.diversity * diversityNorm +
    COVERAGE_WEIGHTS.reliability * reliabilityNorm;
  
  return Math.min(Math.max(score, 0), 1);
}

// ============================================================
// RELATIVE PERCENTILE COMPUTATION
// ============================================================

/**
 * Compute percentile from historical baselines.
 */
function computePercentile(score: number, baselines: BaselineEntry[]): number {
  if (baselines.length === 0) return 50; // Default to median
  
  const scores = baselines.map(b => b.score).sort((a, b) => a - b);
  let belowCount = 0;
  
  for (const s of scores) {
    if (s < score) belowCount++;
    else break;
  }
  
  return Math.round((belowCount / scores.length) * 100);
}

/**
 * Map percentile to coverage band.
 */
function percentileToBand(percentile: number): CoverageBand {
  if (percentile >= BAND_THRESHOLDS.HIGH) return 'HIGH';
  if (percentile >= BAND_THRESHOLDS.MEDIUM) return 'MEDIUM';
  return 'LOW';
}

/**
 * Compute relative coverage compared to historical baselines.
 * 
 * INVARIANT: Does not affect probability computation
 * INVARIANT: Does not affect abstention logic
 * DEFENSIVE: Gracefully handles missing data, returns provisional results
 */
export function computeRelativeCoverage(params: {
  coverageScore: number;
  marketClass: MarketClass;
  region?: string;
}): RelativeCoverageResult {
  const auditLog: string[] = [];
  
  // ────────────────────────────────────────────────────────────
  // DEFENSIVE: Validate inputs
  // ────────────────────────────────────────────────────────────
  
  if (!params) {
    logger.warn('[RelativeCoverage] computeRelativeCoverage called with undefined params');
    return {
      band: 'LOW',
      percentile: 0,
      score: 0,
      marketClass: 'other',
      provisional: true,
      auditLog: ['ERROR: undefined params, returning default LOW']
    };
  }
  
  const coverageScore = typeof params.coverageScore === 'number' && !isNaN(params.coverageScore)
    ? Math.max(0, Math.min(1, params.coverageScore))
    : 0;
  
  // Defensive: ensure marketClass is valid, default to 'other'
  const validMarketClasses = [
    'leadership_change', 'military_escalation', 'ceasefire',
    'territorial_control', 'sanctions', 'diplomacy',
    'economic_shock', 'internal_unrest', 'other'
  ];
  const marketClass: MarketClass = validMarketClasses.includes(params.marketClass as string)
    ? params.marketClass
    : 'other';
  
  // Region is optional, normalize if present
  const region = params.region && typeof params.region === 'string' 
    ? params.region.trim().toLowerCase() 
    : undefined;
  
  auditLog.push(`Computing relative coverage for ${marketClass}${region ? `:${region}` : ''}`);
  auditLog.push(`Raw coverage score: ${coverageScore.toFixed(3)}`);
  
  // ────────────────────────────────────────────────────────────
  // GET HISTORICAL BASELINES (defensive)
  // ────────────────────────────────────────────────────────────
  
  let baselines: BaselineEntry[] = [];
  try {
    baselines = getBaseline(marketClass, region);
  } catch (e) {
    // If baseline retrieval fails, continue with empty array
    logger.warn('[RelativeCoverage] Failed to get baselines, using empty', {
      error: e instanceof Error ? e.message : String(e)
    });
    baselines = [];
  }
  
  // Defensive: ensure baselines is an array
  if (!Array.isArray(baselines)) {
    baselines = [];
  }
  
  auditLog.push(`Historical baseline entries: ${baselines.length}`);
  
  // ────────────────────────────────────────────────────────────
  // CHECK PROVISIONAL STATUS
  // ────────────────────────────────────────────────────────────
  
  const provisional = baselines.length < MIN_HISTORICAL_POINTS;
  if (provisional) {
    auditLog.push(`PROVISIONAL: Only ${baselines.length} historical points (min: ${MIN_HISTORICAL_POINTS})`);
  }
  
  // ────────────────────────────────────────────────────────────
  // COMPUTE PERCENTILE
  // ────────────────────────────────────────────────────────────
  
  let percentile: number;
  if (provisional) {
    // Use conservative thresholds for provisional
    // Map score directly to percentile with conservative bias
    percentile = Math.round(coverageScore * 60); // Max 60th percentile if provisional
    auditLog.push(`Provisional percentile (conservative): ${percentile}`);
  } else {
    percentile = computePercentile(coverageScore, baselines);
    auditLog.push(`Computed percentile: ${percentile}`);
  }
  
  // Defensive: ensure percentile is in valid range
  percentile = Math.max(0, Math.min(100, percentile));
  
  // ────────────────────────────────────────────────────────────
  // MAP TO BAND
  // ────────────────────────────────────────────────────────────
  
  const band = percentileToBand(percentile);
  auditLog.push(`Coverage band: ${band}`);
  
  // ────────────────────────────────────────────────────────────
  // RECORD FOR FUTURE BASELINES (defensive)
  // ────────────────────────────────────────────────────────────
  
  try {
    recordBaseline(marketClass, region, coverageScore);
  } catch (e) {
    // Don't fail if recording fails
    logger.warn('[RelativeCoverage] Failed to record baseline', {
      error: e instanceof Error ? e.message : String(e)
    });
  }
  
  // Log for audit
  logger.info('[RelativeCoverage] Computed', {
    marketClass,
    region,
    score: coverageScore,
    percentile,
    band,
    provisional,
    baselineSize: baselines.length
  });
  
  return {
    band,
    percentile,
    score: coverageScore,
    marketClass,
    region,
    provisional,
    auditLog
  };
}

// ============================================================
// FULL COVERAGE COMPUTATION (Combined)
// ============================================================

/**
 * Compute full relative coverage from raw inputs.
 * 
 * This is the main entry point for coverage computation.
 */
export function computeFullCoverage(params: {
  signalCount: number;
  recencyHours: number;
  sourceDiversity: number;
  avgSourceReliability: number;
  marketClass: MarketClass;
  region?: string;
}): RelativeCoverageResult {
  const { signalCount, recencyHours, sourceDiversity, avgSourceReliability, marketClass, region } = params;
  
  // Step 1: Compute raw score
  const coverageScore = computeCoverageScore({
    signalCount,
    recencyHours,
    sourceDiversity,
    avgSourceReliability
  });
  
  // Step 2: Compute relative coverage
  return computeRelativeCoverage({
    coverageScore,
    marketClass,
    region
  });
}

// ============================================================
// FALLBACK (Absolute Coverage)
// ============================================================

/**
 * Fallback to absolute coverage if relative cannot be computed.
 * 
 * Used for backward compatibility.
 */
export function computeAbsoluteCoverageFallback(input: CoverageInput): {
  band: CoverageBand;
  score: number;
  warning: string;
} {
  const score = computeCoverageScore(input);
  
  // Direct mapping based on score thresholds
  let band: CoverageBand;
  if (score >= 0.7) band = 'HIGH';
  else if (score >= 0.4) band = 'MEDIUM';
  else band = 'LOW';
  
  logger.warn('[RelativeCoverage] Using absolute fallback', { score, band });
  
  return {
    band,
    score,
    warning: 'Relative coverage unavailable; using absolute thresholds'
  };
}

// ============================================================
// SNAPSHOT GENERATION
// ============================================================

/**
 * Generate coverage snapshot for assessment output.
 */
export function generateCoverageSnapshot(result: RelativeCoverageResult): CoverageSnapshot {
  return {
    coverage: {
      band: result.band,
      percentile: result.percentile,
      score: result.score,
      marketClass: result.marketClass,
      region: result.region,
      provisional: result.provisional
    }
  };
}

// ============================================================
// UI HELPERS
// ============================================================

/**
 * Get tooltip text for coverage display.
 */
export function getCoverageTooltip(): string {
  return 'Relative to historical reporting for similar geopolitical events.';
}

/**
 * Get coverage band description.
 */
export function getCoverageBandDescription(band: CoverageBand): string {
  switch (band) {
    case 'HIGH':
      return 'Well-covered compared to similar events';
    case 'MEDIUM':
      return 'Average coverage for this type of event';
    case 'LOW':
      return 'Limited coverage relative to similar events';
  }
}

// ============================================================
// BASELINE MANAGEMENT
// ============================================================

/**
 * Seed baselines from historical data.
 * 
 * Call this at startup with historical assessment data.
 */
export function seedBaselines(historicalData: Array<{
  marketClass: MarketClass;
  region?: string;
  coverageScore: number;
  timestamp: number;
}>): void {
  let seeded = 0;
  
  for (const data of historicalData) {
    const key = getBaselineKey(data.marketClass, data.region);
    const entries = coverageBaselines.get(key) || [];
    entries.push({ score: data.coverageScore, timestamp: data.timestamp });
    coverageBaselines.set(key, entries.slice(-MAX_BASELINE_ENTRIES));
    seeded++;
  }
  
  logger.info('[RelativeCoverage] Seeded baselines', { count: seeded });
}

/**
 * Get baseline statistics for debugging.
 */
export function getBaselineStats(): Map<string, { count: number; avgScore: number }> {
  const stats = new Map<string, { count: number; avgScore: number }>();
  
  for (const [key, entries] of coverageBaselines.entries()) {
    const avgScore = entries.length > 0 
      ? entries.reduce((sum, e) => sum + e.score, 0) / entries.length 
      : 0;
    stats.set(key, { count: entries.length, avgScore });
  }
  
  return stats;
}

/**
 * Clear all baselines (for testing).
 */
export function clearBaselines(): void {
  coverageBaselines.clear();
  logger.info('[RelativeCoverage] Cleared all baselines');
}

// ============================================================
// EXPORTS
// ============================================================

export {
  COVERAGE_CAPS,
  COVERAGE_WEIGHTS,
  BAND_THRESHOLDS,
  MIN_HISTORICAL_POINTS
};
