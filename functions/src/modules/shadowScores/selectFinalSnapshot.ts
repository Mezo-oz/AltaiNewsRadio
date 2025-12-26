/**
 * Final Snapshot Selection (V1.1)
 * 
 * Selects the last POST_UPDATE snapshot before resolution for scoring.
 * Falls back to PRE_UPDATE if no POST_UPDATE exists.
 * 
 * INVARIANT: This function is READ-ONLY.
 * It never modifies any data.
 */

import { getDb } from "../../utils";
import type { ProbabilitySnapshotV1 } from "../../snapshottingV1/types";

export interface SelectedSnapshot {
  snapshot: ProbabilitySnapshotV1;
  source: "POST_UPDATE" | "PRE_UPDATE";
}

/**
 * Select the final snapshot for scoring
 * 
 * Algorithm:
 * 1. Find all POST_UPDATE snapshots with effectiveAt < resolution.effectiveAt
 * 2. Return the most recent one
 * 3. If none found, try PRE_UPDATE snapshots
 * 4. If still none, return null (market is unscorable)
 */
export async function selectFinalSnapshot(
  marketId: string,
  resolutionEffectiveAt: string
): Promise<SelectedSnapshot | null> {
  const db = getDb();

  // Guard: validate resolutionEffectiveAt
  if (!resolutionEffectiveAt || typeof resolutionEffectiveAt !== "string") {
    return null;
  }
  
  // Ensure it's a valid ISO date
  const parsed = Date.parse(resolutionEffectiveAt);
  if (isNaN(parsed)) {
    return null;
  }

  // ════════════════════════════════════════════════════════════
  // 1. TRY POST_UPDATE SNAPSHOTS FIRST (preferred)
  // ════════════════════════════════════════════════════════════
  const postSnaps = await db.ref(`probability_snapshots/${marketId}/post_update`)
    .orderByChild("effectiveAt")
    .endAt(resolutionEffectiveAt)
    .limitToLast(1)
    .once("value");

  const postData = postSnaps.val();
  if (postData) {
    const entries = Object.entries(postData) as [string, ProbabilitySnapshotV1][];
    if (entries.length > 0) {
      // Safety: pick the one with max effectiveAt (in case of multiple)
      const sorted = entries.sort((a, b) => 
        (b[1].effectiveAt || "").localeCompare(a[1].effectiveAt || "")
      );
      const [, snap] = sorted[0];
      return {
        snapshot: snap,
        source: "POST_UPDATE"
      };
    }
  }

  // ════════════════════════════════════════════════════════════
  // 2. FALL BACK TO PRE_UPDATE
  // ════════════════════════════════════════════════════════════
  const preSnaps = await db.ref(`probability_snapshots/${marketId}/pre_update`)
    .orderByChild("effectiveAt")
    .endAt(resolutionEffectiveAt)
    .limitToLast(1)
    .once("value");

  const preData = preSnaps.val();
  if (preData) {
    const entries = Object.entries(preData) as [string, ProbabilitySnapshotV1][];
    if (entries.length > 0) {
      // Safety: pick the one with max effectiveAt
      const sorted = entries.sort((a, b) => 
        (b[1].effectiveAt || "").localeCompare(a[1].effectiveAt || "")
      );
      const [, snap] = sorted[0];
      return {
        snapshot: snap,
        source: "PRE_UPDATE"
      };
    }
  }

  // ════════════════════════════════════════════════════════════
  // 3. NO SNAPSHOTS FOUND
  // ════════════════════════════════════════════════════════════
  return null;
}

/**
 * Get all snapshots for a market (for debugging/audit)
 */
export async function getAllSnapshots(
  marketId: string
): Promise<{
  preUpdate: ProbabilitySnapshotV1[];
  postUpdate: ProbabilitySnapshotV1[];
  resolution: ProbabilitySnapshotV1[];
}> {
  const db = getDb();

  const [preSnap, postSnap, resSnap] = await Promise.all([
    db.ref(`probability_snapshots/${marketId}/pre_update`).once("value"),
    db.ref(`probability_snapshots/${marketId}/post_update`).once("value"),
    db.ref(`probability_snapshots/${marketId}/resolution`).once("value"),
  ]);

  return {
    preUpdate: Object.values(preSnap.val() || {}) as ProbabilitySnapshotV1[],
    postUpdate: Object.values(postSnap.val() || {}) as ProbabilitySnapshotV1[],
    resolution: Object.values(resSnap.val() || {}) as ProbabilitySnapshotV1[],
  };
}