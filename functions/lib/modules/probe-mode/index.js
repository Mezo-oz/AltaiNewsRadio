"use strict";
/**
 * PROBE MODE - Lightweight Base-Rate + Delta Audit
 *
 * v1.2 - Added SourceDiversityAdvisory support, unified advisory section
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * IMPORTANT: This is a PROBE, not an ASSESSMENT.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * - Probe result ≠ Assessment
 * - `probeProbability` here is NOT canonical — it's a gate check
 * - No persistence, no learning, no downstream consumption
 * - Purpose: Decide whether to spend tokens on full narrative assessment
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * CONFIDENCE-DELTA SEMANTICS (soft guidance, not enforced)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * | Confidence | Expected Delta Range | Interpretation                    |
 * |------------|---------------------|-----------------------------------|
 * | very_low   | 0, ±1pp             | Noise-level signal                |
 * | low        | ±1-3pp              | Weak directional signal           |
 * | moderate   | ±3-6pp              | Clear signal, multiple sources    |
 * | high       | ±6-10pp             | Strong signal, high reliability   |
 *
 * Violations (e.g., high confidence + 0 delta) should be flagged for review.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * COST: ~$0.002 per probe vs ~$0.03 per full assessment
 * ═══════════════════════════════════════════════════════════════════════════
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
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BASE_RATES = exports.inferMarketType = exports.getBaseRate = void 0;
exports.runProbe = runProbe;
exports.evaluateProbe = evaluateProbe;
const firebase_functions_1 = require("firebase-functions");
const novelty_1 = require("../novelty");
const source_diversity_1 = require("../source-diversity");
// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════
const PROBE_VERSION = 'v1.2';
// Hard caps to control cost and force upstream prioritization
const MAX_EVIDENCE_ITEMS = 5;
const MAX_SUMMARY_LENGTH = 300;
// Delta bounds
const MAX_DELTA = 10;
const MIN_DELTA = -10;
// Flag thresholds
const LARGE_DEVIATION_THRESHOLD = 7;
const MARKET_DISAGREEMENT_THRESHOLD = 20;
// ═══════════════════════════════════════════════════════════════════════════════
// PROMPT BUILDER
// ═══════════════════════════════════════════════════════════════════════════════
function buildProbePrompt(input) {
    // Hard cap on evidence to control cost and force upstream prioritization
    const cappedEvidence = input.evidencePacket.slice(0, MAX_EVIDENCE_ITEMS);
    const evidenceList = cappedEvidence
        .map((e, i) => `${i + 1}. [${e.sourceType.toUpperCase()}] [Tier ${e.reliabilityTier}] [${e.relevance}] (${e.timestamp})
   ${e.summary.slice(0, MAX_SUMMARY_LENGTH)}`)
        .join('\n\n');
    // ═══════════════════════════════════════════════════════════════════════════
    // UNIFIED ADVISORY SECTION (OPTIONAL)
    // Only included if at least one advisory is present
    // ═══════════════════════════════════════════════════════════════════════════
    let advisorySection = '';
    const hasNovelty = input.noveltyAdvisory && input.noveltyAdvisory.noveltyBand === 'high';
    const hasDiversity = !!input.sourceDiversityAdvisory;
    if (hasNovelty || hasDiversity) {
        advisorySection = `

═══════════════════════════════════════════════════════════════════════
ADVISORY CONTEXT (YOU MAY IGNORE — THESE ARE HINTS, NOT AUTHORITY)
═══════════════════════════════════════════════════════════════════════
`;
        if (hasNovelty) {
            advisorySection += `
NOVELTY: HIGH (top 10% most unusual relative to recent OSINT baseline)

At the END of your deltaRationale, you may add: "Note: this represents unusual reporting relative to recent baseline."

⚠️ STRICT CONSTRAINTS — VIOLATION = FAILURE:
- Novelty MUST NOT be used as a reason for ANY delta adjustment
- Novelty MUST NOT increase confidence
- The delta must be justified ONLY by evidence tier, relevance, and source quality
- If you find yourself writing "novelty suggests..." or "due to novelty..." — STOP and remove it
`;
        }
        if (hasDiversity) {
            const { diversityScore, diversityBand } = input.sourceDiversityAdvisory;
            advisorySection += `
SOURCE DIVERSITY: ${(diversityScore * 100).toFixed(0)}% (${diversityBand.toUpperCase()})
- HIGH (≥60%): Many independent channels reporting
- MID (30-60%): Moderate channel spread
- LOW (≤30%): Concentrated in few sources

⚠️ REMINDER: Multiple independent sources can all be wrong. Independence ≠ correctness.
`;
        }
        advisorySection += `
BASE RATES DECIDE BELIEF. Advisory signals are CONTEXT only.
`;
    }
    return `You are a probabilistic intelligence analyst in AUDIT MODE.

TASK: Evaluate evidence against a fixed base rate. Apply bounded delta. Explain reasoning.

═══════════════════════════════════════════════════════════════════════
MARKET DEFINITION
═══════════════════════════════════════════════════════════════════════
Question: ${input.question}
Time Horizon: ${input.timeHorizon}
${input.endDate ? `End Date: ${input.endDate}` : ''}

═══════════════════════════════════════════════════════════════════════
BASE-RATE PRIOR (DO NOT REPLACE — THIS IS IMMUTABLE)
═══════════════════════════════════════════════════════════════════════
Base-rate probability: ${input.baseRatePrior}%
Rationale: ${input.baseRateRationale}

You MUST accept this base rate as given. You may ONLY apply a bounded delta.

═══════════════════════════════════════════════════════════════════════
EVIDENCE PACKET (${cappedEvidence.length} items)
═══════════════════════════════════════════════════════════════════════
${evidenceList || 'No evidence provided.'}
${advisorySection}
═══════════════════════════════════════════════════════════════════════
RULES (MANDATORY)
═══════════════════════════════════════════════════════════════════════
- Maximum delta: ±10 percentage points (HARD LIMIT)
- Delta bands:
  - ±1-3pp: Weak signal, directionally consistent → confidence should be "low"
  - ±4-6pp: Moderate signal, multiple sources → confidence should be "moderate"
  - ±7-10pp: Strong signal, requires explicit justification → confidence should be "high"
- If delta = 0, confidence should be "very_low" or "low"
- Multiple weak signals ≠ one strong signal
- Tier 1 source > multiple Tier 3 sources
- Direct evidence > indirect > contextual
- If signals conflict: state conflict, net to smaller delta
- "No change" (delta = 0) is valid and often correct
- You MUST evaluate EACH evidence item — do not skip any
- If you apply a non-zero delta, you MUST have evaluated evidence

═══════════════════════════════════════════════════════════════════════
REQUIRED OUTPUT FORMAT (JSON ONLY)
═══════════════════════════════════════════════════════════════════════
{
  "baseRateRestated": "<restate base rate and its meaning in one sentence>",
  "evidenceEvaluations": [
    {"id": "1", "direction": "up|down|neutral", "justification": "<one sentence>"}
  ],
  "delta": <integer between -10 and 10>,
  "deltaRationale": "<why this delta size, not larger or smaller>",
  "probeProbability": <baseRate + delta, as integer 0-100>,
  "probeConfidence": "very_low|low|moderate|high",
  "caveats": ["<caveat 1>", "<caveat 2>"]
}

Respond with ONLY the JSON object. No preamble. No explanation outside JSON.`;
}
function parseProbeResponse(raw, baseRate) {
    try {
        let jsonStr = raw.trim();
        // Remove markdown code blocks if present
        const codeBlockMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (codeBlockMatch) {
            jsonStr = codeBlockMatch[1].trim();
        }
        // Find JSON object
        const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            throw new Error('No JSON found in response');
        }
        const parsed = JSON.parse(jsonMatch[0]);
        // Validate and clamp delta
        let delta = Number(parsed.delta) || 0;
        delta = Math.max(MIN_DELTA, Math.min(MAX_DELTA, Math.round(delta)));
        // Calculate probability (clamped to 0-100)
        let probeProbability = baseRate + delta;
        probeProbability = Math.max(0, Math.min(100, Math.round(probeProbability)));
        // Validate confidence
        const validConfidence = ['very_low', 'low', 'moderate', 'high'];
        const probeConfidence = validConfidence.includes(parsed.probeConfidence)
            ? parsed.probeConfidence
            : validConfidence.includes(parsed.confidence)
                ? parsed.confidence // fallback to old field name
                : 'low';
        // Parse evidence evaluations
        const evidenceEvaluations = Array.isArray(parsed.evidenceEvaluations)
            ? parsed.evidenceEvaluations.map((e) => ({
                id: String(e.id || '?'),
                direction: ['up', 'down', 'neutral'].includes(e.direction) ? e.direction : 'neutral',
                justification: String(e.justification || 'Not provided')
            }))
            : [];
        return {
            delta,
            probeProbability,
            probeConfidence,
            evidenceEvaluations,
            deltaRationale: String(parsed.deltaRationale || 'Not provided'),
            caveats: Array.isArray(parsed.caveats) ? parsed.caveats.map(String) : []
        };
    }
    catch (e) {
        firebase_functions_1.logger.warn('[Probe] Parse error, using defaults', { error: String(e), raw: raw.slice(0, 500) });
        return {
            delta: 0,
            probeProbability: baseRate,
            probeConfidence: 'very_low',
            evidenceEvaluations: [],
            deltaRationale: 'Parse error - could not extract reasoning',
            caveats: ['Response parsing failed']
        };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// PROBE RUNNER
// ═══════════════════════════════════════════════════════════════════════════════
async function runProbe(input, geminiApiKey, osintBaseline, sourceBaseline) {
    var _a, _b, _c, _d, _e;
    const startTime = Date.now();
    // ═══════════════════════════════════════════════════════════════════════════
    // INVARIANT: baseRatePrior is immutable ground truth for this run.
    // It must NOT be replaced, adjusted, or second-guessed by the model.
    // The model may ONLY apply a bounded delta on top of it.
    // ═══════════════════════════════════════════════════════════════════════════
    // ═══════════════════════════════════════════════════════════════════════════
    // NOVELTY ADVISORY (OPTIONAL, FEATURE-FLAGGED)
    //
    // Novelty is ADVISORY ONLY:
    // - Does NOT modify probabilities
    // - Does NOT override base rates
    // - Does NOT force decisions
    // ═══════════════════════════════════════════════════════════════════════════
    let noveltyAdvisory = input.noveltyAdvisory;
    if (!noveltyAdvisory && (0, novelty_1.isNoveltyEnabled)() && osintBaseline && osintBaseline.length > 0) {
        // Compute novelty from the most recent evidence
        const recentEvidence = input.evidencePacket[0];
        if (recentEvidence) {
            const noveltyInput = {
                id: recentEvidence.id,
                text: recentEvidence.summary,
                timestamp: recentEvidence.timestamp,
            };
            noveltyAdvisory = (0, novelty_1.getNoveltyAdvisory)(noveltyInput, osintBaseline, true);
            if (noveltyAdvisory) {
                firebase_functions_1.logger.info('[Probe] Novelty computed', {
                    marketId: input.marketId,
                    percentile: noveltyAdvisory.noveltyPercentile,
                    band: noveltyAdvisory.noveltyBand,
                });
            }
            else {
                firebase_functions_1.logger.info('[Probe] Novelty skipped — insufficient baseline', {
                    marketId: input.marketId,
                    baselineSize: osintBaseline.length,
                });
            }
        }
    }
    // ═══════════════════════════════════════════════════════════════════════════
    // SOURCE DIVERSITY ADVISORY (OPTIONAL, FEATURE-FLAGGED)
    //
    // Source Diversity is ADVISORY ONLY:
    // - Counts independent channels; base rates govern belief
    // - Multiple independent sources can all be wrong
    // - Independence ≠ correctness
    // ═══════════════════════════════════════════════════════════════════════════
    let sourceDiversityAdvisory = input.sourceDiversityAdvisory;
    if (!sourceDiversityAdvisory && (0, source_diversity_1.isSourceDiversityEnabled)() && sourceBaseline && sourceBaseline.length > 0) {
        sourceDiversityAdvisory = (0, source_diversity_1.getSourceDiversityAdvisory)(sourceBaseline, true);
        if (sourceDiversityAdvisory) {
            firebase_functions_1.logger.info('[Probe] Source diversity computed', {
                marketId: input.marketId,
                score: sourceDiversityAdvisory.diversityScore,
                band: sourceDiversityAdvisory.diversityBand,
            });
        }
        else {
            firebase_functions_1.logger.info('[Probe] Source diversity skipped — insufficient baseline', {
                marketId: input.marketId,
                baselineSize: sourceBaseline.length,
            });
        }
    }
    // Inject advisories into input for prompt building
    const enrichedInput = Object.assign(Object.assign({}, input), { noveltyAdvisory,
        sourceDiversityAdvisory });
    const prompt = buildProbePrompt(enrichedInput);
    const inputTokens = Math.ceil(prompt.length / 4);
    firebase_functions_1.logger.info('[Probe] Starting', {
        marketId: input.marketId,
        baseRate: input.baseRatePrior,
        evidenceCount: Math.min(input.evidencePacket.length, MAX_EVIDENCE_ITEMS),
        noveltyEnabled: !!noveltyAdvisory,
        diversityEnabled: !!sourceDiversityAdvisory,
        estimatedInputTokens: inputTokens
    });
    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiApiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                    temperature: 0.2, // Low temp for consistency
                    maxOutputTokens: 800, // Cap output
                }
            })
        });
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Gemini API error: ${response.status} - ${errorText}`);
        }
        const data = await response.json();
        const rawText = ((_e = (_d = (_c = (_b = (_a = data.candidates) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.content) === null || _c === void 0 ? void 0 : _c.parts) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.text) || '';
        if (!rawText) {
            throw new Error('Empty response from Gemini');
        }
        const parsed = parseProbeResponse(rawText, input.baseRatePrior);
        // ═══════════════════════════════════════════════════════════════════════════
        // CALCULATE AUDIT FLAGS
        // ═══════════════════════════════════════════════════════════════════════════
        const flags = {
            // |delta| > 7 warrants full narrative explanation
            largeDeviation: Math.abs(parsed.delta) > LARGE_DEVIATION_THRESHOLD,
            // Model disagrees with market by >20pp
            marketDisagreement: input.marketProbability !== undefined
                ? Math.abs(parsed.probeProbability - input.marketProbability) > MARKET_DISAGREEMENT_THRESHOLD
                : false,
            // Low confidence signals weak evidence
            lowConfidence: parsed.probeConfidence === 'very_low' || parsed.probeConfidence === 'low',
            // No adjustment made
            noAdjustment: parsed.delta === 0,
            // CRITICAL: Delta applied without evidence = hallucinated reasoning
            baseRateOverridden: parsed.delta !== 0 && parsed.evidenceEvaluations.length === 0
        };
        const runTimeMs = Date.now() - startTime;
        const output = {
            marketId: input.marketId,
            baseRate: input.baseRatePrior,
            delta: parsed.delta,
            probeProbability: parsed.probeProbability,
            probeConfidence: parsed.probeConfidence,
            evidenceEvaluations: parsed.evidenceEvaluations,
            deltaRationale: parsed.deltaRationale,
            caveats: parsed.caveats,
            flags,
            _probeVersion: PROBE_VERSION,
            _tokenEstimate: inputTokens + 400,
            _runTimeMs: runTimeMs,
            _noveltyAdvisory: noveltyAdvisory, // Attach for transparency
            _sourceDiversityAdvisory: sourceDiversityAdvisory, // Attach for transparency
        };
        firebase_functions_1.logger.info('[Probe] Complete', {
            marketId: input.marketId,
            baseRate: input.baseRatePrior,
            delta: parsed.delta,
            probeProbability: parsed.probeProbability,
            probeConfidence: parsed.probeConfidence,
            flags,
            runTimeMs
        });
        return output;
    }
    catch (error) {
        firebase_functions_1.logger.error('[Probe] Failed', { marketId: input.marketId, error: error.message });
        throw error;
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// DECISION HELPER
// ═══════════════════════════════════════════════════════════════════════════════
function evaluateProbe(probe, marketProbability) {
    // ═══════════════════════════════════════════════════════════════════════════
    // PHASE 2 - AUTHORITATIVE DECISION LOGIC (from probe.md v1)
    // ═══════════════════════════════════════════════════════════════════════════
    const marketDisagreement = marketProbability !== undefined
        ? Math.abs(probe.probeProbability - marketProbability) > 20
        : false;
    const largeDeviation = Math.abs(probe.delta) > 7;
    const flags = Object.assign(Object.assign({}, probe.flags), { marketDisagreement,
        largeDeviation });
    // Hard skip: weak signal
    if ((probe.probeConfidence === 'very_low' || probe.probeConfidence === 'low') && probe.delta === 0) {
        return {
            shouldRunFullAssessment: false,
            reason: 'Low confidence + no delta = insufficient evidence for assessment',
            flags
        };
    }
    // Hard run conditions
    if (largeDeviation) {
        return {
            shouldRunFullAssessment: true,
            reason: `Large delta (${probe.delta > 0 ? '+' : ''}${probe.delta}pp) warrants explanation`,
            flags
        };
    }
    if (marketDisagreement) {
        return {
            shouldRunFullAssessment: true,
            reason: `Model (${probe.probeProbability}%) disagrees with market (${marketProbability}%) by >20pp`,
            flags
        };
    }
    if (probe.probeConfidence === 'high') {
        return {
            shouldRunFullAssessment: true,
            reason: 'High confidence warrants full assessment',
            flags
        };
    }
    if (probe.probeConfidence === 'moderate' && Math.abs(probe.delta) >= 3) {
        return {
            shouldRunFullAssessment: true,
            reason: 'Moderate confidence + meaningful delta warrants assessment',
            flags
        };
    }
    return {
        shouldRunFullAssessment: false,
        reason: 'Moderate/low confidence with weak movement — save tokens',
        flags
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════
__exportStar(require("./types"), exports);
var base_rates_1 = require("./base-rates");
Object.defineProperty(exports, "getBaseRate", { enumerable: true, get: function () { return base_rates_1.getBaseRate; } });
Object.defineProperty(exports, "inferMarketType", { enumerable: true, get: function () { return base_rates_1.inferMarketType; } });
Object.defineProperty(exports, "BASE_RATES", { enumerable: true, get: function () { return base_rates_1.BASE_RATES; } });
//# sourceMappingURL=index.js.map