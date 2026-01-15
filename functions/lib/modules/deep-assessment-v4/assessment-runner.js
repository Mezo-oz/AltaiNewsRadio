"use strict";
/**
 * V4 ASSESSMENT RUNNER - Two-phase intelligence pipeline.
 * Phase 1: Analytical Core (probability). Phase 2: Senior Brief (narrative).
 * @version 4.5-osint
 *
 * V1.1 OSINT UPGRADE:
 *   - OSINT packets clustered into derived signals (tier-2-like)
 *   - ISW + OSINT reconciliation affects confidence
 *   - Devil's Advocate triggers on |Δ| ≥ 30pp from market
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.runV4Assessment = runV4Assessment;
const firebase_functions_1 = require("firebase-functions");
const crypto = __importStar(require("crypto"));
// ═══════════════════════════════════════════════════════════════════════════════
// V1.1 OSINT IMPORTS
// ═══════════════════════════════════════════════════════════════════════════════
const osint_synthesis_1 = require("../osint-synthesis");
const reconciliation_1 = require("../osint-synthesis/reconciliation");
const devils_advocate_1 = require("../challenge/devils-advocate");
// ═══════════════════════════════════════════════════════════════════════════════
// V1.2 RAG IMPORTS
// ═══════════════════════════════════════════════════════════════════════════════
const rag_1 = require("../rag");
const market_utils_1 = require("./market-utils");
const probability_processing_1 = require("./probability-processing");
const prompts_1 = require("./prompts");
const gemini_client_1 = require("./gemini-client");
const archetypes_1 = require("./archetypes");
const world_model_loader_1 = require("../world-model-loader");
const timestamps_1 = require("../timestamps");
const pricing_1 = require("../pricing");
const belief_layer_model_enforcement_1 = require("../belief-layer-model-enforcement");
// World model helper
function getWorldModelContext(archetype, marketType) {
    const model = (0, world_model_loader_1.loadWorldModelForPhase2)(archetype, marketType);
    return (0, world_model_loader_1.formatWorldModelForPhase2Prompt)(model);
}
// ═══════════════════════════════════════════════════════════════════════════════
// V1.1 OSINT HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Prepare OSINT context from AssessmentContext.
 * Synthesizes packets into derived signals and reconciles with ISW.
 * V1.2: Now includes optional RAG context retrieval.
 */
async function prepareOsintContext(context, region, marketId, marketQuestion, baseConfidence) {
    // Convert tier3 articles to OSINT packets
    const packets = context.tier3Articles.map(a => ({
        id: a.id,
        source: a.source,
        sourceType: mapSourceTypeToOsint(a.sourceType),
        timestamp: a.publishedAt || a.fetchedAt,
        region: a.regions[0] || region,
        text: a.fullText,
        actor: undefined,
        sourceBias: undefined
    }));
    // Synthesize signals
    const synthesis = (0, osint_synthesis_1.synthesizeOsintSignals)(packets, region, marketId);
    // Build ISW context from tier1 articles
    const iswContext = buildIswContext(context.tier1Articles);
    // Reconcile evidence
    const reconciliation = (0, reconciliation_1.reconcileEvidence)(iswContext, synthesis.signals);
    // Apply confidence modifier
    const adjustedConfidence = (0, reconciliation_1.applyConfidenceModifier)(baseConfidence, reconciliation.confidenceModifier);
    // V1.2: Retrieve RAG context (if enabled)
    let ragResult;
    if (rag_1.RAG_ENABLED) {
        try {
            const ragQuery = {
                question: marketQuestion,
                region: region,
            };
            ragResult = await (0, rag_1.retrieve)(ragQuery);
            firebase_functions_1.logger.info(`[V4-RAG] Retrieved ${ragResult.contexts.length} context items, ` +
                `fromCache: ${ragResult.fromCache}, time: ${ragResult.retrievalTimeMs}ms`);
        }
        catch (ragError) {
            // RAG failures are non-fatal - just log and continue
            firebase_functions_1.logger.warn('[V4-RAG] Retrieval failed, continuing without RAG context', ragError);
        }
    }
    return {
        signals: synthesis.signals,
        reconciliation,
        iswContext,
        adjustedConfidence,
        ragResult,
    };
}
/**
 * Map article sourceType to OSINT packet sourceType
 */
