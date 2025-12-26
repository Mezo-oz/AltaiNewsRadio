import {
  EvidenceIdsV1,
  ProbabilitySnapshotV1,
  RunContextV1,
  TriggerType,
} from "./types";
import {
  computeEvidenceDigest,
  computeUpdateId,
  preSnapshotId,
  postSnapshotId,
  resolutionSnapshotId,
} from "./id";
import { SnapshottingStore, pathForRunContext, pathForSnapshot } from "./rtdbStore";

export class SnapshotWriterV1 {
  constructor(private readonly store: SnapshottingStore) {}

  async writeRunContext(ctx: RunContextV1): Promise<void> {
    await this.store.createIfAbsent(pathForRunContext(ctx.runContextId), ctx);
  }

  async writePrePost(params: {
    marketId: string;
    region: string;

    preProbability: number;
    postProbability: number;

    tStartApply: string; // effectiveAt PRE
    tEndApply: string;   // effectiveAt POST

    evidence: EvidenceIdsV1;

    runContextId: string;
    systemVersion: string;
    learningMode: "OFF";
    mlMode: "OFF";

    triggerType: TriggerType; // "EVIDENCE_APPLIED"
    reason: string;
  }): Promise<void> {
    const evidenceDigest = computeEvidenceDigest(params.evidence);
    const updateId = computeUpdateId({
      marketId: params.marketId,
      triggerType: params.triggerType,
      evidenceDigest,
      systemVersion: params.systemVersion,
    });

    const preId = preSnapshotId(updateId);
    const postId = postSnapshotId(updateId);
    const capturedAt = params.tEndApply;

    const pre: ProbabilitySnapshotV1 = {
      schemaVersion: 1,
      snapshotId: preId,
      snapshotType: "PRE_UPDATE",
      marketId: params.marketId,
      region: params.region,
      probability: params.preProbability,
      probabilityStr: params.preProbability.toString(),
      capturedAt,
      effectiveAt: params.tStartApply,
      systemVersion: params.systemVersion,
      learningMode: params.learningMode,
      mlMode: params.mlMode,
      runContextId: params.runContextId,
      triggerType: params.triggerType,
      reason: params.reason,
      evidence: params.evidence,
      evidenceDigest,
      updateId,
      sequence: 0,
      pairedSnapshotId: postId,
    };

    const post: ProbabilitySnapshotV1 = {
      schemaVersion: 1,
      snapshotId: postId,
      snapshotType: "POST_UPDATE",
      marketId: params.marketId,
      region: params.region,
      probability: params.postProbability,
      probabilityStr: params.postProbability.toString(),
      capturedAt,
      effectiveAt: params.tEndApply,
      systemVersion: params.systemVersion,
      learningMode: params.learningMode,
      mlMode: params.mlMode,
      runContextId: params.runContextId,
      triggerType: params.triggerType,
      reason: params.reason,
      evidence: params.evidence,
      evidenceDigest,
      updateId,
      sequence: 1,
      delta: params.postProbability - params.preProbability,
      pairedSnapshotId: preId,
    };

    // Idempotent + retry safe
    await this.store.createIfAbsent(pathForSnapshot(params.marketId, "pre_update", preId), pre);
    await this.store.createIfAbsent(pathForSnapshot(params.marketId, "post_update", postId), post);
  }

  async writeResolution(params: {
  marketId: string;
  region: string;
  probabilityAtResolution: number;
  effectiveAt: string;

  evidence: EvidenceIdsV1; // include resolutionIds
  runContextId: string;

  systemVersion: string;
  learningMode: "OFF";
  mlMode: "OFF";

  reason: string;
}): Promise<void> {
  // Defensive invariant
  if (params.learningMode !== "OFF" || params.mlMode !== "OFF") {
    throw new Error("SnapshotWriterV1 only supports OFF modes");
  }

  const evidenceDigest = computeEvidenceDigest(params.evidence);
  const resId = resolutionSnapshotId({
    marketId: params.marketId,
    evidenceDigest,
    systemVersion: params.systemVersion,
  });

  const snap: ProbabilitySnapshotV1 = {
    schemaVersion: 1,
    snapshotId: resId,
    snapshotType: "RESOLUTION",
    marketId: params.marketId,
    region: params.region,
    probability: params.probabilityAtResolution,
    probabilityStr: params.probabilityAtResolution.toString(),

    capturedAt: new Date().toISOString(),
    effectiveAt: params.effectiveAt,

    systemVersion: params.systemVersion,
    learningMode: params.learningMode,
    mlMode: params.mlMode,
    runContextId: params.runContextId,

    triggerType: "RESOLUTION_INGESTED",
    reason: params.reason,

    evidence: params.evidence,
    evidenceDigest,

    sequence: 2, // ✅ FIX: consistent ordering with PRE (0) / POST (1)
  };

  await this.store.createIfAbsent(
    pathForSnapshot(params.marketId, "resolution", resId),
    snap
  );
  }
}
