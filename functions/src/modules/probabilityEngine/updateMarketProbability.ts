import * as admin from "firebase-admin";
import { snapshotWriterV1 } from "../../snapshottingV1";
import { ENABLE_PROBABILITY_SNAPSHOT_V1 } from "../../snapshottingV1/flag";

// Ensure admin initialized
if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.database();

/**
 * V1 Probability Engine
 *
 * This is the ONLY place where market probability is mutated.
 *
 * V1 RULES:
 * - No learning
 * - No inference
 * - No recomputation
 * - Probability remains unchanged
 *
 * Purpose:
 * - Establish a canonical mutation boundary
 * - Enable deterministic pre/post snapshotting
 */
export async function updateMarketProbability(params: {
  region: string;
  marketId: string;
  evidencePacketIds: string[];   // canonical packet IDs
  indicatorIds?: string[];       // optional
  runContextId: string;
  systemVersion: string;
}): Promise<{
  previousProbability: number;
  newProbability: number;
}> {
  const {
    region,
    marketId,
    evidencePacketIds,
    indicatorIds = [],
    runContextId,
    systemVersion,
  } = params;

  const marketRef = db.ref(
    `polymarketMarkets/${region}/${marketId}`
  );

  // ------------------------------------------------------------
  // 1. Read current probability (canonical belief state)
  // ------------------------------------------------------------
  const snap = await marketRef.child("probability").once("value");

  // Default to 50 if uninitialized
  const previousProbability =
    typeof snap.val() === "number" ? snap.val() : 50;

  const tStartApply = new Date().toISOString();

  // ------------------------------------------------------------
  // 2. Apply evidence (V1: NO CHANGE)
  // ------------------------------------------------------------
  // 🔒 V1 invariant: probability does not change
  const newProbability = previousProbability;

  const tEndApply = new Date().toISOString();

  // ------------------------------------------------------------
  // 3. Persist probability (idempotent)
  // ------------------------------------------------------------
  await marketRef.child("probability").set(newProbability);

  // ------------------------------------------------------------
  // 4. Snapshot PRE / POST (append-only)
  // ------------------------------------------------------------
  if (ENABLE_PROBABILITY_SNAPSHOT_V1) {
    await snapshotWriterV1.writePrePost({
      marketId,
      region,
      preProbability: previousProbability,
      postProbability: newProbability,
      tStartApply,
      tEndApply,
      evidence: {
        packetIds: evidencePacketIds,
        indicatorIds,
      },
      runContextId,
      systemVersion,
      learningMode: "OFF",
      mlMode: "OFF",
      triggerType: "EVIDENCE_APPLIED",
      reason: "probability_engine_v1",
    });
  }

  return {
    previousProbability,
    newProbability,
  };
}
