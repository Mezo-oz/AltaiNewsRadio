"use strict";
/**
 * Pre-Assessment Hardening Checks
 *
 * Orchestrates all hardening checks that run BEFORE an assessment.
 *
 * INVARIANT: All checks fail closed
 * INVARIANT: All failures are logged
 * INVARIANT: This module does NOT re-export types to avoid circular deps
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.runPreAssessmentHardeningChecks = runPreAssessmentHardeningChecks;
const firebase_functions_1 = require("firebase-functions");
// Import individual modules directly (NOT from index.ts)
const temporal_validity_guard_1 = require("../temporal-validity-guard");
const belief_layer_model_enforcement_1 = require("../belief-layer-model-enforcement");
const signal_classifier_1 = require("./signal-classifier");
const source_identity_1 = require("./source-identity");
const assessment_outcome_1 = require("./assessment-outcome");
const learning_scaffold_1 = require("./learning-scaffold");
const market_ontology_1 = require("./market-ontology");
/**
 * Run all hardening checks before assessment.
 *
 * INVARIANT: All checks fail closed
 * INVARIANT: All failures are logged
 * INVARIANT: Hard abstention check runs BEFORE any archetype/probability logic
 *
 * @param market - Market data (question, endDate, etc.)
 * @param modelId - Model identifier to validate
 * @param signals - Array of signals to check
 * @param evidenceQuality - Evidence quality metrics (legacy)
 * @param evidenceStats - Expanded evidence stats for hard abstention (optional)
 * @returns HardeningCheckResult with pass/fail status and details
 */
