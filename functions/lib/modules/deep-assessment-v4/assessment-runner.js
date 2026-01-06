"use strict";
/**
 * V4 ASSESSMENT RUNNER - Two-phase intelligence pipeline.
 * Phase 1: Analytical Core (probability). Phase 2: Senior Brief (narrative).
 * @version 4.4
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
// MAIN ASSESSMENT FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════
async function runV4Assessment(marketId, marketQuestion, marketDeadline, region, polymarketProb, context, intelligence, apiKey) {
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
    // Run Phase 1
    const phase1 = await runPhase1(marketId, marketQuestion, marketDeadline, region, polymarketProb, archetypeInfo, prior, confidenceBand, conflictInfo, intelligence.promptText, apiKey);
    // Run Phase 2
    const phase2 = await runPhase2(marketQuestion, phase1, intelligence, archetypeInfo.archetype, marketType, apiKey);
    // Create proof
    const assessmentProof = await createAssessmentProof(marketId, region, marketDeadline, phase1, assessmentTimestamp);
    // Build final assessment
    return buildFinalAssessment(marketId, phase1, phase2, polymarketProb, assessmentTimestamp, assessmentProof, context, intelligence);
}
// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 1: ANALYTICAL CORE
// ═══════════════════════════════════════════════════════════════════════════════
async function runPhase1(marketId, marketQuestion, marketDeadline, region, polymarketProb, archetypeInfo, prior, confidenceBand, conflictInfo, intelligenceText, apiKey) {
    const prompt = (0, prompts_1.buildPhase1Prompt)(marketQuestion, marketDeadline, region, polymarketProb, archetypeInfo, prior, confidenceBand, conflictInfo, intelligenceText);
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
function parsePhase1Response(response, defaultPrior) {
    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (!jsonMatch)
            throw new Error('No JSON found');
        return JSON.parse(jsonMatch[0]);
    }
    catch (e) {
        firebase_functions_1.logger.warn(`[V4] Phase 1 parse error: ${e}`);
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
async function runPhase2(marketQuestion, phase1, intelligence, archetype, marketType, apiKey) {
    var _a;
    const worldModelContext = getWorldModelContext(archetype, marketType);
    const prompt = (0, prompts_1.buildPhase2Prompt)(marketQuestion, phase1, intelligence, worldModelContext);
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
function buildFinalAssessment(marketId, phase1, phase2, polymarketProb, timestamp, proof, context, intelligence) {
    const dominantOutcome = (0, probability_processing_1.inferDominantOutcome)(phase2.bluf, phase1.clampedProbability, phase1.marketQuestion);
    const pricingResult = (0, pricing_1.classifyPricing)(phase1.clampedProbability, polymarketProb / 100);
    firebase_functions_1.logger.info(`[V4] Complete: ${phase1.clampedProbability}% (delta: ${pricingResult.deltaPP})`);
    return {
        probability: phase1.clampedProbability,
        dominantOutcome,
        confidence: phase1.confidenceLevel,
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
        _version: 'v4.4-with-tpd',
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
        }
    };
}
//# sourceMappingURL=assessment-runner.js.map