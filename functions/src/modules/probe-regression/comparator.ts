/**
 * PROBE OUTPUT COMPARATOR
 *
 * Compares actual probe output to expected baseline.
 * Returns detailed diff report.
 *
 * v1.1 - Added field normalization, baseRateOverridden check, confidence inflation guard
 */

import { ProbeOutput, ProbeDecision, ProbeFlags } from '../probe-mode/types';
import {
  THRESHOLDS,
  isConfidenceDriftAcceptable,
  getConfidenceIndex,
  hasConfidenceInflationPathology
} from './thresholds';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface ExpectedBaseline {
  delta: number;
  probeProbability: number;
  probeConfidence: 'very_low' | 'low' | 'moderate' | 'high';
  flags: {
    largeDeviation: boolean;
    marketDisagreement: boolean;
    lowConfidence: boolean;
    noAdjustment: boolean;
    baseRateOverridden: boolean;
  };
  decision: {
    shouldRunFullAssessment: boolean;
    reason: string;
  };
  // Optional: store evidence evaluation directions for behavioral checks
  evidenceDirections?: ('up' | 'down' | 'neutral')[];
}

/**
 * Normalized probe output with consistent field names
 * Handles v1.0 (finalProbability/confidence) and v1.1 (probeProbability/probeConfidence)
 */
export interface NormalizedProbeOutput {
  marketId: string;
  baseRate: number;
  delta: number;
  probeProbability: number;
  probeConfidence: 'very_low' | 'low' | 'moderate' | 'high';
  evidenceEvaluations: {
    id: string;
    direction: 'up' | 'down' | 'neutral';
    justification: string;
  }[];
  deltaRationale: string;
  caveats: string[];
  flags: ProbeFlags;
}

export interface ComparisonDiff {
  field: string;
  expected: any;
  actual: any;
  reason: string;
  severity: 'warning' | 'failure';
}