function mapSourceTypeToOsint(sourceType) {
    switch (sourceType) {
        case 'telegram': return 'telegram';
        case 'news': return 'local_media';
        default: return 'other';
    }
}
/**
 * Build ISW context from tier1 articles
 */
function buildIswContext(tier1Articles) {
    // Find ISW articles specifically
    const iswArticles = tier1Articles.filter(a => {
        var _a;
        return ((_a = a.source) === null || _a === void 0 ? void 0 : _a.toLowerCase().includes('isw')) ||
            a.sourceType === 'analysis';
    });
    if (iswArticles.length === 0) {
        return {
            available: false,
            summary: null,
            direction: 'uncertain',
            publishDate: null,
            ageHours: Infinity,
            isStale: true
        };
    }
    // Use most recent ISW article
    const mostRecent = iswArticles.sort((a, b) => (b.publishedAt || b.fetchedAt) - (a.publishedAt || a.fetchedAt))[0];
    const ageHours = mostRecent.ageHours ||
        (Date.now() - (mostRecent.publishedAt || mostRecent.fetchedAt)) / (60 * 60 * 1000);
    return {
        available: true,
        summary: mostRecent.title || mostRecent.fullText.substring(0, 500),
        direction: inferIswDirection(mostRecent.fullText),
        publishDate: mostRecent.publishedAt ? new Date(mostRecent.publishedAt).toISOString() : null,
        ageHours,
        isStale: ageHours > 72 // Tactical staleness threshold
    };
}
/**
 * Infer ISW direction from text
 */
function inferIswDirection(text) {
    const lower = text.toLowerCase();
    if (/escala|intensif|offensive|threat|advanc/i.test(lower))
        return 'escalation';
    if (/de.?escala|stabiliz|pause|withdraw|negotiat/i.test(lower))
        return 'de-escalation';
    if (/stable|unchanged|status.?quo|stalemate/i.test(lower))
        return 'stable';
    return 'uncertain';
}
/**
 * Check if Devil's Advocate should trigger and run it
 */
function checkAndRunDA(market, modelProbability, osintContext, currentConfidence) {
    // ═══════════════════════════════════════════════════════════════════════════════
    // GUARD: Skip DA if probabilities are invalid (prevents NaN cascades)
    // ═══════════════════════════════════════════════════════════════════════════════
    if (typeof modelProbability !== 'number' ||
        !Number.isFinite(modelProbability) ||
        typeof market.probability !== 'number' ||
        !Number.isFinite(market.probability)) {
        firebase_functions_1.logger.warn('[DevilsAdvocate] Skipped - invalid probability', {
            marketId: market.id,
            modelProbability,
            marketProbability: market.probability
        });
        return {
            triggered: false,
            deviation: 0,
            deviationDirection: 'model_higher',
            counterArguments: [],
            historicalComparisons: [],
            assumptionsToChallenge: [],
            marketRationaleHypotheses: [],
            confidenceAdjustmentSuggested: 'none',
            synthesizedChallenge: ''
        };
    }
    // Check if reconciliation already triggered DA
    const forceTrigger = osintContext.reconciliation.triggerDA;
    return (0, devils_advocate_1.runDevilsAdvocate)({
        marketId: market.id,
        marketQuestion: market.question,
        timeHorizon: market.timeHorizon || 'Unknown',
        modelProbability,
        marketProbability: market.probability,
        iswSummary: osintContext.iswContext.summary,
        derivedSignals: osintContext.signals,
        currentConfidence,
        marketLiquidity: market.liquidity
    }, {
        // Lower threshold if reconciliation flagged contradiction
        deviationThresholdPp: forceTrigger ? 20 : 30
    });
}
/**
 * Lower confidence by one discrete level
 */
