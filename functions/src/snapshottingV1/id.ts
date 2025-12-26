import { createHash } from "crypto";
import { EvidenceIdsV1, TriggerType } from "./types";

function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

function canon(ids: string[]): string[] {
  return Array.from(new Set(ids ?? [])).sort();
}

export function computeEvidenceDigest(e: EvidenceIdsV1): string {
  const payload = JSON.stringify({
    packetIds: canon(e.packetIds ?? []),
    indicatorIds: canon(e.indicatorIds ?? []),
    resolutionIds: canon(e.resolutionIds ?? []),
  });
  return sha256Hex(payload);
}

export function computeUpdateId(params: {
  marketId: string;
  triggerType: TriggerType;
  evidenceDigest: string;
  systemVersion: string;
}): string {
  return sha256Hex(
    `${params.marketId}|${params.triggerType}|${params.evidenceDigest}|${params.systemVersion}`
  );
}

export const preSnapshotId = (updateId: string) => `pre|${updateId}`;
export const postSnapshotId = (updateId: string) => `post|${updateId}`;

export function resolutionSnapshotId(params: {
  marketId: string;
  evidenceDigest: string;
  systemVersion: string;
}): string {
  const rid = sha256Hex(
    `${params.marketId}|RESOLUTION|${params.evidenceDigest}|${params.systemVersion}`
  );
  return `res|${rid}`;
}
