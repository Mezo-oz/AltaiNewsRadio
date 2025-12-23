// functions/src/bridge/gates/ingestionHealth.ts

import { getDatabase } from "firebase-admin/database";
import { GateResult, Region } from "../bridge.types";
import { BRIDGE_CONFIG } from "../bridge.config";

export async function runIngestionHealthGate(
  region: Region
): Promise<GateResult> {
  const db = getDatabase();
  const ref = db.ref(`intelligence/${region}`);
  const snapshot = await ref.get();

  if (!snapshot.exists()) {
    return { pass: false, reason: "no_packets" };
  }

  const dayStats: Record<
    string,
    { total: number; sources: Record<string, number> }
  > = {};

  snapshot.forEach((dateSnap) => {
    const date = dateSnap.key!;
    dayStats[date] = { total: 0, sources: {} };

    dateSnap.forEach((packetSnap) => {
      const packet = packetSnap.val();
      dayStats[date].total++;

      const sourceId = packet?.source?.id ?? "unknown";
      dayStats[date].sources[sourceId] =
        (dayStats[date].sources[sourceId] ?? 0) + 1;
    });
  });

  const failingDays: string[] = [];

  for (const [date, stats] of Object.entries(dayStats)) {
    if (stats.total < BRIDGE_CONFIG.thresholds.minPacketsPerDay) {
      failingDays.push(`${date}:low_volume`);
      continue;
    }

    const distinctSources = Object.keys(stats.sources).length;
    if (
      distinctSources <
      BRIDGE_CONFIG.thresholds.minDistinctSourcesPerDay
    ) {
      failingDays.push(`${date}:low_diversity`);
      continue;
    }

    const maxShare =
      Math.max(...Object.values(stats.sources)) / stats.total;
    if (maxShare > BRIDGE_CONFIG.thresholds.maxSingleSourceShare) {
      failingDays.push(`${date}:source_dominance`);
      continue;
    }
  }

  if (failingDays.length > 0) {
    return {
      pass: false,
      reason: "unhealthy_days_detected",
      details: {
        failingDays,
      },
    };
  }

  return { pass: true };
}
