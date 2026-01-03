"use strict";
/**
 * Post-Assessment Hardening Checks
 *
 * Orchestrates all hardening checks that run AFTER an assessment.
 *
 * INVARIANT: All checks are audit-only (do not block by default)
 * INVARIANT: All failures are logged
 * INVARIANT: This module does NOT re-export types to avoid circular deps
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.runPostAssessmentHardeningChecks = runPostAssessmentHardeningChecks;
const firebase_functions_1 = require("firebase-functions");
// Import individual modules directly (NOT from index.ts)
const narrative_consistency_1 = require("./narrative-consistency");
/**
 * Run post-assessment consistency checks.
 *
 * These checks validate that the assessment output is internally consistent.
 * They do NOT modify the assessment - only flag issues.
 *
 * @param narrative - The generated narrative text
 * @param probability - The computed probability (0-100)
 * @returns PostAssessmentCheckResult with pass/fail status
 */
function runPostAssessmentHardeningChecks(narrative, probability) {
    const errors = [];
    // ────────────────────────────────────────────────────────────
    // DEFENSIVE GUARDS
    // ────────────────────────────────────────────────────────────
    // Guard: narrative must be a string
    if (typeof narrative !== 'string') {
        firebase_functions_1.logger.warn('[Hardening] Post-check: narrative is not a string', {
            type: typeof narrative
        });
        return {
            passed: false,
            errors: ['Invalid narrative: expected string']
        };
    }
    // Guard: probability must be a number
    if (typeof probability !== 'number' || isNaN(probability)) {
        firebase_functions_1.logger.warn('[Hardening] Post-check: probability is not a valid number', {
            value: probability,
            type: typeof probability
        });
        return {
            passed: false,
            errors: ['Invalid probability: expected number']
        };
    }
    // Guard: probability must be in valid range
    if (probability < 0 || probability > 100) {
        firebase_functions_1.logger.warn('[Hardening] Post-check: probability out of range', {
            value: probability
        });
        // Don't fail on this - just warn and continue
        errors.push(`Probability out of expected range: ${probability}`);
    }
    // ────────────────────────────────────────────────────────────
    // NARRATIVE ↔ PROBABILITY CONSISTENCY
    // ────────────────────────────────────────────────────────────
    try {
        const consistencyResult = (0, narrative_consistency_1.checkNarrativeProbabilityConsistency)(narrative, probability);
        if (consistencyResult.shouldBlock) {
            const inconsistencies = consistencyResult.inconsistencies || [];
            errors.push(`Narrative-probability inconsistency: ${inconsistencies.join('; ') || 'unknown'}`);
            firebase_functions_1.logger.warn('[Hardening] Narrative-probability inconsistency detected', {
                probability,
                narrativeLength: narrative.length,
                inconsistencies,
                severity: consistencyResult.severity
            });
        }
    }
    catch (e) {
        const errorMessage = e instanceof Error ? e.message : String(e);
        errors.push(`Consistency check failed: ${errorMessage}`);
        firebase_functions_1.logger.error('[Hardening] Consistency check threw error', {
            error: errorMessage
        });
    }
    // ────────────────────────────────────────────────────────────
    // RETURN RESULT
    // ────────────────────────────────────────────────────────────
    const passed = errors.length === 0;
    if (!passed) {
        firebase_functions_1.logger.info('[Hardening] Post-assessment checks completed with errors', {
            errorCount: errors.length,
            errors
        });
    }
    return {
        passed,
        errors
    };
}
//# sourceMappingURL=run-post-checks.js.map