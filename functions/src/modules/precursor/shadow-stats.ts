/**
 * Shadow Statistics Module for Precursor Evidence Tier
 * 
 * ╔═══════════════════════════════════════════════════════════════════════════╗
 * ║  Shadow statistics are observational only. Any code that reads from       ║
 * ║  shadow namespaces during assessment execution is a critical bug.         ║
 * ╚═══════════════════════════════════════════════════════════════════════════╝
 * 
 * This module provides WRITE-ONLY logging for future offline analysis of
 * precursor tier effectiveness. It is a "flight data recorder" not a control system.
 * 
 * INVARIANTS:
 * - MUST be write-only
 * - MUST NEVER be read during assessment execution
 * - MUST NOT affect any assessment logic
 * - MUST be side-effect free
 * - MUST be easy to disable
 * 
 * If shadow stats were silently deleted tomorrow, the system would behave
 * exactly the same. That is the bar.
 * 
 * @version 1.0
 */

import { logger } from 'firebase-functions';
import { getDb } from '../../utils';
import type { EvidenceTier, PrecursorSignal, PrecursorBounds } from './types';

// ============================================================
// CONFIGURATION
// ============================================================

/**
 * Global flag to enable/disable shadow statistics.
 * Can be disabled without any effect on system behavior.
 */
export const SHADOW_STATS_ENABLED = true;

/**
 * Storage paths for shadow statistics.
 * These paths must NEVER be queried during assessment.
 */
export const SHADOW_PATHS = {
  /** Per-assessment precursor snapshots */
  PRECURSOR: '/system/shadow/precursor',
  
  /** Tier transition events */
  TIERS: '/system/shadow/tiers',
  
  /** Outcome reconciliation records */
  OUTCOMES: '/system/shadow/outcomes'
} as const;

// ============================================================
// SHADOW RECORD TYPES
// ============================================================

/**
 * Precursor snapshot record - logged once per assessment run.
 * Contains only aggregate statistics, no raw text or LLM outputs.
 */
export interface PrecursorSnapshotRecord {
  marketId: string;
  region: string;
  timestamp: string;
  runId: string;
  
  evidenceTier: EvidenceTier;
  marketClass: string;
  
  signalStats: {
    signalCount: number;
    signalTypes: Record<string, number>;
    avgCredibility: number;
    netScore: number;
    upScore: number;
    downScore: number;
    distinctSources: number;
    maxSingleSourceContribution: number;
  };
  
  bounds?: {
    min: number;  // 0-1
    max: number;  // 0-1
    boundPressure?: 'AT_MAX' | 'AT_MIN' | 'MID';
  };
  
  assessment?: {
    probability: number;  // 0-1
    confidence: 'high' | 'medium' | 'low';
    pricingSignal: string;
  };
  
  /** Flags/warnings from constraint enforcement */
  flags?: string[];
}

/**
 * Tier transition record - logged when tier changes for a market.
 */
export interface TierTransitionRecord {
  marketId: string;
  region: string;
  timestamp: string;
  
  fromTier: EvidenceTier | 'UNKNOWN';
  toTier: EvidenceTier;
  
  /** Hours since last assessment */
  deltaHours: number | null;
  
  /** What triggered the transition */
  trigger: 'confirmatory_pattern_match' | 'precursor_signals_found' | 
           'signals_expired' | 'source_quality_change' | 'manual_override' | 'unknown';
  
  /** Key signal types that contributed to transition */
  contributingSignalTypes?: string[];
}

/**
 * Outcome reconciliation record - logged when market resolves.
 */
export interface OutcomeReconciliationRecord {
  marketId: string;
  region: string;
  timestamp: string;
  
  finalOutcome: 'YES' | 'NO' | 'TIME_EXPIRED' | 'VOIDED';
  
  /** Evidence tier at time of resolution */
  lastTierBeforeResolution: EvidenceTier;
  
  /** Last assessed probability (0-1) */
  lastProbability: number;
  
  /** Days between last assessment and resolution */
  daysBeforeResolution: number;
  
  /** Total assessments for this market */
  totalAssessments: number;
  
  /** Was this market ever PRECURSOR_ONLY? */
  everPrecursorOnly: boolean;
  
  /** Hours spent in PRECURSOR_ONLY tier */
  hoursInPrecursorOnly?: number;
}

// ============================================================
// WRITE FUNCTIONS (APPEND-ONLY)
// ============================================================

/**
 * Write a precursor snapshot record.
 * 
 * MUST be called ONLY after:
 * 1. Final output is frozen
 * 2. Assessment is written to Firebase
 * 3. Audit is written
 * 
 * @param record - Precursor snapshot data
 */
export async function writePrecursorSnapshot(
  record: PrecursorSnapshotRecord
): Promise<void> {
  if (!SHADOW_STATS_ENABLED) {
    return;
  }
  
  try {
    const db = getDb();
    const path = `${SHADOW_PATHS.PRECURSOR}/${record.region}/${record.marketId}/${record.runId}`;
    
    await db.ref(path).set({
      ...record,
      _writtenAt: Date.now()
    });
    
    logger.debug('[ShadowStats] Precursor snapshot written', {
      marketId: record.marketId,
      tier: record.evidenceTier
    });
  } catch (error: any) {
    // Shadow stats failures must not affect main flow
    logger.warn('[ShadowStats] Failed to write precursor snapshot', {
      marketId: record.marketId,
      error: error.message
    });
  }
}

