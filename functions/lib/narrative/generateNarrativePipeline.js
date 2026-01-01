"use strict";
/**
 * NARRATIVE PIPELINE ORCHESTRATOR
 *
 * Main entry point for generating contextual narratives.
 *
 * Pipeline Steps:
 * 1. Classify market → NarrativeEventClass
 * 2. Load blueprint for event class
 * 3. Check artifact availability
 * 4. Retrieve missing/stale artifacts
 * 5. Run critic gap-check
 * 6. Generate narrative
 * 7. Validate output (forbidden language)
 * 8. Write to RTDB
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateNarrative = void 0;
exports.generateNarrativePipeline = generateNarrativePipeline;
exports.generateNarrativesForRegion = generateNarrativesForRegion;
const firebase_functions_1 = require("firebase-functions");
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const utils_1 = require("../utils");
const rtdb_utils_1 = require("./rtdb-utils");
// Event Classification
const event_classifier_1 = require("./event-classifier");
// Blueprints
const information_blueprints_1 = require("./information-blueprints");
// Artifact Management
const artifact_availability_1 = require("./artifact-availability");
const artifact_retriever_1 = require("./artifact-retriever");
// Critic
const critic_gap_check_1 = require("./critic-gap-check");
// Narrator
const contextual_narrator_1 = require("./contextual-narrator");
// Validation
const forbidden_language_validator_1 = require("./forbidden-language-validator");
const geminiApiKey = (0, params_1.defineSecret)('GEMINI_API_KEY');
// ═══════════════════════════════════════════════════════════════════════════════
// RTDB PATHS
// ═══════════════════════════════════════════════════════════════════════════════
const PATHS = {
    context: (region, marketId) => `narratives/context/${region}/${marketId}`,
    audit: (region, marketId, runId) => `narratives/audit/${region}/${marketId}/${runId}`,
    artifacts: (region, marketId) => `narratives/artifacts/${region}/${marketId}`,
    /**
     * Global artifacts with time bucket for trend analysis
     * Buckets: daily, weekly, monthly
     * Example: /narratives/artifacts/global/oil_prices/daily/2026-01-01
     */
    globalArtifacts: (artifactType, bucket, date) => {
        if (bucket && date) {
            return `narratives/artifacts/global/${artifactType}/${bucket}/${date}`;
        }
        return `narratives/artifacts/global/${artifactType}`;
    }
};
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN PIPELINE
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Run the full narrative generation pipeline
 */