function runPreAssessmentHardeningChecks(market, modelId, signals, evidenceQuality, evidenceStats) {
    var _a, _b, _c, _d;
    const errors = [];
    const warnings = [];
    let marketClassResult;
    let hardAbstentionResult;
    // Initialize all checks as failed (fail closed)
    const checks = {
        temporal: { passed: false },
        model: { passed: false },
        source: { passed: false },
        signal: { passed: false },
        abstention: { passed: false },
        learning: { passed: false },
        marketClass: { passed: false },
        hardAbstention: { passed: false }
    };
    firebase_functions_1.logger.info('[Hardening] Running pre-assessment checks');
    // ────────────────────────────────────────────────────────────
    // 0. MARKET CLASSIFICATION (runs first to inform other checks)
    // ────────────────────────────────────────────────────────────
    try {
        // Defensive: ensure market.question exists
        const question = (market === null || market === void 0 ? void 0 : market.question) || '';
        const region = market === null || market === void 0 ? void 0 : market.region;
        const classification = (0, market_ontology_1.classifyMarket)(question, { region });
        marketClassResult = classification.marketClass;
        checks.marketClass = {
            passed: true,
            marketClass: classification.marketClass,
            confidence: classification.confidence
        };
        if (classification.marketClass === 'other') {
            warnings.push('Market classified as "other" - using generic templates');
        }
        firebase_functions_1.logger.info('[Hardening] Market classified', {
            marketClass: classification.marketClass,
            confidence: classification.confidence,
            matchedRules: classification.matchedRules
        });
    }
    catch (e) {
        const errorMessage = e instanceof Error ? e.message : String(e);
        errors.push(`Market classification error: ${errorMessage}`);
        checks.marketClass = { passed: false };
        // Defensive: set default marketClass to prevent downstream errors
        marketClassResult = 'other';
    }
    // ────────────────────────────────────────────────────────────
    // 0.5. HARD ABSTENTION CHECK (MUST RUN BEFORE ARCHETYPE LOGIC)
    // CRITICAL: This check preempts ALL downstream probability computation
    // ────────────────────────────────────────────────────────────
    if (evidenceStats) {
        try {
            const question = (market === null || market === void 0 ? void 0 : market.question) || '';
            hardAbstentionResult = (0, assessment_outcome_1.checkHardAbstention)(question, evidenceStats);
            if (hardAbstentionResult.shouldAbstain) {
                // Log for audit
                (0, assessment_outcome_1.logHardAbstention)((market === null || market === void 0 ? void 0 : market.id) || (market === null || market === void 0 ? void 0 : market.slug) || 'unknown', (market === null || market === void 0 ? void 0 : market.region) || 'unknown', hardAbstentionResult, marketClassResult);
                // Mark check as failed (abstention required)
                checks.hardAbstention = {
                    passed: false,
                    shouldAbstain: true,
                    abstentionCode: hardAbstentionResult.abstentionCode,
                    reason: hardAbstentionResult.reason
                };
                // CRITICAL: Hard abstention means assessment CANNOT proceed
                errors.push(`HARD ABSTENTION: ${hardAbstentionResult.reason}`);
                firebase_functions_1.logger.warn('[Hardening] HARD ABSTENTION TRIGGERED - Assessment blocked', {
                    marketId: (market === null || market === void 0 ? void 0 : market.id) || (market === null || market === void 0 ? void 0 : market.slug),
                    abstentionCode: hardAbstentionResult.abstentionCode
                });
            }
            else {
                checks.hardAbstention = { passed: true, shouldAbstain: false };
            }
        }
        catch (e) {
            const errorMessage = e instanceof Error ? e.message : String(e);
            errors.push(`Hard abstention check error: ${errorMessage}`);
            // Fail closed - if check errors, treat as abstention required
            checks.hardAbstention = { passed: false, shouldAbstain: true };
        }
    }
    else {
        // No evidenceStats provided - skip hard abstention (backward compatibility)
        // Fall back to legacy abstention check later
        checks.hardAbstention = { passed: true, shouldAbstain: false };
        warnings.push('EvidenceStats not provided - using legacy abstention check only');
    }
    // ────────────────────────────────────────────────────────────
    // 1. TEMPORAL REALITY GATE
    // ────────────────────────────────────────────────────────────
    try {
        // Defensive: ensure market object exists
        if (!market) {
            errors.push('Temporal check failed: market object is undefined');
            checks.temporal = { passed: false, status: 'INVALID_INPUT' };
        }
        else {
            const temporalResult = (0, temporal_validity_guard_1.checkTemporalValidity)(market);
            if (!temporalResult.canProceed) {
                errors.push(`Temporal check failed: ${temporalResult.status}`);
                checks.temporal = { passed: false, status: temporalResult.status };
            }
            else {
                checks.temporal = { passed: true, status: 'VALID' };
            }
        }
    }
    catch (e) {
        const errorMessage = e instanceof Error ? e.message : String(e);
        errors.push(`Temporal check error: ${errorMessage}`);
        checks.temporal = { passed: false, status: 'ERROR' };
    }
    // ────────────────────────────────────────────────────────────
    // 2. MODEL ROLE ENFORCEMENT
    // ────────────────────────────────────────────────────────────
    try {
        // Defensive: ensure modelId exists
        if (!modelId) {
            errors.push('Model check failed: modelId is undefined');
            checks.model = { passed: false, model: 'undefined' };
        }
        else {
            (0, belief_layer_model_enforcement_1.requireBeliefLayerModel)(modelId, 'pre_assessment_check');
            checks.model = { passed: true, model: modelId };
        }
    }
    catch (e) {
        const errorMessage = e instanceof Error ? e.message : String(e);
        errors.push(`Model check failed: ${errorMessage}`);
        checks.model = { passed: false, model: modelId || 'undefined' };
    }
    // ────────────────────────────────────────────────────────────
    // 3. SOURCE IDENTITY CHECK
    // ────────────────────────────────────────────────────────────
    try {
        // Defensive: ensure signals is an array
        const safeSignals = Array.isArray(signals) ? signals : [];
        let validSources = 0;
        for (const signal of safeSignals) {
            // Defensive: skip null/undefined signals
            if (!signal) {
                warnings.push('Skipping null/undefined signal in source check');
                continue;
            }
            try {
                (0, source_identity_1.requireCanonicalSource)(signal);
                validSources++;
            }
            catch (_e) {
                const signalId = (signal === null || signal === void 0 ? void 0 : signal.id) || 'unknown';
                warnings.push(`Signal missing canonical source: ${signalId}`);
            }
        }
        // Pass if we have at least one valid source, OR if there are no signals
        checks.source = {
            passed: validSources > 0 || safeSignals.length === 0,
            count: validSources
        };
        if (validSources === 0 && safeSignals.length > 0) {
            errors.push('No signals have valid canonical sources');
        }
    }
    catch (e) {
        const errorMessage = e instanceof Error ? e.message : String(e);
        errors.push(`Source check error: ${errorMessage}`);
        checks.source = { passed: false, count: 0 };
    }
    // ────────────────────────────────────────────────────────────
    // 4. SIGNAL CLASSIFICATION
    // ────────────────────────────────────────────────────────────
    try {
        // Defensive: ensure signals is an array
        const safeSignals = Array.isArray(signals) ? signals : [];
        let filtered = 0;
        for (const signal of safeSignals) {
            // Defensive: skip null/undefined signals
            if (!signal)
                continue;
            try {
                const classification = (0, signal_classifier_1.classifySignal)(signal);
                if (classification.relevance === 'NONE') {
                    filtered++;
                }
            }
            catch (_f) {
                // If classification fails for a signal, count it as filtered
                filtered++;
            }
        }
        checks.signal = { passed: true, filtered };
        if (filtered === safeSignals.length && safeSignals.length > 0) {
            warnings.push('All signals were filtered as noise');
        }
    }
    catch (e) {
        const errorMessage = e instanceof Error ? e.message : String(e);
        errors.push(`Signal classification error: ${errorMessage}`);
        checks.signal = { passed: false, filtered: 0 };
    }
    // ────────────────────────────────────────────────────────────
    // 5. ABSTENTION CHECK
    // ────────────────────────────────────────────────────────────
    try {
        // Defensive: ensure evidenceQuality has required fields
        const safeEvidence = {
            count: (_a = evidenceQuality === null || evidenceQuality === void 0 ? void 0 : evidenceQuality.count) !== null && _a !== void 0 ? _a : 0,
            avgReliability: (_b = evidenceQuality === null || evidenceQuality === void 0 ? void 0 : evidenceQuality.avgReliability) !== null && _b !== void 0 ? _b : 0,
            conflictingRatio: (_c = evidenceQuality === null || evidenceQuality === void 0 ? void 0 : evidenceQuality.conflictingRatio) !== null && _c !== void 0 ? _c : 0,
            modelConfidence: (_d = evidenceQuality === null || evidenceQuality === void 0 ? void 0 : evidenceQuality.modelConfidence) !== null && _d !== void 0 ? _d : 0
        };
        const abstainResult = (0, assessment_outcome_1.shouldAbstain)(safeEvidence.count, safeEvidence.avgReliability, safeEvidence.conflictingRatio, safeEvidence.modelConfidence);
        checks.abstention = {
            passed: !abstainResult.shouldAbstain,
            shouldAbstain: abstainResult.shouldAbstain
        };
        if (abstainResult.shouldAbstain) {
            warnings.push(`Assessment should abstain: ${abstainResult.reason || 'unknown reason'}`);
        }
    }
    catch (e) {
        const errorMessage = e instanceof Error ? e.message : String(e);
        errors.push(`Abstention check error: ${errorMessage}`);
        checks.abstention = { passed: false, shouldAbstain: true };
    }
    // ────────────────────────────────────────────────────────────
    // 6. LEARNING DISABLED CHECK
    // ────────────────────────────────────────────────────────────
    try {
        (0, learning_scaffold_1.assertLearningDisabled)();
        checks.learning = { passed: true };
    }
    catch (e) {
        const errorMessage = e instanceof Error ? e.message : String(e);
        errors.push(`CRITICAL: Learning invariant violated: ${errorMessage}`);
        checks.learning = { passed: false };
    }
    // ────────────────────────────────────────────────────────────
    // COMPUTE FINAL RESULT
    // ────────────────────────────────────────────────────────────
    const allPassed = Object.values(checks).every(c => c.passed);
    firebase_functions_1.logger.info('[Hardening] Pre-assessment checks complete', {
        passed: allPassed,
        errorCount: errors.length,
        warningCount: warnings.length,
        marketClass: marketClassResult
    });
    return {
        passed: allPassed,
        checks,
        marketClass: marketClassResult,
        errors,
        warnings,
        timestamp: Date.now()
    };
}
//# sourceMappingURL=run-pre-checks.js.map