/**
 * Write a tier transition record.
 * 
 * MUST be called ONLY after assessment is complete.
 * 
 * @param record - Tier transition data
 */
export async function writeTierTransition(
  record: TierTransitionRecord
): Promise<void> {
  if (!SHADOW_STATS_ENABLED) {
    return;
  }
  
  try {
    const db = getDb();
    const transitionId = `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const path = `${SHADOW_PATHS.TIERS}/${record.region}/${record.marketId}/${transitionId}`;
    
    await db.ref(path).set({
      ...record,
      _writtenAt: Date.now()
    });
    
    logger.debug('[ShadowStats] Tier transition written', {
      marketId: record.marketId,
      from: record.fromTier,
      to: record.toTier
    });
  } catch (error: any) {
    logger.warn('[ShadowStats] Failed to write tier transition', {
      marketId: record.marketId,
      error: error.message
    });
  }
}

/**
 * Write an outcome reconciliation record.
 * 
 * MUST be called ONLY when market resolves or expires.
 * 
 * @param record - Outcome reconciliation data
 */
export async function writeOutcomeReconciliation(
  record: OutcomeReconciliationRecord
): Promise<void> {
  if (!SHADOW_STATS_ENABLED) {
    return;
  }
  
  try {
    const db = getDb();
    const path = `${SHADOW_PATHS.OUTCOMES}/${record.region}/${record.marketId}`;
    
    await db.ref(path).set({
      ...record,
      _writtenAt: Date.now()
    });
    
    logger.debug('[ShadowStats] Outcome reconciliation written', {
      marketId: record.marketId,
      outcome: record.finalOutcome
    });
  } catch (error: any) {
    logger.warn('[ShadowStats] Failed to write outcome reconciliation', {
      marketId: record.marketId,
      error: error.message
    });
  }
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

/**
 * Build a precursor snapshot record from assessment data.
 * 
 * @param marketId - Market identifier
 * @param region - Region code
 * @param tier - Evidence tier
 * @param marketClass - Market classification
 * @param signals - Precursor signals (if any)
 * @param bounds - Probability bounds (if PRECURSOR_ONLY)
 * @param assessment - Assessment output (if any)
 * @param scoring - Scoring statistics
 * @param flags - Warning flags
 */
export function buildPrecursorSnapshot(
  marketId: string,
  region: string,
  tier: EvidenceTier,
  marketClass: string,
  signals: PrecursorSignal[],
  bounds: PrecursorBounds | undefined,
  assessment: { probability: number; confidence: string; pricingSignal: string } | undefined,
  scoring: {
    upScore: number;
    downScore: number;
    netScore: number;
    avgCredibility: number;
    distinctSources: number;
    maxSingleSourceContribution: number;
  } | undefined,
  flags: string[] | undefined
): PrecursorSnapshotRecord {
  // Count signal types
  const signalTypes: Record<string, number> = {};
  for (const signal of signals) {
    signalTypes[signal.type] = (signalTypes[signal.type] || 0) + 1;
  }
  
  const runId = `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  return {
    marketId,
    region,
    timestamp: new Date().toISOString(),
    runId,
    
    evidenceTier: tier,
    marketClass,
    
    signalStats: {
      signalCount: signals.length,
      signalTypes,
      avgCredibility: scoring?.avgCredibility || 0,
      netScore: scoring?.netScore || 0,
      upScore: scoring?.upScore || 0,
      downScore: scoring?.downScore || 0,
      distinctSources: scoring?.distinctSources || 0,
      maxSingleSourceContribution: scoring?.maxSingleSourceContribution || 0
    },
    
    bounds: bounds ? {
      min: bounds.min,
      max: bounds.max,
      boundPressure: undefined  // Added by caller if available
    } : undefined,
    
    assessment: assessment ? {
      probability: assessment.probability / 100,  // Normalize to 0-1
      confidence: assessment.confidence as 'high' | 'medium' | 'low',
      pricingSignal: assessment.pricingSignal
    } : undefined,
    
    flags
  };
}

/**
 * Determine transition trigger from tier change.
 */
export function inferTransitionTrigger(
  fromTier: EvidenceTier | 'UNKNOWN',
  toTier: EvidenceTier,
  confirmatoryMatches: number,
  signalCount: number
): TierTransitionRecord['trigger'] {
  if (toTier === 'CONFIRMATORY' && confirmatoryMatches > 0) {
    return 'confirmatory_pattern_match';
  }
  
  if (toTier === 'PRECURSOR_ONLY' && signalCount > 0) {
    return 'precursor_signals_found';
  }
  
  if (toTier === 'NONE' && fromTier !== 'NONE') {
    return 'signals_expired';
  }
  
  return 'unknown';
}
