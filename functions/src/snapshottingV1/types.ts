export type LearningMode = "OFF" | "SHADOW" | "ACTIVE";
export type MLMode = "OFF" | "SHADOW" | "ACTIVE";
export type RunType = "ASSESSMENT_EVAL" | "RESOLUTION" | "MANUAL" | "INGESTION";

export type SnapshotType = "PRE_UPDATE" | "POST_UPDATE" | "RESOLUTION";
export type TriggerType =
  | "EVIDENCE_APPLIED"
  | "RESOLUTION_INGESTED"
  | "MANUAL_OVERRIDE";

export interface EvidenceIdsV1 {
  packetIds: string[];
  indicatorIds: string[];
  resolutionIds?: string[];
}

export interface GateSummaryV1 {
  passed: boolean;

  killSwitch: { passed: boolean; reason?: string };
  temporalCoverage: { passed: boolean; windowStart?: string; windowEnd?: string; details?: string };
  canonicalCompleteness: { passed: boolean; missingCount?: number; details?: string };
  ingestionHealth: { passed: boolean; lastIngestAt?: string; details?: string };
  duplicateEcho: { passed: boolean; duplicatesDetected?: number; details?: string };

  gateEngineVersion?: string;
}

export interface RunContextV1 {
  schemaVersion: 1;

  runContextId: string;
  runType: RunType;

  region: string;
  evaluationTime: string; // ISO

  systemVersion: string;
  learningMode: LearningMode; // V1 must be "OFF"
  mlMode: MLMode;             // V1 must be "OFF"

  gates: GateSummaryV1;

  host?: string;
  processId?: string;
}

export interface ProbabilitySnapshotV1 {
  schemaVersion: 1;

  snapshotId: string;
  snapshotType: SnapshotType;

  marketId: string;
  region: string;

  probability: number;     // exact value, no semantic changes
  probabilityStr: string;  // stable serialization

  capturedAt: string;      // ISO: when record written
  effectiveAt: string;     // ISO: logical boundary

  systemVersion: string;
  learningMode: LearningMode;
  mlMode: MLMode;

  runContextId: string;

  triggerType: TriggerType;
  reason: string;

  evidence: EvidenceIdsV1;
  evidenceDigest: string;

  updateId?: string;
  sequence?: 0 | 1 | 2;
  delta?: number;
  pairedSnapshotId?: string;
}
