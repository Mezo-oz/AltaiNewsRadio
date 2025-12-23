// functions/src/bridge/persistBridgeStatus.ts

import { getDatabase } from "firebase-admin/database";
import { BridgeEvaluation, Region } from "./bridge.types";

/**
 * Persist bridge evaluation status for a region.
 *
 * Rules:
 * - Overwrites previous status
 * - No side effects beyond writing status
 * - Must never mutate intelligence or learning paths
 */
export async function persistBridgeStatus(
  evaluation: BridgeEvaluation
): Promise<void> {
  const db = getDatabase();

  const ref = db.ref(`/bridge/status/${evaluation.region}`);

  await ref.set({
    ...evaluation,
    persistedAt: new Date().toISOString(),
  });
}