async function generateNarrativePipeline(input) {
    const startTime = Date.now();
    const runId = `run_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const db = (0, utils_1.getDb)();
    const result = {
        success: false,
        marketId: input.marketId,
        region: input.region,
        eventClass: 'GENERAL_GEOPOLITICS',
        classificationConfidence: 'LOW',
        stages: {
            classification: { success: false, durationMs: 0 },
            availability: { success: false, durationMs: 0, available: 0, missing: 0 },
            retrieval: { success: false, durationMs: 0, retrieved: 0, failed: 0 },
            gapCheck: { success: false, durationMs: 0, gaps: 0, contradictions: 0 },
            narrator: { success: false, durationMs: 0 },
            validation: { success: false, durationMs: 0, violations: 0 }
        },
        totalDurationMs: 0,
        generatedAt: new Date().toISOString()
    };
    try {
        firebase_functions_1.logger.info(`[NarrativePipeline] Starting pipeline for ${input.region}/${input.marketId}`);
        // ─────────────────────────────────────────────────────────────────────────
        // STAGE 1: CLASSIFICATION
        // ─────────────────────────────────────────────────────────────────────────
        let stageStart = Date.now();
        let classification;
        if (input.eventClassOverride) {
            classification = {
                eventClass: input.eventClassOverride,
                confidence: 'HIGH',
                matchedPatterns: [],
                matchedKeywords: ['override']
            };
        }
        else {
            classification = (0, event_classifier_1.classifyMarketEvent)(input.marketQuestion);
        }
        result.eventClass = classification.eventClass;
        result.classificationConfidence = classification.confidence;
        result.stages.classification = {
            success: true,
            durationMs: Date.now() - stageStart
        };
        firebase_functions_1.logger.info(`[NarrativePipeline] Classified as ${classification.eventClass} (${classification.confidence})`);
        // ─────────────────────────────────────────────────────────────────────────
        // STAGE 2: CHECK ARTIFACT AVAILABILITY
        // ─────────────────────────────────────────────────────────────────────────
        stageStart = Date.now();
        const blueprint = (0, information_blueprints_1.getBlueprint)(classification.eventClass);
        // Create full context with eventClass
        const fullContext = {
            marketId: input.marketId,
            marketQuestion: input.marketQuestion,
            region: input.region,
            eventClass: classification.eventClass
        };
        const availability = await (0, artifact_availability_1.checkAllArtifacts)(fullContext);
        result.stages.availability = {
            success: true,
            durationMs: Date.now() - stageStart,
            available: availability.summary.available,
            missing: availability.summary.missing + availability.summary.stale
        };
        firebase_functions_1.logger.info(`[NarrativePipeline] Availability: ${availability.summary.available} available, ${availability.summary.missing} missing, ${availability.summary.stale} stale`);
        // ─────────────────────────────────────────────────────────────────────────
        // STAGE 3: RETRIEVE MISSING ARTIFACTS
        // ─────────────────────────────────────────────────────────────────────────
        stageStart = Date.now();
        let retrievalResult = null;
        if (!input.skipRetrieval && availability.summary.requiresRetrieval > 0) {
            // Retrieve using new API
            retrievalResult = await (0, artifact_retriever_1.retrieveArtifacts)(fullContext, { skipCached: true });
            result.stages.retrieval = {
                success: true,
                durationMs: Date.now() - stageStart,
                retrieved: retrievalResult.summary.successful,
                failed: retrievalResult.summary.failed
            };
            firebase_functions_1.logger.info(`[NarrativePipeline] Retrieved ${retrievalResult.summary.successful} artifacts`);
        }
        else {
            result.stages.retrieval = {
                success: true,
                durationMs: Date.now() - stageStart,
                retrieved: 0,
                failed: 0
            };
            firebase_functions_1.logger.info('[NarrativePipeline] Skipping retrieval (disabled or no missing artifacts)');
        }
        // ─────────────────────────────────────────────────────────────────────────
        // STAGE 4: RUN CRITIC GAP-CHECK
        // ─────────────────────────────────────────────────────────────────────────
        stageStart = Date.now();
        // Reload artifacts after retrieval
        const currentArtifacts = await (0, artifact_availability_1.getMarketArtifacts)(input.region, input.marketId);
        // Re-check availability
        const updatedAvailability = await (0, artifact_availability_1.checkAllArtifacts)(fullContext);
        const gapCheck = await (0, critic_gap_check_1.runFullGapCheck)(input.marketId, classification.eventClass, updatedAvailability, currentArtifacts, input.observedIndicators);
        result.gapCheck = gapCheck;
        result.stages.gapCheck = {
            success: true,
            durationMs: Date.now() - stageStart,
            gaps: gapCheck.missingArtifacts.length + gapCheck.staleArtifacts.length,
            contradictions: gapCheck.contradictions.length
        };
        firebase_functions_1.logger.info(`[NarrativePipeline] Gap check: ${gapCheck.overallCoverage} coverage, ${gapCheck.contradictions.length} contradictions`);
        // ─────────────────────────────────────────────────────────────────────────
        // STAGE 5: GENERATE NARRATIVE
        // ─────────────────────────────────────────────────────────────────────────
        stageStart = Date.now();
        // Build missing artifacts list for narrator
        const missingArtifacts = [
            ...gapCheck.missingArtifacts.map(g => ({
                artifactType: g.artifactType,
                status: 'MISSING',
                required: g.required,
                reason: g.reason
            })),
            ...gapCheck.staleArtifacts.map(g => ({
                artifactType: g.artifactType,
                status: 'STALE',
                required: g.required,
                reason: g.reason
            }))
        ];
        const narratorInput = {
            marketId: input.marketId,
            marketQuestion: input.marketQuestion,
            region: input.region,
            eventClass: classification.eventClass,
            lockedProbability: input.lockedAssessment.probability,
            dominantOutcome: input.lockedAssessment.direction,
            confidence: input.lockedAssessment.confidence,
            indicators: {
                observed: input.observedIndicators,
                notObserved: input.notObservedIndicators
            },
            availableArtifacts: currentArtifacts,
            missingArtifacts
        };
        const narratorResult = await (0, contextual_narrator_1.generateContextualNarrative)(narratorInput);
        result.stages.narrator = {
            success: narratorResult.success,
            durationMs: Date.now() - stageStart
        };
        if (!narratorResult.success) {
            throw new Error(`Narrator failed: ${narratorResult.error}`);
        }
        firebase_functions_1.logger.info('[NarrativePipeline] Narrative generated');
        // ─────────────────────────────────────────────────────────────────────────
        // STAGE 6: VALIDATE OUTPUT
        // ─────────────────────────────────────────────────────────────────────────
        stageStart = Date.now();
        const validation = (0, forbidden_language_validator_1.validateNarrative)(narratorResult.narrative);
        (0, forbidden_language_validator_1.logValidationResult)(input.marketId, validation);
        result.validation = validation;
        result.stages.validation = {
            success: validation.valid,
            durationMs: Date.now() - stageStart,
            violations: validation.criticalCount
        };
        if (!validation.valid) {
            firebase_functions_1.logger.warn(`[NarrativePipeline] Validation failed with ${validation.criticalCount} critical violations`);
            // Try to sanitize if validation failed
            if (narratorResult.narrative) {
                narratorResult.narrative.bluf = (0, forbidden_language_validator_1.sanitizeText)(narratorResult.narrative.bluf);
                // Sanitize deep assessment sections
                const da = narratorResult.narrative.deepAssessment;
                da.whereHaveWeSeenThisBefore = (0, forbidden_language_validator_1.sanitizeText)(da.whereHaveWeSeenThisBefore);
                da.whatsHappeningNow = (0, forbidden_language_validator_1.sanitizeText)(da.whatsHappeningNow);
                da.whyDoTheseIndicatorsMatter = (0, forbidden_language_validator_1.sanitizeText)(da.whyDoTheseIndicatorsMatter);
                da.thingsThatCouldAlterThisAssessment = (0, forbidden_language_validator_1.sanitizeText)(da.thingsThatCouldAlterThisAssessment);
                da.whatWereWatching = (0, forbidden_language_validator_1.sanitizeText)(da.whatWereWatching);
                firebase_functions_1.logger.info('[NarrativePipeline] Applied sanitization to narrative');
            }
        }
        // ─────────────────────────────────────────────────────────────────────────
        // STAGE 7: WRITE TO RTDB
        // ─────────────────────────────────────────────────────────────────────────
        if (narratorResult.narrative) {
            // CRITICAL: Strip undefined values before RTDB write
            await db.ref(PATHS.context(input.region, input.marketId)).set((0, rtdb_utils_1.stripUndefinedDeep)(Object.assign(Object.assign({}, narratorResult.narrative), { updatedAt: new Date().toISOString(), runId })));
            firebase_functions_1.logger.info(`[NarrativePipeline] Wrote narrative to ${PATHS.context(input.region, input.marketId)}`);
        }
        // Build audit record with safe defaults (no undefined values)
        const auditRecord = {
            marketId: input.marketId,
            region: input.region,
            runId,
            timestamp: new Date().toISOString(),
            success: true,
            stages: result.stages,
            eventClass: classification.eventClass,
            artifactsUsed: Object.keys(currentArtifacts),
            gapsIdentified: gapCheck.missingArtifacts.map(g => g.artifactType),
            validationIssues: validation.criticalCount + validation.warningCount,
            // Safe defaults for optional fields
            narrativeViolations: validation.violations.length > 0
                ? validation.violations.slice(0, 10).map(v => `${v.location}: ${v.match}`)
                : []
        };
        // CRITICAL: Strip undefined values before RTDB write
        await db.ref(PATHS.audit(input.region, input.marketId, runId)).set((0, rtdb_utils_1.stripUndefinedDeep)(auditRecord));
        // Set result
        result.success = true;
        result.narrative = narratorResult.narrative;
        result.totalDurationMs = Date.now() - startTime;
        firebase_functions_1.logger.info(`[NarrativePipeline] Pipeline complete in ${result.totalDurationMs}ms`);
        return result;
    }
    catch (error) {
        firebase_functions_1.logger.error(`[NarrativePipeline] Pipeline failed:`, error.message);
        result.error = error.message;
        result.totalDurationMs = Date.now() - startTime;
        // Build failed audit record with safe defaults (no undefined values)
        const auditRecord = {
            marketId: input.marketId,
            region: input.region,
            runId,
            timestamp: new Date().toISOString(),
            success: false,
            stages: result.stages,
            eventClass: result.eventClass || 'unknown',
            artifactsUsed: [],
            gapsIdentified: [],
            validationIssues: 0,
            narrativeViolations: [],
            error: error.message
        };
        // CRITICAL: Strip undefined values before RTDB write
        await db.ref(PATHS.audit(input.region, input.marketId, runId)).set((0, rtdb_utils_1.stripUndefinedDeep)(auditRecord));
        return result;
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// CALLABLE FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * HTTP Callable function for triggering narrative generation
 */
exports.generateNarrative = (0, https_1.onCall)({
    secrets: [geminiApiKey],
    timeoutSeconds: 300,
    memory: '1GiB'
}, async (request) => {
    var _a, _b;
    const { marketId, region, forceRegenerate } = request.data;
    if (!marketId || !region) {
        throw new https_1.HttpsError('invalid-argument', 'marketId and region are required');
    }
    // Load market data from RTDB
    const db = (0, utils_1.getDb)();
    const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
    if (!marketSnap.exists()) {
        throw new https_1.HttpsError('not-found', `Market ${marketId} not found in ${region}`);
    }
    const market = marketSnap.val();
    // Check if narrative already exists
    if (!forceRegenerate) {
        const existingNarrative = await db.ref(PATHS.context(region, marketId)).once('value');
        if (existingNarrative.exists()) {
            return {
                success: true,
                cached: true,
                narrative: existingNarrative.val()
            };
        }
    }
    // Build pipeline input
    const assessment = market.deepAssessment || market.assessment || {};
    const input = {
        marketId,
        region,
        marketQuestion: market.question || market.title || '',
        lockedAssessment: {
            probability: assessment.probability || assessment.clampedProbability || 50,
            direction: assessment.dominantOutcome || (assessment.probability > 50 ? 'YES' : 'NO'),
            confidence: assessment.confidence || 'medium'
        },
        observedIndicators: ((_a = assessment.keyDrivers) === null || _a === void 0 ? void 0 : _a.map((d) => d.driver || d)) || [],
        notObservedIndicators: ((_b = assessment.keyRisks) === null || _b === void 0 ? void 0 : _b.map((r) => r.risk || r)) || [],
        forceRegenerate
    };
    const result = await generateNarrativePipeline(input);
    return result;
});
// ═══════════════════════════════════════════════════════════════════════════════
// BATCH FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Generate narratives for all markets in a region
 */
async function generateNarrativesForRegion(region, options = {}) {
    var _a, _b;
    const { limit = 50, skipExisting = true, skipRetrieval = false } = options;
    const db = (0, utils_1.getDb)();
    const marketsSnap = await db.ref(`polymarketMarkets/${region}`)
        .orderByKey()
        .limitToFirst(limit)
        .once('value');
    if (!marketsSnap.exists()) {
        return { success: 0, failed: 0, skipped: 0 };
    }
    const markets = marketsSnap.val();
    let success = 0;
    let failed = 0;
    let skipped = 0;
    for (const [marketId, market] of Object.entries(markets)) {
        try {
            // Check if narrative exists
            if (skipExisting) {
                const existing = await db.ref(PATHS.context(region, marketId)).once('value');
                if (existing.exists()) {
                    skipped++;
                    continue;
                }
            }
            const assessment = market.deepAssessment || market.assessment || {};
            const input = {
                marketId,
                region,
                marketQuestion: market.question || market.title || '',
                lockedAssessment: {
                    probability: assessment.probability || assessment.clampedProbability || 50,
                    direction: assessment.dominantOutcome || 'NO',
                    confidence: assessment.confidence || 'medium'
                },
                observedIndicators: ((_a = assessment.keyDrivers) === null || _a === void 0 ? void 0 : _a.map((d) => d.driver || d)) || [],
                notObservedIndicators: ((_b = assessment.keyRisks) === null || _b === void 0 ? void 0 : _b.map((r) => r.risk || r)) || [],
                skipRetrieval
            };
            const result = await generateNarrativePipeline(input);
            if (result.success) {
                success++;
            }
            else {
                failed++;
            }
            // Rate limit between markets
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
        catch (error) {
            firebase_functions_1.logger.error(`[NarrativePipeline] Failed for ${marketId}:`, error);
            failed++;
        }
    }
    return { success, failed, skipped };
}
//# sourceMappingURL=generateNarrativePipeline.js.map