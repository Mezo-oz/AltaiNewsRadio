// functions/src/bridge/gates/canonicalCompleteness.ts

import { getDatabase } from "firebase-admin/database";
import { GateResult, Region } from "../bridge.types";
import { BRIDGE_CONFIG } from "../bridge.config";

export async function runCanonicalCompletenessGate(
  region: Region
): Promise<GateResult> {
  const db = getDatabase();
  const ref = db.ref(`intelligence/${region}`);
  const snapshot = await ref.get();

  if (!snapshot.exists()) {
    return {
      pass: false,
      reason: "no_packets",
    };
  }

  let totalPackets = 0;
  let validPackets = 0;

  snapshot.forEach((dateSnap) => {
    dateSnap.forEach((packetSnap) => {
      totalPackets++;

      const packet = packetSnap.val();

      if (
        typeof packet?.timestamp !== "string" ||
        !packet?.region ||
        !packet?.source?.id ||
        typeof packet?.content?.text !== "string" ||
        packet.content.text.trim().length === 0
      ) {
        return;
      }

      validPackets++;
    });
  });

  if (totalPackets === 0) {
    return {
      pass: false,
      reason: "no_packets",
    };
  }

  const completenessRatio = validPackets / totalPackets;

  if (completenessRatio < BRIDGE_CONFIG.thresholds.completenessRatio) {
    return {
      pass: false,
      reason: "below_threshold",
      details: {
        completenessRatio: Number(completenessRatio.toFixed(3)),
        required: BRIDGE_CONFIG.thresholds.completenessRatio,
        validPackets,
        totalPackets,
      },
    };
  }

  return {
    pass: true,
    details: {
      completenessRatio: Number(completenessRatio.toFixed(3)),
      validPackets,
      totalPackets,
    },
  };
}
