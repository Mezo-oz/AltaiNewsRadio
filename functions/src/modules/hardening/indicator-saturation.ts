/**
 * Indicator Saturation Tracking
 * 
 * DESCRIPTIVE ONLY - No auto-weighting, no learning
 * 
 * Purpose:
 * - Track how often indicators have fired recently
 * - Identify when an indicator is "saturated" (fired many times)
 * - Provide metadata for human analysts to interpret
 * 
 * INVARIANT: This module does NOT modify probabilities
 * INVARIANT: This module does NOT auto-weight indicators
 * INVARIANT: All data is descriptive metadata only
 * 
 * @version 1.0
 */

import { logger } from 'firebase-functions';

// ============================================================
// TYPES
// ============================================================

export type SaturationLevel = 'LOW' | 'MED' | 'HIGH';

export interface IndicatorObservation {
  indicatorId: string;
  observedAt: number;
  value: any;
  source?: string;
  context?: string;
}

export interface IndicatorSaturationMetadata {
  indicatorId: string;
  recentObservations: number;          // Count in lookback window
  baselineExpectation: number;         // Expected observations per window
  saturationLevel: SaturationLevel;
  observationWindow: number;           // Lookback window in ms
  lastObservedAt: number | null;
  firstObservedAt: number | null;
  observationRate: number;             // Observations per day
  isAnomalous: boolean;                // Significantly above/below baseline
  metadata: {
    computedAt: number;
    windowDays: number;
  };
}

export interface SaturationTracker {
  indicatorId: string;
  observations: IndicatorObservation[];
  baselineExpectation: number;
  windowMs: number;
}

// ============================================================
// CONFIGURATION
// ============================================================

// Default observation window (7 days)
const DEFAULT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

// Saturation thresholds (ratio of observations to baseline)
const SATURATION_THRESHOLDS = {
  LOW: 0.5,    // Less than 50% of baseline
  MED: 1.5,    // 50% to 150% of baseline
  HIGH: 1.5    // More than 150% of baseline
};

// Default baseline expectations per indicator type
const DEFAULT_BASELINES: Record<string, number> = {
  // Military indicators - expected to fire frequently in active conflict
  'military_activity': 10,
  'troop_movement': 5,
  'artillery_exchange': 15,
  'air_activity': 8,
  
  // Political indicators - expected less frequently
  'diplomatic_meeting': 2,
  'leadership_statement': 5,
  'policy_announcement': 1,
  'sanction_action': 1,
  
  // Economic indicators
  'trade_disruption': 2,
  'currency_movement': 3,
  'aid_package': 1,
  
  // Default
  'default': 5
};

// ============================================================
// IN-MEMORY TRACKING (Non-persistent)
// ============================================================

const observationStore: Map<string, IndicatorObservation[]> = new Map();

// ============================================================
// CORE FUNCTIONS
// ============================================================

/**
 * Record an indicator observation.
 * 
 * INVARIANT: Descriptive only - does not affect probabilities
 */
export function recordObservation(observation: IndicatorObservation): void {
  const { indicatorId } = observation;
  
  if (!observationStore.has(indicatorId)) {
    observationStore.set(indicatorId, []);
  }
  
  const observations = observationStore.get(indicatorId)!;
  observations.push({
    ...observation,
    observedAt: observation.observedAt || Date.now()
  });
  
  // Prune old observations (keep last 30 days)
  const cutoff = Date.now() - (30 * 24 * 60 * 60 * 1000);
  const pruned = observations.filter(o => o.observedAt > cutoff);
  observationStore.set(indicatorId, pruned);
  
  logger.info('[SaturationTracker] Recorded observation', {
    indicatorId,
    totalObservations: pruned.length
  });
}

/**
 * Get saturation metadata for an indicator.
 * 
 * INVARIANT: Returns descriptive data only
 * INVARIANT: Does not modify any weights or probabilities
 */
