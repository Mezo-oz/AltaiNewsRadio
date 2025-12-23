// functions/tools/audit-canonical-intelligence.ts

import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getDatabase } from "firebase-admin/database";

initializeApp({
  credential: applicationDefault(),
  databaseURL: "https://anrtestmap-default-rtdb.firebaseio.com"
});

const db = getDatabase();

const DAYS_TO_SCAN = 21;

type AuditResult = {
  region: string;
  scannedDays: number;
  totalPackets: number;
  validPackets: number;
  completenessRatio: number;
  latestPacketAt: string | null;
  oldestPacketAt: string | null;
  daysWithNoPackets: string[];
  invalidPackets: Record<string, number>;
};

async function auditRegion(region: string): Promise<AuditResult> {
  const ref = db.ref(`intelligence/${region}`);
  const snapshot = await ref.get();

  const now = Date.now();
  const cutoff = now - DAYS_TO_SCAN * 24 * 60 * 60 * 1000;

  let totalPackets = 0;
  let validPackets = 0;

  let latestTs: number | null = null;
  let oldestTs: number | null = null;

  const invalidPackets: Record<string, number> = {
    missingTimestamp: 0,
    invalidTimestamp: 0,
    missingRegion: 0,
    missingSource: 0,
    missingText: 0,
  };

  const daysWithNoPackets: string[] = [];

  snapshot.forEach((dateSnap) => {
    const dayKey = dateSnap.key!;
    let dayCount = 0;

    dateSnap.forEach((packetSnap) => {
      totalPackets++;
      dayCount++;

      const packet = packetSnap.val();

      const tsRaw = packet?.timestamp;
      if (typeof tsRaw !== "string") {
        invalidPackets.missingTimestamp++;
        return;
      }

      const ts = Date.parse(tsRaw);
      if (Number.isNaN(ts)) {
        invalidPackets.invalidTimestamp++;
        return;
      }

      if (ts < cutoff) {
        return; // outside audit window
      }

      if (!packet?.region) {
        invalidPackets.missingRegion++;
        return;
      }

      if (!packet?.source?.id) {
        invalidPackets.missingSource++;
        return;
      }

      if (
        typeof packet?.content?.text !== "string" ||
        packet.content.text.trim().length === 0
      ) {
        invalidPackets.missingText++;
        return;
      }

      validPackets++;

      latestTs = latestTs === null ? ts : Math.max(latestTs, ts);
      oldestTs = oldestTs === null ? ts : Math.min(oldestTs, ts);
    });

    if (dayCount === 0) {
      daysWithNoPackets.push(dayKey);
    }
  });

  return {
    region,
    scannedDays: DAYS_TO_SCAN,
    totalPackets,
    validPackets,
    completenessRatio:
      totalPackets === 0 ? 0 : validPackets / totalPackets,
    latestPacketAt: latestTs ? new Date(latestTs).toISOString() : null,
    oldestPacketAt: oldestTs ? new Date(oldestTs).toISOString() : null,
    daysWithNoPackets,
    invalidPackets,
  };
}

async function run() {
  const regions = ["ukraine", "russia", "middle_east", "china_taiwan"];

  for (const region of regions) {
    const report = await auditRegion(region);
    console.log(JSON.stringify(report, null, 2));
  }

  process.exit(0);
}

run().catch((err) => {
  console.error("Audit failed:", err);
  process.exit(1);
});
