// functions/src/bridge/gates/temporalCoverage.ts

import { getDatabase } from "firebase-admin/database";
import { GateResult, Region } from "../bridge.types";
import { BRIDGE_CONFIG } from "../bridge.config";

export async function runTemporalCoverageGate(
  region: Region
): Promise<GateResult> {
  const db = getDatabase();

  const now = Date.now();
  const windowMs =
    BRIDGE_CONFIG.windows.coverageDays * 24 * 60 * 60 * 1000;

  const cutoff = now - windowMs;

  const ref = db.ref(`intelligence/${region}`);
  const snapshot = await ref.get();

  if (!snapshot.exists()) {
    return {
      pass: false,
      reason: "no_packets_in_window",
    };
  }

  const timestamps: number[] = [];

  snapshot.forEach((dateSnap) => {
    dateSnap.forEach((packetSnap) => {
      const packet = packetSnap.val();
      if (typeof packet?.timestamp === "string") {
        const ts = Date.parse(packet.timestamp);
        if (!Number.isNaN(ts) && ts >= cutoff) {
          timestamps.push(ts);
        }
      }
    });
  });

  if (timestamps.length === 0) {
    return {
      pass: false,
      reason: "no_packets_in_window",
    };
  }

  timestamps.sort((a, b) => a - b);

  let maxGapMs = 0;
  for (let i = 1; i < timestamps.length; i++) {
    const gap = timestamps[i] - timestamps[i - 1];
    if (gap > maxGapMs) {
      maxGapMs = gap;
    }
  }

  const maxGapHours = maxGapMs / (1000 * 60 * 60);

  if (maxGapHours > BRIDGE_CONFIG.thresholds.maxGapHours) {
    return {
      pass: false,
      reason: "gap_detected",
      details: {
        maxGapHours: Number(maxGapHours.toFixed(2)),
      },
    };
  }

  return {
    pass: true,
  };
}