export function getIndicatorSaturation(
  indicatorId: string,
  windowMs: number = DEFAULT_WINDOW_MS
): IndicatorSaturationMetadata {
  const now = Date.now();
  const cutoff = now - windowMs;
  const windowDays = windowMs / (24 * 60 * 60 * 1000);
  
  // Get observations in window
  const allObservations = observationStore.get(indicatorId) || [];
  const recentObservations = allObservations.filter(o => o.observedAt > cutoff);
  
  // Get baseline expectation
  const indicatorType = indicatorId.split('_').slice(0, 2).join('_');
  const baselineExpectation = DEFAULT_BASELINES[indicatorType] || DEFAULT_BASELINES['default'];
  
  // Calculate saturation level
  const ratio = recentObservations.length / (baselineExpectation || 1);
  let saturationLevel: SaturationLevel;
  
  if (ratio < SATURATION_THRESHOLDS.LOW) {
    saturationLevel = 'LOW';
  } else if (ratio > SATURATION_THRESHOLDS.HIGH) {
    saturationLevel = 'HIGH';
  } else {
    saturationLevel = 'MED';
  }
  
  // Calculate observation rate (per day)
  const observationRate = recentObservations.length / windowDays;
  
  // Determine if anomalous (>2x or <0.25x baseline)
  const isAnomalous = ratio > 2.0 || ratio < 0.25;
  
  // Get first/last observation timestamps
  const sortedObservations = [...recentObservations].sort((a, b) => a.observedAt - b.observedAt);
  const firstObservedAt = sortedObservations[0]?.observedAt || null;
  const lastObservedAt = sortedObservations[sortedObservations.length - 1]?.observedAt || null;
  
  return {
    indicatorId,
    recentObservations: recentObservations.length,
    baselineExpectation,
    saturationLevel,
    observationWindow: windowMs,
    lastObservedAt,
    firstObservedAt,
    observationRate,
    isAnomalous,
    metadata: {
      computedAt: now,
      windowDays
    }
  };
}

/**
 * Get saturation metadata for multiple indicators.
 */
export function getMultipleIndicatorSaturation(
  indicatorIds: string[],
  windowMs: number = DEFAULT_WINDOW_MS
): Map<string, IndicatorSaturationMetadata> {
  const results = new Map<string, IndicatorSaturationMetadata>();
  
  for (const indicatorId of indicatorIds) {
    results.set(indicatorId, getIndicatorSaturation(indicatorId, windowMs));
  }
  
  return results;
}

/**
 * Get all saturated indicators (HIGH level).
 */
export function getSaturatedIndicators(windowMs: number = DEFAULT_WINDOW_MS): IndicatorSaturationMetadata[] {
  const saturated: IndicatorSaturationMetadata[] = [];
  
  for (const indicatorId of observationStore.keys()) {
    const metadata = getIndicatorSaturation(indicatorId, windowMs);
    if (metadata.saturationLevel === 'HIGH') {
      saturated.push(metadata);
    }
  }
  
  return saturated;
}

/**
 * Get all anomalous indicators.
 */
export function getAnomalousIndicators(windowMs: number = DEFAULT_WINDOW_MS): IndicatorSaturationMetadata[] {
  const anomalous: IndicatorSaturationMetadata[] = [];
  
  for (const indicatorId of observationStore.keys()) {
    const metadata = getIndicatorSaturation(indicatorId, windowMs);
    if (metadata.isAnomalous) {
      anomalous.push(metadata);
    }
  }
  
  return anomalous;
}

/**
 * Format saturation metadata for assessment audit.
 * 
 * INVARIANT: Descriptive only - for logging/display
 */
export function formatSaturationForAudit(
  saturationData: Map<string, IndicatorSaturationMetadata>
): string {
  const lines: string[] = ['=== INDICATOR SATURATION REPORT ==='];
  
  for (const [indicatorId, metadata] of saturationData.entries()) {
    const status = metadata.isAnomalous ? '⚠️ ANOMALOUS' : '✓';
    lines.push(
      `${status} ${indicatorId}: ${metadata.recentObservations}/${metadata.baselineExpectation} ` +
      `(${metadata.saturationLevel}) - ${metadata.observationRate.toFixed(1)}/day`
    );
  }
  
  return lines.join('\n');
}

/**
 * Clear all observations (for testing).
 */
export function clearAllObservations(): void {
  observationStore.clear();
  logger.info('[SaturationTracker] Cleared all observations');
}

/**
 * Set baseline expectation for an indicator type.
 */
export function setBaselineExpectation(indicatorType: string, expectation: number): void {
  DEFAULT_BASELINES[indicatorType] = expectation;
  logger.info('[SaturationTracker] Updated baseline', { indicatorType, expectation });
}

// ============================================================
// AUDIT EXPORT
// ============================================================

/**
 * Export saturation data for audit purposes.
 */
export function exportSaturationAudit(): {
  timestamp: number;
  indicators: IndicatorSaturationMetadata[];
  saturatedCount: number;
  anomalousCount: number;
} {
  const indicators: IndicatorSaturationMetadata[] = [];
  let saturatedCount = 0;
  let anomalousCount = 0;
  
  for (const indicatorId of observationStore.keys()) {
    const metadata = getIndicatorSaturation(indicatorId);
    indicators.push(metadata);
    
    if (metadata.saturationLevel === 'HIGH') saturatedCount++;
    if (metadata.isAnomalous) anomalousCount++;
  }
  
  return {
    timestamp: Date.now(),
    indicators,
    saturatedCount,
    anomalousCount
  };
}