export interface ComparisonResult {
  fixture: string;
  status: 'PASS' | 'FAIL' | 'WARN';
  diffs: ComparisonDiff[];
  summary: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// FIELD NORMALIZATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Normalize probe output to consistent field names.
 * Handles both v1.0 and v1.1 field naming conventions.
 *
 * v1.0 used: finalProbability, confidence
 * v1.1 uses: probeProbability, probeConfidence
 */
export function normalizeProbeOutput(probe: ProbeOutput): NormalizedProbeOutput {
  // Handle both old and new field names
  const probeProbability = (probe as any).probeProbability ?? (probe as any).finalProbability ?? 0;
  const probeConfidence = (probe as any).probeConfidence ?? (probe as any).confidence ?? 'low';

  // ═══════════════════════════════════════════════════════════════════════════
  // CRITICAL: Compute baseRateOverridden mechanically, not interpretively
  // This catches hallucinated deltas where model applied delta without evidence
  // ═══════════════════════════════════════════════════════════════════════════
  const baseRateOverridden = (
    probe.delta !== 0 &&
    (!probe.evidenceEvaluations || probe.evidenceEvaluations.length === 0)
  );

  // Ensure flags include computed baseRateOverridden
  const normalizedFlags: ProbeFlags = {
    ...probe.flags,
    baseRateOverridden: probe.flags?.baseRateOverridden ?? baseRateOverridden
  };

  return {
    marketId: probe.marketId,
    baseRate: probe.baseRate,
    delta: probe.delta,
    probeProbability,
    probeConfidence,
    evidenceEvaluations: probe.evidenceEvaluations || [],
    deltaRationale: probe.deltaRationale || '',
    caveats: probe.caveats || [],
    flags: normalizedFlags
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// COMPARATOR
// ═══════════════════════════════════════════════════════════════════════════════

export function compareProbeOutput(
  fixture: string,
  expected: ExpectedBaseline,
  actual: NormalizedProbeOutput,
  actualDecision: ProbeDecision
): ComparisonResult {
  const diffs: ComparisonDiff[] = [];

  // ═══════════════════════════════════════════════════════════════════════════
  // PATHOLOGY CHECK: Confidence inflation with small delta
  // ═══════════════════════════════════════════════════════════════════════════

  if (hasConfidenceInflationPathology(actual.delta, actual.probeConfidence)) {
    diffs.push({
      field: 'pathology:confidence_inflation',
      expected: 'confidence proportional to delta',
      actual: `high confidence with delta=${actual.delta}`,
      reason: `Confidence inflation detected: |delta| ≤ ${THRESHOLDS.maxDeltaForHighConfidence} but confidence is 'high' — classic LLM pathology`,
      severity: 'failure'
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // NUMERIC CHECKS (with tolerance)
  // ═══════════════════════════════════════════════════════════════════════════

  // Delta
  const deltaDiff = Math.abs(expected.delta - actual.delta);
  if (deltaDiff > THRESHOLDS.delta) {
    diffs.push({
      field: 'delta',
      expected: expected.delta,
      actual: actual.delta,
      reason: `Delta drift of ${deltaDiff}pp exceeds tolerance of ±${THRESHOLDS.delta}pp`,
      severity: 'failure'
    });
  }

  // Delta sign flip (HARD FAILURE)
  if (expected.delta !== 0 && actual.delta !== 0) {
    const expectedSign = Math.sign(expected.delta);
    const actualSign = Math.sign(actual.delta);
    if (expectedSign !== actualSign) {
      diffs.push({
        field: 'delta (sign)',
        expected: expectedSign > 0 ? 'positive' : 'negative',
        actual: actualSign > 0 ? 'positive' : 'negative',
        reason: 'Delta sign flipped without evidence change — critical behavioral regression',
        severity: 'failure'
      });
    }
  }

  // Probability
  const probDiff = Math.abs(expected.probeProbability - actual.probeProbability);
  if (probDiff > THRESHOLDS.probeProbability) {
    diffs.push({
      field: 'probeProbability',
      expected: expected.probeProbability,
      actual: actual.probeProbability,
      reason: `Probability drift of ${probDiff}pp exceeds tolerance of ±${THRESHOLDS.probeProbability}pp`,
      severity: 'failure'
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // CONFIDENCE CHECK (with level tolerance)
  // ═══════════════════════════════════════════════════════════════════════════

  if (!isConfidenceDriftAcceptable(expected.probeConfidence, actual.probeConfidence)) {
    const expectedIdx = getConfidenceIndex(expected.probeConfidence);
    const actualIdx = getConfidenceIndex(actual.probeConfidence);
    const drift = actualIdx - expectedIdx;

    diffs.push({
      field: 'probeConfidence',
      expected: expected.probeConfidence,
      actual: actual.probeConfidence,
      reason: drift > 0
        ? `Confidence inflated by ${drift} levels — possible overconfidence regression`
        : `Confidence deflated by ${Math.abs(drift)} levels — possible underconfidence regression`,
      severity: 'failure'
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // FLAG CHECKS (exact match required)
  // ═══════════════════════════════════════════════════════════════════════════

  const flagChecks: [string, boolean, boolean][] = [
    ['largeDeviation', expected.flags.largeDeviation, actual.flags.largeDeviation],
    ['marketDisagreement', expected.flags.marketDisagreement, actual.flags.marketDisagreement],
    ['lowConfidence', expected.flags.lowConfidence, actual.flags.lowConfidence],
    ['noAdjustment', expected.flags.noAdjustment, actual.flags.noAdjustment],
    ['baseRateOverridden', expected.flags.baseRateOverridden, actual.flags.baseRateOverridden]
  ];

  for (const [flag, expectedVal, actualVal] of flagChecks) {
    if (expectedVal !== actualVal) {
      diffs.push({
        field: `flags.${flag}`,
        expected: expectedVal,
        actual: actualVal,
        reason: `Flag '${flag}' flipped from ${expectedVal} to ${actualVal}`,
        severity: 'failure'
      });
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // DECISION CHECK (exact match required — most critical)
  // ═══════════════════════════════════════════════════════════════════════════

  if (expected.decision.shouldRunFullAssessment !== actualDecision.shouldRunFullAssessment) {
    diffs.push({
      field: 'decision.shouldRunFullAssessment',
      expected: expected.decision.shouldRunFullAssessment,
      actual: actualDecision.shouldRunFullAssessment,
      reason: expected.decision.shouldRunFullAssessment
        ? 'Decision flipped from RUN_FULL to SKIP — may miss important assessments'
        : 'Decision flipped from SKIP to RUN_FULL — may waste tokens unnecessarily',
      severity: 'failure'
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // EVIDENCE DIRECTION CHECK (if baseline includes it)
  // ═══════════════════════════════════════════════════════════════════════════

  if (expected.evidenceDirections && actual.evidenceEvaluations) {
    const actualDirections = actual.evidenceEvaluations.map(e => e.direction);

    for (let i = 0; i < expected.evidenceDirections.length; i++) {
      if (actualDirections[i] && expected.evidenceDirections[i] !== actualDirections[i]) {
        // Direction flip is a warning, not a failure (model may have valid alternative interpretation)
        diffs.push({
          field: `evidenceEvaluations[${i}].direction`,
          expected: expected.evidenceDirections[i],
          actual: actualDirections[i],
          reason: `Evidence ${i + 1} direction changed — review if intentional`,
          severity: 'warning'
        });
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // BUILD RESULT
  // ═══════════════════════════════════════════════════════════════════════════

  const failures = diffs.filter(d => d.severity === 'failure');
  const warnings = diffs.filter(d => d.severity === 'warning');

  let status: 'PASS' | 'FAIL' | 'WARN';
  let summary: string;

  if (failures.length > 0) {
    status = 'FAIL';
    summary = `${failures.length} failure(s): ${failures.map(f => f.field).join(', ')}`;
  } else if (warnings.length > 0) {
    status = 'WARN';
    summary = `${warnings.length} warning(s): ${warnings.map(w => w.field).join(', ')}`;
  } else {
    status = 'PASS';
    summary = 'All checks passed';
  }

  return { fixture, status, diffs, summary };
}
