/**
 * PREDICTION SNAPSHOT - Immutable Forecast Records
 * 
 * A PredictionSnapshot captures the state of a forecast at a specific moment.
 * These are WRITE-ONCE records used for backtesting and calibration.
 * 
 * Design principles:
 * - Immutable: Never updated after creation
 * - Deterministic: Same inputs → same snapshot
 * - Auditable: Linked to assessmentHash for proof chain
 * 
 * Storage path: prediction_snapshots/{region}/{marketId}/{assessmentHash}
 */

import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';

// ============================================================
// TYPES
// ============================================================

/**
 * Engine version identifier.
 * Increment when probability computation logic changes.
 */
export type EngineVersion = 'v1-core';

/**
 * Current engine version for new snapshots.
 */
export const CURRENT_ENGINE_VERSION: EngineVersion = 'v1-core';

/**
 * Immutable prediction snapshot.
 * 
 * Captures a forecast at a point in time for later scoring.
 * Once written, these records are never modified.
 */
export interface PredictionSnapshot {
  /** Schema version for forward compatibility */
  schemaVersion: 1;
  
  /** Hash of the assessment that produced this prediction */
  assessmentHash: string;
  
  /** Market identifier */
  marketId: string;
  
  /** Region identifier */
  region: string;
  
  /** Predicted probability (0-1, NOT 0-100) */
  probability: number;
  
  /** Engine version that produced this prediction */
  engineVersion: EngineVersion;
  
  /** Unix timestamp (ms) when snapshot was created */
  createdAt: number;
}

/**
 * Input for creating a new snapshot.
 */
export interface CreateSnapshotInput {
  assessmentHash: string;
  marketId: string;
  region: string;
  /** Probability as 0-100 (will be normalized to 0-1) */
  probabilityPercent: number;
}

// ============================================================
// TYPE GUARDS
// ============================================================

export function isPredictionSnapshot(obj: unknown): obj is PredictionSnapshot {
  if (typeof obj !== 'object' || obj === null) return false;
  const snap = obj as Record<string, unknown>;
  return (
    snap.schemaVersion === 1 &&
    typeof snap.assessmentHash === 'string' &&
    typeof snap.marketId === 'string' &&
    typeof snap.region === 'string' &&
    typeof snap.probability === 'number' &&
    snap.probability >= 0 &&
    snap.probability <= 1 &&
    typeof snap.engineVersion === 'string' &&
    typeof snap.createdAt === 'number'
  );
}

// ============================================================
// SNAPSHOT CREATION
// ============================================================

/**
 * Build a PredictionSnapshot from input.
 * 
 * Pure function - no side effects.
 * Normalizes probability from 0-100 to 0-1.
 */
export function buildPredictionSnapshot(input: CreateSnapshotInput): PredictionSnapshot {
  // Normalize probability: 0-100 → 0-1
  // Clamp to valid range to prevent scoring errors
  const normalizedProb = Math.max(0, Math.min(1, input.probabilityPercent / 100));
  
  return {
    schemaVersion: 1,
    assessmentHash: input.assessmentHash,
    marketId: input.marketId,
    region: input.region,
    probability: normalizedProb,
    engineVersion: CURRENT_ENGINE_VERSION,
    createdAt: Date.now(),
  };
}

/**
 * Write a PredictionSnapshot to Firebase.
 * 
 * This is a WRITE-ONCE operation. If a snapshot already exists
 * for this assessmentHash, the write is skipped (idempotent).
 * 
 * @param snapshot - The snapshot to write
 * @returns true if written, false if already exists
 */
export async function writePredictionSnapshot(
  snapshot: PredictionSnapshot
): Promise<{ written: boolean; error?: string }> {
  try {
    const db = admin.database();
    const path = `prediction_snapshots/${snapshot.region}/${snapshot.marketId}/${snapshot.assessmentHash}`;
    
    // Check if snapshot already exists (idempotent)
    const existing = await db.ref(path).once('value');
    if (existing.exists()) {
      logger.debug(`[PredictionSnapshot] Already exists: ${path}`);
      return { written: false };
    }
    
    // Write snapshot
    await db.ref(path).set(snapshot);
    
    logger.info(`[PredictionSnapshot] Written: ${snapshot.region}/${snapshot.marketId} @ ${snapshot.assessmentHash.substring(0, 12)}...`);
    
    return { written: true };
    
  } catch (error: any) {
    logger.error(`[PredictionSnapshot] Write failed: ${error.message}`);
    return { written: false, error: error.message };
  }
}

/**
 * Load all snapshots for a market.
 * 
 * Used during scoring to find all predictions made for a resolved market.
 */
export async function loadSnapshotsForMarket(
  region: string,
  marketId: string
): Promise<PredictionSnapshot[]> {
  try {
    const db = admin.database();
    const path = `prediction_snapshots/${region}/${marketId}`;
    
    const snapshot = await db.ref(path).once('value');
    const data = snapshot.val();
    
    if (!data) {
      return [];
    }
    
    // Convert object to array, validate each
    const snapshots: PredictionSnapshot[] = [];
    for (const hash of Object.keys(data)) {
      const snap = data[hash];
      if (isPredictionSnapshot(snap)) {
        snapshots.push(snap);
      } else {
        logger.warn(`[PredictionSnapshot] Invalid snapshot at ${path}/${hash}`);
      }
    }
    
    // Sort by createdAt (oldest first) for chronological scoring
    snapshots.sort((a, b) => a.createdAt - b.createdAt);
    
    return snapshots;
    
  } catch (error: any) {
    logger.error(`[PredictionSnapshot] Load failed for ${region}/${marketId}: ${error.message}`);
    return [];
  }
}

/**
 * Load a single snapshot by hash.
 */
export async function loadSnapshot(
  region: string,
  marketId: string,
  assessmentHash: string
): Promise<PredictionSnapshot | null> {
  try {
    const db = admin.database();
    const path = `prediction_snapshots/${region}/${marketId}/${assessmentHash}`;
    
    const snapshot = await db.ref(path).once('value');
    const data = snapshot.val();
    
    if (!data || !isPredictionSnapshot(data)) {
      return null;
    }
    
    return data;
    
  } catch (error: any) {
    logger.error(`[PredictionSnapshot] Load failed: ${error.message}`);
    return null;
  }
}
