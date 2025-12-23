// functions/src/bridge/evaluateBridge.ts

import { runDuplicateEchoGate } from "./gates/duplicateEcho";
import { runIngestionHealthGate } from "./gates/ingestionHealth";
import { runCanonicalCompletenessGate } from "./gates/canonicalCompleteness";
import { runTemporalCoverageGate } from "./gates/temporalCoverage";
import { persistBridgeStatus } from "./persistBridgeStatus";
import { BRIDGE_CONFIG } from "./bridge.config";
import {
  BridgeEvaluation,
  GateName,
  GateResult,
  Region,
} from "./bridge.types";

export async function evaluateBridge(
  region: Region
): Promise<BridgeEvaluation> {
  const evaluatedAt = new Date().toISOString();

  const gates: Record<GateName, GateResult> = {
    killSwitch: { pass: false },
    ingestionHealth: { pass: false },
    temporalCoverage: { pass: false },
    canonicalCompleteness: { pass: false },
    duplicateEcho: { pass: false },
  };

  const blockingReasons: string[] = [];

  // ============================================================
  // GATE 0: GLOBAL + REGION KILL SWITCH
  // ============================================================

  if (!BRIDGE_CONFIG.globalLearningEnabled) {
    gates.killSwitch = {
      pass: false,
      reason: "Global learning disabled",
    };
    blockingReasons.push("Global learning is disabled");
  } else if (BRIDGE_CONFIG.regionOverrides[region] === false) {
    gates.killSwitch = {
      pass: false,
      reason: "Region explicitly disabled",
    };
    blockingReasons.push(`Learning disabled for region: ${region}`);
  } else {
    gates.killSwitch = { pass: true };
  }

  // ============================================================
  // GATE: TEMPORAL COVERAGE
  // ============================================================

  const temporalCoverageResult = await runTemporalCoverageGate(region);
  gates.temporalCoverage = temporalCoverageResult;

  if (!temporalCoverageResult.pass) {
    blockingReasons.push(
      temporalCoverageResult.reason ?? "Temporal coverage failed"
    );
  }

  // ============================================================
  // GATE: CANONICAL COMPLETENESS
  // ============================================================

  const completenessResult = await runCanonicalCompletenessGate(region);
  gates.canonicalCompleteness = completenessResult;

  if (!completenessResult.pass) {
    blockingReasons.push(
      completenessResult.reason ?? "Canonical completeness failed"
    );
  }

  // ============================================================
  // GATE: INGESTION HEALTH
  // ============================================================

  const ingestionHealthResult = await runIngestionHealthGate(region);
  gates.ingestionHealth = ingestionHealthResult;

  if (!ingestionHealthResult.pass) {
    blockingReasons.push(
      ingestionHealthResult.reason ?? "Ingestion health failed"
    );
  }

  // ============================================================
  // GATE: DUPLICATE / ECHO
  // ============================================================

  const duplicateEchoResult = await runDuplicateEchoGate(region);
  gates.duplicateEcho = duplicateEchoResult;

  if (!duplicateEchoResult.pass) {
    blockingReasons.push(
      duplicateEchoResult.reason ?? "Duplicate / echo gate failed"
    );
  }

  // ============================================================
  // STUB: Other gates will be implemented incrementally
  // ============================================================

  const evaluation: BridgeEvaluation = {
    region,
    enabled: false, // 🔒 ABSOLUTE DEFAULT
    evaluatedAt,
    gates,
    blockingReasons,
  };

  await persistBridgeStatus(evaluation);

  return evaluation;
}