function lowerConfidence(conf) {
    if (conf === 'high')
        return 'medium';
    if (conf === 'medium')
        return 'low';
    return 'low';
}
/**
 * Create OSINT audit log for transparency
 */
function createOsintAuditLog(osintContext, daResult, confidenceBefore, confidenceAfter) {
    return {
        derivedSignalsCount: osintContext.signals.length,
        daTriggered: daResult.triggered,
        confidenceBefore,
        confidenceAfter,
        evidenceAgreement: osintContext.reconciliation.agreement,
        reconciliationNotes: osintContext.reconciliation.notes
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN ASSESSMENT FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════
async function runV4Assessment(marketId, marketQuestion, marketDeadline, region, polymarketProb, context, intelligence, apiKey, probeOutput) {
    var _a, _b;
    const assessmentTimestamp = Date.now();
    // Detect market type and actor
    const marketType = (0, market_utils_1.inferMarketType)(marketQuestion);
    const actorFromQuestion = (0, market_utils_1.extractPrimaryActor)(marketQuestion, region);
    const primaryActor = actorFromQuestion !== null && actorFromQuestion !== void 0 ? actorFromQuestion : (0, market_utils_1.inferActorFromRegion)(region);
    // Get archetype info
    const archetypeInfo = (0, archetypes_1.getActorArchetype)(primaryActor);
    const prior = (0, archetypes_1.getApplicablePrior)(archetypeInfo.data, marketType);
    const confidenceBand = ((_b = (_a = archetypeInfo.data) === null || _a === void 0 ? void 0 : _a.confidenceBand) === null || _b === void 0 ? void 0 : _b.baseline) || null;
    // Check for great power conflict
    const conflictInfo = (0, probability_processing_1.isGreatPowerConflictMarket)(marketQuestion);
    firebase_functions_1.logger.info(`[V4] Actor: ${primaryActor || 'unknown'}, Prior: ${prior ? (prior * 100).toFixed(0) + '%' : 'none'}`);
    // ═══════════════════════════════════════════════════════════════════════════════
    // V1.1 OSINT INTEGRATION POINT 1: BEFORE PHASE 1
    // Synthesize OSINT packets into derived signals, reconcile with ISW
    // V1.2: Now also retrieves RAG context (if enabled)
    // ═══════════════════════════════════════════════════════════════════════════════
    const osintContext = await prepareOsintContext(context, region, marketId, marketQuestion, 'medium' // Base confidence
    );
    firebase_functions_1.logger.info(`[V4-OSINT] Derived ${osintContext.signals.length} signals, ` +
        `agreement: ${osintContext.reconciliation.agreement}, ` +
        `adjusted confidence: ${osintContext.adjustedConfidence}`);
    // Run Phase 1 (with OSINT context injected into prompt)
    const phase1 = await runPhase1(marketId, marketQuestion, marketDeadline, region, polymarketProb, archetypeInfo, prior, confidenceBand, conflictInfo, intelligence.promptText, apiKey, osintContext, probeOutput);
    // ═══════════════════════════════════════════════════════════════════════════════
    // V1.1 OSINT INTEGRATION POINT 2: AFTER PHASE 1, BEFORE PHASE 2
    // Run Devil's Advocate if model diverges ≥30pp from market
    // ═══════════════════════════════════════════════════════════════════════════════
    const daResult = checkAndRunDA({
        id: marketId,
        question: marketQuestion,
        probability: polymarketProb / 100,
        timeHorizon: marketDeadline || undefined,
        liquidity: 100000 // Default, could be passed in
    }, phase1.clampedProbability / 100, osintContext, phase1.confidenceLevel);
    // Apply confidence adjustment if DA suggests
    let finalConfidence = phase1.confidenceLevel;
    if (daResult.triggered && daResult.confidenceAdjustmentSuggested === 'lower') {
        finalConfidence = lowerConfidence(phase1.confidenceLevel);
        firebase_functions_1.logger.info(`[V4-DA] Confidence lowered: ${phase1.confidenceLevel} → ${finalConfidence}`);
    }
    // ═══════════════════════════════════════════════════════════════════════════════
    // V1.1 OSINT INTEGRATION POINT 3: PHASE 2 WITH DA CONTEXT
    // ═══════════════════════════════════════════════════════════════════════════════
    const phase2 = await runPhase2(marketQuestion, phase1, intelligence, archetypeInfo.archetype, marketType, apiKey, (0, devils_advocate_1.formatDAForPrompt)(daResult) // Add DA challenge to Phase 2
    );
    // Create proof
    const assessmentProof = await createAssessmentProof(marketId, region, marketDeadline, phase1, assessmentTimestamp);
    // Create OSINT audit log
    const osintAudit = createOsintAuditLog(osintContext, daResult, phase1.confidenceLevel, finalConfidence);
    // ═══════════════════════════════════════════════════════════════════════════════
    // PHASE 3: Consistency check between probe and full assessment (soft guard)
    // ═══════════════════════════════════════════════════════════════════════════════
    if (probeOutput) {
        const probeDiff = Math.abs(phase1.clampedProbability - probeOutput.probeProbability);
        if (probeDiff > 10) {
            firebase_functions_1.logger.warn(`[PHASE3] FULL_DEVIATION_FROM_PROBE: Full assessment (${phase1.clampedProbability}%) ` +
                `differs from probe (${probeOutput.probeProbability}%) by ${probeDiff}pp. ` +
                `Probe: ${probeOutput.probeConfidence} confidence, delta: ${probeOutput.delta > 0 ? '+' : ''}${probeOutput.delta}pp. ` +
                `Justification should be explicit in narrative.`);
        }
        else {
            firebase_functions_1.logger.info(`[PHASE3] Probe-Full consistency: ${probeDiff}pp difference (within 10pp tolerance)`);
        }
    }
    // Build final assessment (with OSINT audit attached)
    return buildFinalAssessment(marketId, phase1, phase2, polymarketProb, assessmentTimestamp, assessmentProof, context, intelligence, osintAudit, finalConfidence);
}
// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 1: ANALYTICAL CORE
// ═══════════════════════════════════════════════════════════════════════════════
async function runPhase1(marketId, marketQuestion, marketDeadline, region, polymarketProb, archetypeInfo, prior, confidenceBand, conflictInfo, intelligenceText, apiKey, osintContext, // V1.1: Optional OSINT context
probeOutput // PHASE 3: Optional probe output
) {
    // V1.1: Build OSINT-enhanced intelligence text
    let enhancedIntelligence = intelligenceText;
    if (osintContext && osintContext.signals.length > 0) {
        enhancedIntelligence = buildOsintEnhancedIntelligence(intelligenceText, osintContext);
    }
    const prompt = (0, prompts_1.buildPhase1Prompt)(marketQuestion, marketDeadline, region, polymarketProb, archetypeInfo, prior, confidenceBand, conflictInfo, enhancedIntelligence, probeOutput);
    (0, belief_layer_model_enforcement_1.requireBeliefLayerModel)(gemini_client_1.MODEL_CONFIG.BELIEF_LAYER, 'deep_assessment_v4_phase1');
    const response = await (0, gemini_client_1.callGemini)(prompts_1.PHASE1_SYSTEM_PROMPT, prompt, apiKey, 'BELIEF_LAYER');
    // Parse response
    const parsed = parsePhase1Response(response, prior);
    // Apply dampening and clamping
    let rawProbability = parsed.rawProbability;
    const dampeningResult = (0, probability_processing_1.dampenGreatPowerConfidence)(rawProbability, conflictInfo);
    if (dampeningResult.wasApplied) {
        rawProbability = dampeningResult.dampened;
    }
    const { clamped, wasApplied } = (0, probability_processing_1.clampProbability)(rawProbability, confidenceBand, parsed.breakConditionsMet || []);
    return {
        marketQuestion,
        assessmentType: parsed.assessmentType || 'EVIDENCE_DRIVEN',
        actorArchetype: archetypeInfo.archetype,
        archetypeSource: mapArchetypeSource(archetypeInfo),
        priorUsed: prior,
        confidenceBand,
        breakConditionsChecked: parsed.breakConditionsChecked || [],
        breakConditionsMet: parsed.breakConditionsMet || [],
        osintAdjustments: parsed.osintAdjustments || [],
        rawProbability,
        clampedProbability: clamped,
        clampApplied: wasApplied,
        keyDrivers: parsed.keyDrivers || [],
        uncertainties: parsed.uncertainties || [],
        confidenceLevel: parsed.confidenceLevel || 'medium'
    };
}
/**
 * V1.1: Build OSINT-enhanced intelligence text
 * Prepends derived OSINT signals and ISW context to the raw intelligence
 * V1.2: Now includes RAG context (if available)
 */
function buildOsintEnhancedIntelligence(baseIntelligence, osintContext) {
    const sections = [];
    // ISW Analytic Context (Tier-1)
    sections.push('═══════════════════════════════════════════════════════════════');
    sections.push('📊 ISW ANALYTIC CONTEXT (Tier-1)');
    sections.push('═══════════════════════════════════════════════════════════════');
    if (osintContext.iswContext.available) {
        sections.push(osintContext.iswContext.summary || 'ISW analysis available');
        if (osintContext.iswContext.isStale) {
            sections.push(`⚠️ ISW is ${Math.round(osintContext.iswContext.ageHours)}h old - may not reflect recent developments`);
        }
    }
    else {
        sections.push('No recent ISW analysis available for this market.');
    }
    sections.push('');
    // Derived OSINT Signals (Tier-2-like)
    sections.push('═══════════════════════════════════════════════════════════════');
    sections.push('📡 DERIVED OSINT SIGNALS (Tier-2)');
    sections.push('═══════════════════════════════════════════════════════════════');
    sections.push((0, osint_synthesis_1.formatSignalsForPrompt)(osintContext.signals));
    sections.push('');
    // Evidence Synthesis
    sections.push('═══════════════════════════════════════════════════════════════');
    sections.push('🔄 EVIDENCE SYNTHESIS');
    sections.push('═══════════════════════════════════════════════════════════════');
    sections.push(osintContext.reconciliation.synthesizedContext);
    if (osintContext.reconciliation.notes.length > 0) {
        sections.push(`Notes: ${osintContext.reconciliation.notes.join('; ')}`);
    }
    sections.push('');
    // V1.2: RAG Context (NON-AUTHORITATIVE)
    if (osintContext.ragResult && osintContext.ragResult.contexts.length > 0) {
        const formattedRag = (0, rag_1.formatContextBlock)(osintContext.ragResult);
        if (formattedRag.block) {
            sections.push(formattedRag.block);
            sections.push('');
        }
    }
    // Original intelligence
    sections.push(baseIntelligence);
    return sections.join('\n');
}
function parsePhase1Response(response, defaultPrior) {
    try {
        // Clean up common model response formatting issues
        let cleaned = response.trim();
        // Remove markdown code blocks (```json ... ``` or ``` ... ```)
        const codeBlockMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (codeBlockMatch) {
            cleaned = codeBlockMatch[1].trim();
        }
        // Try to extract JSON object
        const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            firebase_functions_1.logger.warn(`[V4] No JSON object found in response. First 500 chars: ${response.substring(0, 500)}`);
            throw new Error('No JSON found');
        }
        // Try to parse - handle nested braces correctly by finding balanced braces
        let jsonStr = jsonMatch[0];
        try {
            return JSON.parse(jsonStr);
        }
        catch (parseErr) {
            // If parse fails, try to find balanced JSON
            let depth = 0;
            let start = cleaned.indexOf('{');
            if (start === -1)
                throw new Error('No opening brace');
            for (let i = start; i < cleaned.length; i++) {
                if (cleaned[i] === '{')
                    depth++;
                if (cleaned[i] === '}')
                    depth--;
                if (depth === 0) {
                    jsonStr = cleaned.substring(start, i + 1);
                    break;
                }
            }
            return JSON.parse(jsonStr);
        }
    }
    catch (e) {
        firebase_functions_1.logger.warn(`[V4] Phase 1 parse error: ${e}`);
        firebase_functions_1.logger.warn(`[V4] Raw response (first 1000 chars): ${response.substring(0, 1000)}`);
        return {
            assessmentType: 'EVIDENCE_DRIVEN',
            rawProbability: defaultPrior ? defaultPrior * 100 : 50,
            keyDrivers: ['Unable to parse model response'],
            uncertainties: ['Model response parsing failed'],
            breakConditionsChecked: [],
            breakConditionsMet: [],
            osintAdjustments: [],
            confidenceLevel: 'low'
        };
    }
}
function mapArchetypeSource(info) {
    if (!info.found)
        return null;
    if (info.source === 'state')
        return 'STATE';
    if (info.source === 'non_state')
        return 'NON_STATE';
    return 'INFERRED';
}
// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 2: SENIOR INTELLIGENCE BRIEF
// ═══════════════════════════════════════════════════════════════════════════════
async function runPhase2(marketQuestion, phase1, intelligence, archetype, marketType, apiKey, daChallenge // V1.1: Optional Devil's Advocate challenge
) {
    var _a;
    const worldModelContext = getWorldModelContext(archetype, marketType);
    // V1.1: Build prompt with optional DA challenge
    let prompt = (0, prompts_1.buildPhase2Prompt)(marketQuestion, phase1, intelligence, worldModelContext);
    if (daChallenge) {
        prompt = prompt + '\n\n' + daChallenge + '\n\n' +
            'IMPORTANT: When the model\'s assessment significantly differs from market consensus, ' +
            'the narrative must acknowledge the disagreement explicitly and explain WHY the model\'s ' +
            'reasoning leads to a different conclusion. Do NOT simply dismiss the market as "wrong".';
    }
    const response = await (0, gemini_client_1.callGemini)(prompts_1.PHASE2_SYSTEM_PROMPT, prompt, apiKey, 'SYNTHESIS_LAYER');
    const blufMatch = response.match(/(?:BLUF|Bottom Line)[:\s]*([^\n]+(?:\n[^\n]+)?)/i);
    const bluf = ((_a = blufMatch === null || blufMatch === void 0 ? void 0 : blufMatch[1]) === null || _a === void 0 ? void 0 : _a.trim()) ||
        `Assessment: ${phase1.clampedProbability}% probability. ${phase1.keyDrivers[0] || ''}`;
    return {
        bluf,
        baselineContext: '',
        currentIndicators: '',
        whatWouldChange: '',
        keyUncertainties: '',
        fullBrief: response
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// PROOF CREATION
// ═══════════════════════════════════════════════════════════════════════════════
async function createAssessmentProof(marketId, region, marketDeadline, phase1, timestamp) {
    const proofPayload = JSON.stringify({
        marketId,
        probability: phase1.clampedProbability,
        dominantOutcome: phase1.clampedProbability >= 50 ? 'YES' : 'NO',
        bluf: phase1.keyDrivers[0] || '',
        timestamp
    });
    const hash = crypto.createHash('sha256').update(proofPayload).digest('hex');
    try {
        const timestampProof = await (0, timestamps_1.timestampAssessmentCommitment)(marketId, region, marketDeadline, {
            clampedProbability: phase1.clampedProbability,
            assessmentType: phase1.assessmentType,
            actorArchetype: phase1.actorArchetype,
            confidenceBand: phase1.confidenceBand,
            breakConditionsMet: phase1.breakConditionsMet,
        }, hash);
        return {
            hash: timestampProof.commitmentHash,
            method: 'sha256-opentimestamps',
            status: timestampProof.opentimestamps.status === 'pending' ? 'pending' :
                timestampProof.opentimestamps.status === 'stamped' ? 'verified' : 'failed',
            createdAt: timestamp,
            otsProofRef: timestampProof.opentimestamps.proofBase64 ?
                `assessmentProofs/${region}/${marketId}` : undefined,
        };
    }
    catch (e) {
        firebase_functions_1.logger.warn(`[V4] Timestamp proof failed: ${e}`);
        return { hash, method: 'sha256', status: 'failed', createdAt: timestamp };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// FINAL ASSEMBLY
// ═══════════════════════════════════════════════════════════════════════════════
function buildFinalAssessment(marketId, phase1, phase2, polymarketProb, timestamp, proof, context, intelligence, osintAudit, // V1.1: OSINT audit log
finalConfidence // V1.1: Adjusted confidence
) {
    const dominantOutcome = (0, probability_processing_1.inferDominantOutcome)(phase2.bluf, phase1.clampedProbability, phase1.marketQuestion);
    const pricingResult = (0, pricing_1.classifyPricing)(phase1.clampedProbability, polymarketProb / 100);
    // V1.1: Use adjusted confidence if provided
    const confidence = finalConfidence !== null && finalConfidence !== void 0 ? finalConfidence : phase1.confidenceLevel;
    firebase_functions_1.logger.info(`[V4] Complete: ${phase1.clampedProbability}% (delta: ${pricingResult.deltaPP})` +
        ((osintAudit === null || osintAudit === void 0 ? void 0 : osintAudit.daTriggered) ? ` [DA triggered]` : ''));
    return {
        probability: phase1.clampedProbability,
        dominantOutcome,
        confidence, // V1.1: May be adjusted by DA
        bluf: phase2.bluf,
        reasoning: phase2.fullBrief,
        keyDrivers: phase1.keyDrivers,
        keyRisks: phase1.uncertainties,
        signposts: phase1.breakConditionsChecked.slice(0, 3),
        timestamp,
        pricing: {
            signal: pricingResult.signal,
            explanation: pricingResult.explanation,
            isMaterialDivergence: pricingResult.isMaterialDivergence
        },
        _polymarketProb: polymarketProb,
        _delta: pricingResult.deltaPP,
        _model: gemini_client_1.MODEL_CONFIG.BELIEF_LAYER,
        _version: 'v4.5-osint', // V1.1: Updated version
        assessmentProof: proof,
        _v4Audit: {
            phase1,
            phase2Timestamp: timestamp,
            archetypePriors: {
                archetype: phase1.actorArchetype,
                source: phase1.archetypeSource,
                prior: phase1.priorUsed,
                confidenceBand: phase1.confidenceBand,
            },
            clampingApplied: phase1.clampApplied,
            rawVsClampedDelta: phase1.rawProbability - phase1.clampedProbability,
            breakConditions: {
                checked: phase1.breakConditionsChecked,
                met: phase1.breakConditionsMet,
            },
            worldModelUsed: phase1.actorArchetype || null,
            articlesUsed: intelligence.articlesIncluded,
            totalWords: context.totalWords,
            sources: context.sourcesCovered,
        },
        // V1.1: OSINT audit for transparency
        _osintAudit: osintAudit || undefined
    };
}
//# sourceMappingURL=assessment-runner.js.map