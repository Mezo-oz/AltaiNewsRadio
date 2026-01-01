"use strict";
/**
 * DEEP ASSESSMENT V4 — Two-Phase Intelligence Architecture
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * ARCHITECTURE OVERVIEW
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * PHASE 1: Analytical Core (NOT user-facing)
 * - Cold, mechanical, strict
 * - Anchors to structural priors
 * - Applies confidence band clamping
 * - Outputs structured JSON
 * - Probability is LOCKED after this phase
 *
 * PHASE 2: Senior Intelligence Brief (User-facing)
 * - Calm, professional, confident prose
 * - CANNOT modify probability
 * - Explains the judgment
 * - Uses world models for context
 *
 * POST-PROCESSING PIPELINE:
 * 1. Deep Assessment V4 (raw model output)
 * 2. Epistemic Guardrails (caps, abstain, base rates)
 * 3. Temporal Probability Decay (time-consistent forecasting)
 * 4. Final Output
 *
 * @version 4.4
 * @author Altai Intelligence Engine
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
exports.ACTOR_ARCHETYPE_MAP = exports.NON_STATE_ARCHETYPES = exports.STATE_ARCHETYPES = exports.batchDeepAssessV4 = exports.deepAssessV4 = void 0;
exports.runV4Assessment = runV4Assessment;
exports.inferMarketType = inferMarketType;
exports.extractPrimaryActor = extractPrimaryActor;
exports.inferActorFromRegion = inferActorFromRegion;
exports.inferDominantOutcome = inferDominantOutcome;
exports.clampProbability = clampProbability;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const crypto = __importStar(require("crypto"));
const utils_1 = require("../utils");
const assessment_data_1 = require("./assessment-data");
const anchorAssessment_1 = require("./anchorAssessment");
const requireApiKey_1 = require("../api/auth/requireApiKey");
const world_model_loader_1 = require("./world-model-loader");
const timestamps_1 = require("./timestamps");
const pricing_1 = require("./pricing");
// ═══════════════════════════════════════════════════════════════════════════════
// MODULE IMPORTS
// ═══════════════════════════════════════════════════════════════════════════════
const epistemic_guardrails_1 = require("./epistemic-guardrails");
const archetype_priors_1 = require("./archetype-priors");
Object.defineProperty(exports, "STATE_ARCHETYPES", { enumerable: true, get: function () { return archetype_priors_1.STATE_ARCHETYPES; } });
Object.defineProperty(exports, "NON_STATE_ARCHETYPES", { enumerable: true, get: function () { return archetype_priors_1.NON_STATE_ARCHETYPES; } });
Object.defineProperty(exports, "ACTOR_ARCHETYPE_MAP", { enumerable: true, get: function () { return archetype_priors_1.ACTOR_ARCHETYPE_MAP; } });
const geminiApiKey = (0, params_1.defineSecret)('GEMINI_API_KEY');
const API_KEYS_FIRESTORE_DB_ID = (0, params_1.defineSecret)("API_KEYS_FIRESTORE_DB_ID");
// ═══════════════════════════════════════════════════════════════════════════════
// MARKET TYPE & ACTOR DETECTION
// ═══════════════════════════════════════════════════════════════════════════════
function inferMarketType(question) {
    if (!question)
        return 'GENERAL';
    const q = question.toLowerCase();
    if (q.includes('ceasefire') || q.includes('armistice') || q.includes('truce') ||
        q.includes('peace deal') || q.includes('peace agreement')) {
        return 'CEASEFIRE';
    }
    if (q.includes('capture') || q.includes('seize') || q.includes('annex') ||
        q.includes('invade') || q.includes('fall of') || q.includes('control of')) {
        return 'TERRITORIAL';
    }
    if (q.includes('attack') || q.includes('strike') || q.includes('military') ||
        q.includes('bomb') || q.includes('war') || q.includes('invasion')) {
        return 'MILITARY_ACTION';
    }
    if (q.includes('join nato') || q.includes('join eu') || q.includes('membership') ||
        q.includes('alliance') || q.includes('accession')) {
        return 'ALLIANCE_MEMBERSHIP';
    }
    if (q.includes('president') || q.includes('prime minister') || q.includes('leader') ||
        q.includes('power') || q.includes('election') || q.includes('resign') ||
        q.includes('removed') || q.includes('ousted') || q.includes('step down')) {
        return 'POLITICAL_LEADERSHIP';
    }
    if (q.includes('negotiate') || q.includes('agreement') || q.includes('treaty') ||
        q.includes('talks') || q.includes('diplomatic')) {
        return 'DIPLOMATIC';
    }
    return 'GENERAL';
}
function extractPrimaryActor(question, region) {
    const actorPatterns = Object.keys(archetype_priors_1.ACTOR_ARCHETYPE_MAP);
    const q = question.toLowerCase();
    for (const actor of actorPatterns) {
        if (q.includes(actor.toLowerCase())) {
            return actor;
        }
    }
    return null;
}
const regionActorMap = {
    'ukraine': 'Ukraine',
    'russia': 'Russia',
    'china': 'China',
    'iran': 'Iran',
    'israel': 'Israel',
    'gaza': 'Hamas',
    'yemen': 'Houthis',
    'syria': 'Syria',
    'north-korea': 'North Korea',
    'taiwan': 'China',
    'pakistan': 'Pakistan',
    'india': 'India',
    'turkey': 'Turkey',
};
function inferActorFromRegion(region) {
    if (!region)
        return null;
    return regionActorMap[region.toLowerCase()] || null;
}
// ═══════════════════════════════════════════════════════════════════════════════
// PROBABILITY CLAMPING
// ═══════════════════════════════════════════════════════════════════════════════
function clampProbability(rawProbability, confidenceBand, breakConditionsMet) {
    if (!confidenceBand) {
        return { clamped: rawProbability, wasApplied: false };
    }
    const [minBand, maxBand] = confidenceBand;
    const minPct = minBand * 100;
    const maxPct = maxBand * 100;
    if (breakConditionsMet.length > 0) {
        firebase_functions_1.logger.info(`[V4] Break conditions met: ${breakConditionsMet.join(', ')} — bypassing confidence band`);
        return { clamped: rawProbability, wasApplied: false };
    }
    if (rawProbability < minPct) {
        firebase_functions_1.logger.info(`[V4] Clamping probability from ${rawProbability}% to ${minPct}% (min band)`);
        return { clamped: minPct, wasApplied: true };
    }
    if (rawProbability > maxPct) {
        firebase_functions_1.logger.info(`[V4] Clamping probability from ${rawProbability}% to ${maxPct}% (max band)`);
        return { clamped: maxPct, wasApplied: true };
    }
    return { clamped: rawProbability, wasApplied: false };
}
// ═══════════════════════════════════════════════════════════════════════════════
// DOMINANT OUTCOME INFERENCE
// ═══════════════════════════════════════════════════════════════════════════════
function inferDominantOutcome(_bluf, probability, marketQuestion) {
    const outcome = probability >= 50 ? 'YES' : 'NO';
    firebase_functions_1.logger.info(`[V4] Dominant outcome: ${outcome} (probability=${probability}%, P(YES) interpretation)`);
    return outcome;
}
// ═══════════════════════════════════════════════════════════════════════════════
// GREAT POWER CONFLICT DAMPENING
// ═══════════════════════════════════════════════════════════════════════════════
function isGreatPowerConflictMarket(question) {
    const q = question.toLowerCase();
    if ((q.includes('nato') && q.includes('russia')) ||
        (q.includes('nato') && q.includes('russian'))) {
        if (q.includes('military') || q.includes('clash') || q.includes('war') ||
            q.includes('attack') || q.includes('conflict') || q.includes('strike')) {
            return { isGreatPower: true, conflictType: 'nato_russia', baseRateCap: 35 };
        }
    }
    if ((q.includes('united states') || q.includes('u.s.') || q.includes('us ') || q.includes('america')) &&
        q.includes('china')) {
        if (q.includes('military') || q.includes('war') || q.includes('conflict') ||
            q.includes('attack') || q.includes('invasion')) {
            return { isGreatPower: true, conflictType: 'us_china', baseRateCap: 30 };
        }
    }
    if (q.includes('nuclear') && (q.includes('use') || q.includes('weapon') || q.includes('strike') || q.includes('attack'))) {
        return { isGreatPower: true, conflictType: 'nuclear', baseRateCap: 15 };
    }
    if (q.includes('world war') || q.includes('global war') ||
        (q.includes('great power') && q.includes('war'))) {
        return { isGreatPower: true, conflictType: 'general_great_power', baseRateCap: 25 };
    }
    return { isGreatPower: false, conflictType: null, baseRateCap: 100 };
}
function dampenGreatPowerConfidence(rawProbability, conflictInfo) {
    if (!conflictInfo.isGreatPower) {
        return { dampened: rawProbability, wasApplied: false, explanation: 'Not a great power conflict market' };
    }
    const cap = conflictInfo.baseRateCap;
    if (rawProbability <= cap) {
        return {
            dampened: rawProbability,
            wasApplied: false,
            explanation: `Raw probability (${rawProbability}%) within reasonable bounds for ${conflictInfo.conflictType}`
        };
    }
    const baseRates = {
        'nato_russia': 5,
        'us_china': 3,
        'nuclear': 1,
        'general_great_power': 5
    };
    const baseRate = baseRates[conflictInfo.conflictType || 'general_great_power'] || 5;
    const blendWeight = 0.3;
    let dampened = rawProbability * (1 - blendWeight) + baseRate * blendWeight;
    if (dampened > cap)
        dampened = cap;
    if (dampened > rawProbability)
        dampened = rawProbability;
    firebase_functions_1.logger.info(`[V4] Great power dampening: ${rawProbability}% → ${dampened.toFixed(1)}% (${conflictInfo.conflictType}, cap: ${cap}%)`);
    return {
        dampened: Math.round(dampened),
        wasApplied: true,
        explanation: `Dampened from ${rawProbability}% to ${Math.round(dampened)}% due to ${conflictInfo.conflictType} base-rate constraints`
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// WORLD MODEL LOADING
// ═══════════════════════════════════════════════════════════════════════════════
function getWorldModelContext(archetype, marketType) {
    const model = (0, world_model_loader_1.loadWorldModelForPhase2)(archetype, marketType);
    return (0, world_model_loader_1.formatWorldModelForPhase2Prompt)(model);
}
// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 1: ANALYTICAL CORE
// ═══════════════════════════════════════════════════════════════════════════════
const PHASE1_SYSTEM_PROMPT = `ROLE:
You are the Analytical Core of an intelligence assessment system. Your task is COLD, MECHANICAL analysis.

OUTPUT REQUIREMENTS:
- You MUST output ONLY valid JSON
- NO markdown, NO prose, NO explanations outside JSON
- Probability is a number from 0-100 (e.g., 35 means 35%)

JUDGMENT ANCHORING:
- START from structural priors when provided
- ONLY deviate when break conditions are credibly met
- Default to structural baseline absent strong contrary signals

CONFIDENCE LEVELS:
- "high": Strong structural prior OR multiple confirming indicators
- "medium": Moderate evidence, some uncertainty
- "low": Limited data, high uncertainty, conflicting signals

JSON SCHEMA:
{
  "assessmentType": "STRUCTURAL_PRIOR_DOMINANT" | "EVIDENCE_DRIVEN" | "MIXED",
  "rawProbability": <number 0-100>,
  "keyDrivers": [<string>, <string>, ...],
  "uncertainties": [<string>, <string>, ...],
  "breakConditionsChecked": [<string>, ...],
  "breakConditionsMet": [<string>, ...],
  "osintAdjustments": [{"signal": "<string>", "direction": "up"|"down", "magnitude": "weak"|"moderate"|"strong"}],
  "confidenceLevel": "high" | "medium" | "low"
}`;
function buildPhase1Prompt(marketQuestion, marketDeadline, region, polymarketProb, archetypeInfo, prior, confidenceBand, conflictInfo, intelligenceText) {
    var _a, _b;
    const archetypeSection = archetypeInfo.found
        ? `ARCHETYPE: ${archetypeInfo.archetype} (${archetypeInfo.source})
PRIOR: ${prior ? (prior * 100).toFixed(0) + '%' : 'none'}
BREAK CONDITIONS: ${((_b = (_a = archetypeInfo.data) === null || _a === void 0 ? void 0 : _a.breakConditions) === null || _b === void 0 ? void 0 : _b.join(', ')) || 'none specified'}`
        : `ARCHETYPE: Unknown (no structural prior available)`;
    const bandSection = confidenceBand
        ? `CONFIDENCE BAND: [${(confidenceBand[0] * 100).toFixed(0)}%, ${(confidenceBand[1] * 100).toFixed(0)}%]
Your probability MUST stay within this band UNLESS a break condition is credibly met.`
        : `CONFIDENCE BAND: None (wide uncertainty allowed)`;
    const conflictSection = conflictInfo.isGreatPower
        ? `⚠️ GREAT POWER CONFLICT CONSTRAINT:
This is a ${conflictInfo.conflictType} market. Historical base rates strongly constrain probability.
Maximum reasonable probability: ${conflictInfo.baseRateCap}%
Apply extreme scrutiny to any evidence suggesting higher probability.`
        : '';
    return `MARKET QUESTION: ${marketQuestion}
${marketDeadline ? `DEADLINE: ${marketDeadline}` : ''}
REGION: ${region}
POLYMARKET PROBABILITY: ${polymarketProb}%

${archetypeSection}

${bandSection}

${conflictSection}

═══════════════════════════════════════════════════════════════
INTELLIGENCE CONTEXT
═══════════════════════════════════════════════════════════════
${intelligenceText}

Analyze this information and output your assessment as JSON.`;
}
// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 2: SENIOR INTELLIGENCE BRIEF
// ═══════════════════════════════════════════════════════════════════════════════
const PHASE2_SYSTEM_PROMPT = `ROLE:
You are a Senior Intelligence Analyst writing a brief for policymakers.

STYLE:
- Calm, professional, confident
- No hedging or excessive caveats
- Lead with the bottom line
- Explain the judgment, don't justify it

STRUCTURE:
1. BLUF (Bottom Line Up Front): 1-2 sentences with the core assessment
2. Key factors driving the assessment
3. What would change this assessment
4. Confidence level explanation

OUTPUT:
Write a brief in plain prose (NOT JSON). Maximum 400 words.`;
function buildPhase2Prompt(marketQuestion, phase1, intelligence, worldModelContext) {
    return `MARKET QUESTION: ${marketQuestion}

LOCKED PROBABILITY: ${phase1.clampedProbability}%
DOMINANT OUTCOME: ${phase1.clampedProbability >= 50 ? 'YES' : 'NO'}
CONFIDENCE: ${phase1.confidenceLevel}
ASSESSMENT TYPE: ${phase1.assessmentType}

KEY DRIVERS:
${phase1.keyDrivers.map(d => `• ${d}`).join('\n')}

KEY UNCERTAINTIES:
${phase1.uncertainties.map(u => `• ${u}`).join('\n')}

${worldModelContext}

Write a senior intelligence brief that EXPLAINS (not justifies) why the probability is ${phase1.clampedProbability}%.`;
}
// ═══════════════════════════════════════════════════════════════════════════════
// GEMINI API CALL
// ═══════════════════════════════════════════════════════════════════════════════
async function callGemini(systemPrompt, userPrompt, apiKey) {
    var _a, _b, _c, _d, _e;
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: [
                { role: 'user', parts: [{ text: systemPrompt + '\n\n' + userPrompt }] }
            ],
            generationConfig: {
                temperature: 0.3,
                maxOutputTokens: 2048
            }
        })
    });
    if (!response.ok) {
        const error = await response.text();
        throw new Error(`Gemini API error: ${error}`);
    }
    const data = await response.json();
    return ((_e = (_d = (_c = (_b = (_a = data.candidates) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.content) === null || _c === void 0 ? void 0 : _c.parts) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.text) || '';
}
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN V4 ASSESSMENT FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════
async function runV4Assessment(marketId, marketQuestion, marketDeadline, region, polymarketProb, context, intelligence) {
    var _a, _b;
    const apiKey = geminiApiKey.value();
    const assessmentTimestamp = Date.now();
    // Detect market type and actor
    const marketType = inferMarketType(marketQuestion);
    const actorFromQuestion = extractPrimaryActor(marketQuestion, region);
    const primaryActor = actorFromQuestion !== null && actorFromQuestion !== void 0 ? actorFromQuestion : inferActorFromRegion(region);
    // Get archetype info
    const archetypeInfo = (0, archetype_priors_1.getActorArchetype)(primaryActor);
    const prior = (0, archetype_priors_1.getApplicablePrior)(archetypeInfo.data, marketType);
    const confidenceBand = ((_b = (_a = archetypeInfo.data) === null || _a === void 0 ? void 0 : _a.confidenceBand) === null || _b === void 0 ? void 0 : _b.baseline) || null;
    // Check for great power conflict
    const conflictInfo = isGreatPowerConflictMarket(marketQuestion);
    firebase_functions_1.logger.info(`[V4 Phase1] Actor: ${primaryActor || 'unknown'}, Archetype: ${archetypeInfo.archetype || 'none'}`);
    firebase_functions_1.logger.info(`[V4 Phase1] Prior: ${prior ? (prior * 100).toFixed(0) + '%' : 'none'}, Band: ${confidenceBand ? `[${(confidenceBand[0] * 100).toFixed(0)}%, ${(confidenceBand[1] * 100).toFixed(0)}%]` : 'none'}`);
    // ═══════════════════════════════════════════════════════════════════════════
    // PHASE 1: Analytical Core
    // ═══════════════════════════════════════════════════════════════════════════
    const phase1Prompt = buildPhase1Prompt(marketQuestion, marketDeadline, region, polymarketProb, archetypeInfo, prior, confidenceBand, conflictInfo, intelligence.promptText);
    const phase1Raw = await callGemini(PHASE1_SYSTEM_PROMPT, phase1Prompt, apiKey);
    // Parse Phase 1 JSON
    let parsed;
    try {
        const jsonMatch = phase1Raw.match(/\{[\s\S]*\}/);
        if (!jsonMatch)
            throw new Error('No JSON found in response');
        parsed = JSON.parse(jsonMatch[0]);
    }
    catch (e) {
        firebase_functions_1.logger.warn(`[V4] Phase 1 parse error, using defaults: ${e}`);
        parsed = {
            assessmentType: 'EVIDENCE_DRIVEN',
            rawProbability: prior ? prior * 100 : 50,
            keyDrivers: ['Unable to parse model response'],
            uncertainties: ['Model response parsing failed'],
            breakConditionsChecked: [],
            breakConditionsMet: [],
            osintAdjustments: [],
            confidenceLevel: 'low'
        };
    }
    // Extract and validate probability
    let rawProbability = parsed.rawProbability;
    if (typeof rawProbability !== 'number' || rawProbability < 0 || rawProbability > 100) {
        rawProbability = prior ? prior * 100 : 50;
    }
    // Apply great power dampening
    const originalRawProbability = rawProbability;
    const dampeningResult = dampenGreatPowerConfidence(rawProbability, conflictInfo);
    if (dampeningResult.wasApplied) {
        firebase_functions_1.logger.info(`[V4 Phase1] GREAT POWER DAMPENING: ${rawProbability}% → ${dampeningResult.dampened}%`);
        rawProbability = dampeningResult.dampened;
    }
    // Apply confidence band clamping
    const breakConditionsMet = parsed.breakConditionsMet || [];
    const { clamped, wasApplied } = clampProbability(rawProbability, confidenceBand, breakConditionsMet);
    if (wasApplied) {
        firebase_functions_1.logger.info(`[V4 Phase1] CLAMPING APPLIED: ${rawProbability}% → ${clamped}%`);
    }
    const phase1 = {
        marketQuestion,
        assessmentType: parsed.assessmentType || 'EVIDENCE_DRIVEN',
        actorArchetype: archetypeInfo.archetype,
        archetypeSource: archetypeInfo.source === 'state' ? 'STATE' :
            archetypeInfo.source === 'non_state' ? 'NON_STATE' :
                archetypeInfo.found ? 'INFERRED' : null,
        priorUsed: prior,
        confidenceBand,
        breakConditionsChecked: parsed.breakConditionsChecked || [],
        breakConditionsMet,
        osintAdjustments: parsed.osintAdjustments || [],
        rawProbability,
        clampedProbability: clamped,
        clampApplied: wasApplied,
        keyDrivers: parsed.keyDrivers || [],
        uncertainties: parsed.uncertainties || [],
        confidenceLevel: parsed.confidenceLevel || 'medium'
    };
    // ═══════════════════════════════════════════════════════════════════════════
    // PHASE 2: Senior Intelligence Brief
    // ═══════════════════════════════════════════════════════════════════════════
    const worldModelContext = getWorldModelContext(archetypeInfo.archetype, marketType);
    const phase2Prompt = buildPhase2Prompt(marketQuestion, phase1, intelligence, worldModelContext);
    const phase2Raw = await callGemini(PHASE2_SYSTEM_PROMPT, phase2Prompt, apiKey);
    const phase2Timestamp = Date.now();
    // Extract BLUF from phase 2
    const blufMatch = phase2Raw.match(/(?:BLUF|Bottom Line)[:\s]*([^\n]+(?:\n[^\n]+)?)/i);
    const bluf = blufMatch
        ? blufMatch[1].trim()
        : `Assessment: ${phase1.clampedProbability}% probability. ${phase1.keyDrivers[0] || 'See detailed analysis.'}`;
    const phase2 = {
        bluf,
        baselineContext: '',
        currentIndicators: '',
        whatWouldChange: '',
        keyUncertainties: '',
        fullBrief: phase2Raw
    };
    // ═══════════════════════════════════════════════════════════════════════════
    // CREATE ASSESSMENT PROOF
    // ═══════════════════════════════════════════════════════════════════════════
    const proofPayload = JSON.stringify({
        marketId,
        probability: phase1.clampedProbability,
        dominantOutcome: phase1.clampedProbability >= 50 ? 'YES' : 'NO',
        bluf,
        timestamp: assessmentTimestamp
    });
    const phase1Hash = crypto.createHash('sha256').update(proofPayload).digest('hex');
    let timestampProof = null;
    try {
        timestampProof = await (0, timestamps_1.timestampAssessmentCommitment)(marketId, region, marketDeadline, {
            clampedProbability: phase1.clampedProbability,
            assessmentType: phase1.assessmentType,
            actorArchetype: phase1.actorArchetype,
            confidenceBand: phase1.confidenceBand,
            breakConditionsMet: phase1.breakConditionsMet,
        }, phase1Hash);
    }
    catch (e) {
        firebase_functions_1.logger.warn(`[V4] Timestamp proof failed: ${e}`);
    }
    const assessmentProof = timestampProof ? {
        hash: timestampProof.commitmentHash,
        method: 'sha256-opentimestamps',
        status: timestampProof.opentimestamps.status === 'pending' ? 'pending' :
            timestampProof.opentimestamps.status === 'stamped' ? 'verified' : 'failed',
        createdAt: assessmentTimestamp,
        otsProofRef: timestampProof.opentimestamps.proofBase64 ?
            `assessmentProofs/${region}/${marketId}` : undefined,
    } : {
        hash: phase1Hash,
        method: 'sha256',
        status: 'failed',
        createdAt: assessmentTimestamp,
    };
    // ═══════════════════════════════════════════════════════════════════════════
    // BUILD FINAL ASSESSMENT
    // ═══════════════════════════════════════════════════════════════════════════
    const dominantOutcome = inferDominantOutcome(phase2.bluf, phase1.clampedProbability, marketQuestion);
    const pricingResult = (0, pricing_1.classifyPricing)(phase1.clampedProbability, polymarketProb / 100);
    const finalAssessment = {
        probability: phase1.clampedProbability,
        dominantOutcome,
        confidence: phase1.confidenceLevel,
        bluf: phase2.bluf,
        reasoning: phase2.fullBrief,
        keyDrivers: phase1.keyDrivers,
        keyRisks: phase1.uncertainties,
        signposts: phase1.breakConditionsChecked.slice(0, 3),
        timestamp: assessmentTimestamp,
        pricing: {
            signal: pricingResult.signal,
            explanation: pricingResult.explanation,
            isMaterialDivergence: pricingResult.isMaterialDivergence
        },
        _polymarketProb: polymarketProb,
        _delta: pricingResult.deltaPP,
        _model: 'gemini-2.0-flash',
        _version: 'v4.4-with-tpd',
        assessmentProof,
        _v4Audit: {
            phase1,
            phase2Timestamp,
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
    firebase_functions_1.logger.info(`[V4] Assessment complete: ${phase1.clampedProbability}% (raw: ${phase1.rawProbability}%, delta from market: ${finalAssessment._delta})`);
    return finalAssessment;
}
// ═══════════════════════════════════════════════════════════════════════════════
// HTTP ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════════
exports.deepAssessV4 = (0, https_1.onRequest)({
    cors: true,
    memory: '1GiB',
    timeoutSeconds: 180,
    secrets: [geminiApiKey, API_KEYS_FIRESTORE_DB_ID]
}, async (req, res) => {
    var _a, _b;
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    const { scopes } = await (0, requireApiKey_1.requireApiKey)(req);
    if (!scopes.assessments) {
        res.status(403).json({ error: "Missing scope: assessments" });
        return;
    }
    try {
        const { region, marketId } = req.body || req.query;
        if (!region || !marketId) {
            res.status(400).json({ error: 'Missing region or marketId' });
            return;
        }
        const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
        const market = marketSnap.val();
        if (!market) {
            res.status(404).json({ error: 'Market not found' });
            return;
        }
        const marketQuestion = market.question || market.title;
        const normalizedQuestion = typeof marketQuestion === 'string' ? marketQuestion : '';
        const normalizedRegion = typeof region === 'string' ? region.toLowerCase().trim() : undefined;
        const marketType = inferMarketType(normalizedQuestion);
        const actorFromQuestion = extractPrimaryActor(normalizedQuestion, normalizedRegion);
        const primaryActor = actorFromQuestion !== null && actorFromQuestion !== void 0 ? actorFromQuestion : inferActorFromRegion(normalizedRegion);
        const marketDeadline = market.deadline || market.endDate || null;
        const polymarketProb = ((_b = (_a = market.outcomes) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.price)
            ? Math.round(market.outcomes[0].price * 100)
            : 50;
        // Parse market times for temporal decay
        const marketStartTime = market.createdAt || market.startDate || null;
        const marketResolutionTime = market.endDate || market.deadline
            ? new Date(market.endDate || market.deadline).getTime()
            : null;
        firebase_functions_1.logger.info(`[V4] Assessing: "${normalizedQuestion}" (deadline: ${marketDeadline})`);
        firebase_functions_1.logger.info(`[V4] Type: ${marketType}, Actor: ${primaryActor || 'unknown'}`);
        const context = await (0, assessment_data_1.buildAssessmentContext)(region, normalizedQuestion);
        const intelligence = (0, assessment_data_1.formatContextForBLUF)(context);
        firebase_functions_1.logger.info(`[V4] Context: ${context.totalArticles} articles, ${context.totalWords} words`);
        // Run V4 two-phase assessment
        const rawAssessment = await runV4Assessment(marketId, normalizedQuestion, marketDeadline, region, polymarketProb, context, intelligence);
        // Apply epistemic guardrails + temporal decay (post-processor)
        const allArticles = [
            ...(context.tier1Articles || []),
            ...(context.tier2Articles || []),
            ...(context.tier3Articles || [])
        ];
        const guardrailsInput = {
            assessment: rawAssessment,
            marketQuestion: normalizedQuestion,
            marketId,
            polymarketProb: polymarketProb / 100,
            intelPackets: allArticles.map(a => ({ source: a.source, timestamp: a.publishedAt })),
            marketStartTime,
            marketResolutionTime
        };
        const assessment = (0, epistemic_guardrails_1.applyEpistemicGuardrails)(guardrailsInput);
        // Recalculate pricing with guardrail-adjusted probability
        const finalPricing = (0, pricing_1.classifyPricing)(assessment.probability, polymarketProb / 100);
        assessment.pricing = {
            signal: finalPricing.signal,
            explanation: finalPricing.explanation,
            isMaterialDivergence: finalPricing.isMaterialDivergence
        };
        assessment._delta = finalPricing.deltaPP;
        // Save to Firebase
        await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(assessment);
        // Anchor with OpenTimestamps
        const assessmentId = `${region}_${marketId}`;
        (0, anchorAssessment_1.anchorAssessmentInternal)(assessmentId, {
            region,
            marketId,
            probability: assessment.probability,
            bluf: assessment.bluf,
            keyDrivers: assessment.keyDrivers,
            keyRisks: assessment.keyRisks,
            sourcesUsed: assessment._v4Audit.articlesUsed,
            modelVersion: assessment._version,
            createdAt: assessment.timestamp
        }).catch(err => {
            firebase_functions_1.logger.warn(`[V4] Anchor error: ${err.message}`);
        });
        res.json(Object.assign(Object.assign({ success: true, marketId,
            region, assessment: {
                probability: assessment.probability,
                dominantOutcome: assessment.dominantOutcome,
                confidence: assessment.confidence,
                bluf: assessment.bluf,
                delta: assessment._delta,
                version: assessment._version
            }, pricing: {
                signal: assessment.pricing.signal,
                explanation: assessment.pricing.explanation,
                isMaterialDivergence: assessment.pricing.isMaterialDivergence,
                polymarketProbability: polymarketProb,
                aieProbability: assessment.probability
            }, epistemics: assessment.epistemics, temporal: assessment.temporal, _originalProbability: assessment._originalProbability, _guardrailsApplied: assessment._guardrailsApplied, _temporalDecayApplied: assessment._temporalDecayApplied }, (assessment._internalMechanismAssessment && {
            _internalMechanismAssessment: assessment._internalMechanismAssessment
        })), { audit: {
                assessmentType: assessment._v4Audit.phase1.assessmentType,
                archetypeUsed: assessment._v4Audit.archetypePriors.archetype,
                priorApplied: assessment._v4Audit.archetypePriors.prior,
                clampingApplied: assessment._v4Audit.clampingApplied,
                rawVsClampedDelta: assessment._v4Audit.rawVsClampedDelta,
                breakConditionsMet: assessment._v4Audit.breakConditions.met,
                marketType,
                primaryActor
            }, contextStats: {
                articles: context.totalArticles,
                words: context.totalWords,
                sources: context.sourcesCovered
            } }));
    }
    catch (error) {
        firebase_functions_1.logger.error('[V4] Error:', error);
        res.status(500).json({ error: error.message });
    }
});
exports.batchDeepAssessV4 = (0, https_1.onRequest)({
    cors: true,
    memory: '2GiB',
    timeoutSeconds: 540,
    secrets: [geminiApiKey, API_KEYS_FIRESTORE_DB_ID]
}, async (req, res) => {
    var _a, _b, _c, _d, _e;
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    const { scopes } = await (0, requireApiKey_1.requireApiKey)(req);
    if (!scopes.assessments) {
        res.status(403).json({ error: "Missing scope: assessments" });
        return;
    }
    try {
        const { region, marketIds, delayMs = 2000 } = req.body || {};
        if (!region || !marketIds || !Array.isArray(marketIds)) {
            res.status(400).json({ error: 'Missing region or marketIds array' });
            return;
        }
        firebase_functions_1.logger.info(`[V4 Batch] Starting batch assessment for ${marketIds.length} markets in ${region}`);
        const regionContext = await (0, assessment_data_1.buildAssessmentContext)(region, '');
        const regionIntel = (0, assessment_data_1.formatContextForBLUF)(regionContext);
        const results = [];
        for (const marketId of marketIds) {
            try {
                const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
                const market = marketSnap.val();
                if (!market) {
                    results.push({ marketId, status: 'skipped', reason: 'not_found' });
                    continue;
                }
                const marketQuestion = market.question || market.title;
                const normalizedQuestion = typeof marketQuestion === 'string' ? marketQuestion : '';
                if (!normalizedQuestion) {
                    firebase_functions_1.logger.warn(`[V4 Batch] Skipping ${marketId}: no valid question`);
                    results.push({ marketId, status: 'skipped', reason: 'no_question' });
                    continue;
                }
                const marketDeadline = market.deadline || market.endDate || null;
                const polymarketProb = ((_b = (_a = market.outcomes) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.price)
                    ? Math.round(market.outcomes[0].price * 100)
                    : 50;
                const marketStartTime = market.createdAt || market.startDate || null;
                const marketResolutionTime = market.endDate || market.deadline
                    ? new Date(market.endDate || market.deadline).getTime()
                    : null;
                const marketType = inferMarketType(normalizedQuestion);
                const actorFromQuestion = extractPrimaryActor(normalizedQuestion, region);
                const primaryActor = actorFromQuestion !== null && actorFromQuestion !== void 0 ? actorFromQuestion : inferActorFromRegion(region);
                firebase_functions_1.logger.info(`[V4 Batch] ${marketId}: type=${marketType}, actor=${primaryActor || 'unknown'}`);
                const rawAssessment = await runV4Assessment(marketId, normalizedQuestion, marketDeadline, region, polymarketProb, regionContext, regionIntel);
                // Apply epistemic guardrails + temporal decay
                const allArticles = [
                    ...(regionContext.tier1Articles || []),
                    ...(regionContext.tier2Articles || []),
                    ...(regionContext.tier3Articles || [])
                ];
                const guardrailsInput = {
                    assessment: rawAssessment,
                    marketQuestion: normalizedQuestion,
                    marketId,
                    polymarketProb: polymarketProb / 100,
                    intelPackets: allArticles.map(a => ({ source: a.source, timestamp: a.publishedAt })),
                    marketStartTime,
                    marketResolutionTime
                };
                const assessment = (0, epistemic_guardrails_1.applyEpistemicGuardrails)(guardrailsInput);
                // Recalculate pricing
                const finalPricing = (0, pricing_1.classifyPricing)(assessment.probability, polymarketProb / 100);
                assessment.pricing = {
                    signal: finalPricing.signal,
                    explanation: finalPricing.explanation,
                    isMaterialDivergence: finalPricing.isMaterialDivergence
                };
                assessment._delta = finalPricing.deltaPP;
                await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set(assessment);
                const assessmentId = `${region}_${marketId}`;
                (0, anchorAssessment_1.anchorAssessmentInternal)(assessmentId, {
                    region,
                    marketId,
                    probability: assessment.probability,
                    bluf: assessment.bluf,
                    keyDrivers: assessment.keyDrivers,
                    keyRisks: assessment.keyRisks,
                    sourcesUsed: assessment._v4Audit.articlesUsed,
                    modelVersion: assessment._version,
                    createdAt: assessment.timestamp
                }).catch(err => {
                    firebase_functions_1.logger.warn(`[V4 Batch] Anchor error for ${assessmentId}: ${err.message}`);
                });
                results.push({
                    marketId,
                    status: 'success',
                    probability: assessment.probability,
                    dominantOutcome: assessment.dominantOutcome,
                    rawProbability: assessment._originalProbability,
                    guardrailsApplied: assessment._guardrailsApplied,
                    temporalDecayApplied: assessment._temporalDecayApplied,
                    delta: assessment._delta,
                    pricing: assessment.pricing.signal,
                    epistemics: {
                        eventClass: (_c = assessment.epistemics) === null || _c === void 0 ? void 0 : _c.eventClass,
                        gateDecision: (_d = assessment.epistemics) === null || _d === void 0 ? void 0 : _d.gate.decision,
                        capApplied: (_e = assessment.epistemics) === null || _e === void 0 ? void 0 : _e.projection.capApplied
                    },
                    marketType,
                    primaryActor
                });
                firebase_functions_1.logger.info(`[V4 Batch] ${marketId}: ${assessment.probability}% (original: ${assessment._originalProbability}%, guardrails=${assessment._guardrailsApplied})`);
                await (0, utils_1.sleep)(delayMs);
            }
            catch (error) {
                firebase_functions_1.logger.error(`[V4 Batch] Error on ${marketId}:`, error.message);
                results.push({ marketId, status: 'error', error: error.message });
            }
        }
        res.json({
            success: true,
            region,
            total: marketIds.length,
            successful: results.filter(r => r.status === 'success').length,
            skipped: results.filter(r => r.status === 'skipped').length,
            guardrailsStats: {
                applied: results.filter(r => r.guardrailsApplied).length,
                temporalDecay: results.filter(r => r.temporalDecayApplied).length
            },
            contextStats: {
                articles: regionContext.totalArticles,
                words: regionContext.totalWords,
                sources: regionContext.sourcesCovered
            },
            results
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[V4 Batch] Error:', error);
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=deep-assessment-v4.js.map