// functions/src/bridge/gates/duplicateEcho.ts

import { getDatabase } from "firebase-admin/database";
import { GateResult, Region } from "../bridge.types";
import { BRIDGE_CONFIG } from "../bridge.config";
import crypto from "crypto";

function hashText(text: string): string {
  return crypto
    .createHash("sha256")
    .update(text.trim().toLowerCase())
    .digest("hex");
}

export async function runDuplicateEchoGate(
  region: Region
): Promise<GateResult> {
  const db = getDatabase();
  const ref = db.ref(`intelligence/${region}`);
  const snapshot = await ref.get();

  if (!snapshot.exists()) {
    return { pass: false, reason: "no_packets" };
  }

  const hashCounts: Record<string, number> = {};
  let totalPackets = 0;

  snapshot.forEach((dateSnap) => {
    dateSnap.forEach((packetSnap) => {
      const packet = packetSnap.val();
      const text = packet?.content?.text;

      if (typeof text !== "string" || text.trim().length === 0) {
        return;
      }

      totalPackets++;
      const hash = hashText(text);
      hashCounts[hash] = (hashCounts[hash] ?? 0) + 1;
    });
  });

  if (totalPackets === 0) {
    return { pass: false, reason: "no_packets" };
  }

  const duplicatePackets = Object.values(hashCounts)
    .filter((count) => count > 1)
    .reduce((sum, count) => sum + (count - 1), 0);

  const duplicateRatio = duplicatePackets / totalPackets;

  if (duplicateRatio > BRIDGE_CONFIG.thresholds.maxDuplicateRatio) {
    return {
      pass: false,
      reason: "duplicate_ratio_exceeded",
      details: {
        duplicateRatio: Number(duplicateRatio.toFixed(3)),
        threshold: BRIDGE_CONFIG.thresholds.maxDuplicateRatio,
        duplicatePackets,
        totalPackets,
      },
    };
  }

  return {
    pass: true,
    details: {
      duplicateRatio: Number(duplicateRatio.toFixed(3)),
      duplicatePackets,
      totalPackets,
    },
  };
}
