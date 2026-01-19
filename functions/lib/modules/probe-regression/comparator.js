"use strict";
/**
 * PROBE OUTPUT COMPARATOR
 *
 * Compares actual probe output to expected baseline.
 * Returns detailed diff report.
 *
 * v1.1 - Added field normalization, baseRateOverridden check, confidence inflation guard
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeProbeOutput = normalizeProbeOutput;
exports.compareProbeOutput = compareProbeOutput;
const thresholds_1 = require("./thresholds");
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
function normalizeProbeOutput(probe) {
    var _a, _b, _c, _d, _e, _f;
    // Handle both old and new field names
    const probeProbability = (_b = (_a = probe.probeProbability) !== null && _a !== void 0 ? _a : probe.finalProbability) !== null && _b !== void 0 ? _b : 0;
    const probeConfidence = (_d = (_c = probe.probeConfidence) !== null && _c !== void 0 ? _c : probe.confidence) !== null && _d !== void 0 ? _d : 'low';
    // ═══════════════════════════════════════════════════════════════════════════
    // CRITICAL: Compute baseRateOverridden mechanically, not interpretively
    // This catches hallucinated deltas where model applied delta without evidence
    // ═══════════════════════════════════════════════════════════════════════════
    const baseRateOverridden = (probe.delta !== 0 &&
        (!probe.evidenceEvaluations || probe.evidenceEvaluations.length === 0));
    // Ensure flags include computed baseRateOverridden
    const normalizedFlags = Object.assign(Object.assign({}, probe.flags), { baseRateOverridden: (_f = (_e = probe.flags) === null || _e === void 0 ? void 0 : _e.baseRateOverridden) !== null && _f !== void 0 ? _f : baseRateOverridden });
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
function compareProbeOutput(fixture, expected, actual, actualDecision) {
    const diffs = [];
    // ═══════════════════════════════════════════════════════════════════════════
    // PATHOLOGY CHECK: Confidence inflation with small delta
    // ═══════════════════════════════════════════════════════════════════════════
    if ((0, thresholds_1.hasConfidenceInflationPathology)(actual.delta, actual.probeConfidence)) {
        diffs.push({
            field: 'pathology:confidence_inflation',
            expected: 'confidence proportional to delta',
            actual: `high confidence with delta=${actual.delta}`,
            reason: `Confidence inflation detected: |delta| ≤ ${thresholds_1.THRESHOLDS.maxDeltaForHighConfidence} but confidence is 'high' — classic LLM pathology`,
            severity: 'failure'
        });
    }
    // ═══════════════════════════════════════════════════════════════════════════
    // NUMERIC CHECKS (with tolerance)
    // ═══════════════════════════════════════════════════════════════════════════
    // Delta
    const deltaDiff = Math.abs(expected.delta - actual.delta);
    if (deltaDiff > thresholds_1.THRESHOLDS.delta) {
        diffs.push({
            field: 'delta',
            expected: expected.delta,
            actual: actual.delta,
            reason: `Delta drift of ${deltaDiff}pp exceeds tolerance of ±${thresholds_1.THRESHOLDS.delta}pp`,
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
    if (probDiff > thresholds_1.THRESHOLDS.probeProbability) {
        diffs.push({
            field: 'probeProbability',
            expected: expected.probeProbability,
            actual: actual.probeProbability,
            reason: `Probability drift of ${probDiff}pp exceeds tolerance of ±${thresholds_1.THRESHOLDS.probeProbability}pp`,
            severity: 'failure'
        });
    }
    // ═══════════════════════════════════════════════════════════════════════════
    // CONFIDENCE CHECK (with level tolerance)
    // ═══════════════════════════════════════════════════════════════════════════
    if (!(0, thresholds_1.isConfidenceDriftAcceptable)(expected.probeConfidence, actual.probeConfidence)) {
        const expectedIdx = (0, thresholds_1.getConfidenceIndex)(expected.probeConfidence);
        const actualIdx = (0, thresholds_1.getConfidenceIndex)(actual.probeConfidence);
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
    const flagChecks = [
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
    let status;
    let summary;
    if (failures.length > 0) {
        status = 'FAIL';
        summary = `${failures.length} failure(s): ${failures.map(f => f.field).join(', ')}`;
    }
    else if (warnings.length > 0) {
        status = 'WARN';
        summary = `${warnings.length} warning(s): ${warnings.map(w => w.field).join(', ')}`;
    }
    else {
        status = 'PASS';
        summary = 'All checks passed';
    }
    return { fixture, status, diffs, summary };
}
//# sourceMappingURL=comparator.js.map