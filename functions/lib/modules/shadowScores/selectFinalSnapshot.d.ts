/**
 * Final Snapshot Selection (V1.1)
 *
 * Selects the last POST_UPDATE snapshot before resolution for scoring.
 * Falls back to PRE_UPDATE if no POST_UPDATE exists.
 *
 * INVARIANT: This function is READ-ONLY.
 * It never modifies any data.
 */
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
export declare function selectFinalSnapshot(marketId: string, resolutionEffectiveAt: string): Promise<SelectedSnapshot | null>;
/**
 * Get all snapshots for a market (for debugging/audit)
 */
export declare function getAllSnapshots(marketId: string): Promise<{
    preUpdate: ProbabilitySnapshotV1[];
    postUpdate: ProbabilitySnapshotV1[];
    resolution: ProbabilitySnapshotV1[];
}>;
//# sourceMappingURL=selectFinalSnapshot.d.ts.map