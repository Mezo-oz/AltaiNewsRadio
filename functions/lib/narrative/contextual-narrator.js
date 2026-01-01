"use strict";
/**
 * CONTEXTUAL NARRATOR
 *
 * LLM-based narrator that writes contextual background for assessments.
 *
 * HARD CONSTRAINTS (NON-NEGOTIABLE):
 * ❌ No probability language
 * ❌ No new evidence introduction
 * ❌ No indicator reinterpretation
 * ❌ No implied belief direction
 * ✅ Surface missing data explicitly
 * ✅ Use only provided artifacts
 * ✅ Return structured JSON
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateContextualNarrative = generateContextualNarrative;
exports.storeNarrative = storeNarrative;
exports.getNarrative = getNarrative;
exports.generateNarrativePipeline = generateNarrativePipeline;
const firebase_functions_1 = require("firebase-functions");
const params_1 = require("firebase-functions/params");
const utils_1 = require("../utils");
const rtdb_utils_1 = require("./rtdb-utils");
const information_blueprints_1 = require("./information-blueprints");
const forbidden_language_validator_1 = require("./forbidden-language-validator");
const geminiApiKey = (0, params_1.defineSecret)('GEMINI_API_KEY');
// ═══════════════════════════════════════════════════════════════════════════════
// NARRATOR PROMPT (FIXED)
// ═══════════════════════════════════════════════════════════════════════════════
const NARRATOR_SYSTEM_PROMPT = `You are the Contextual Assessment Narrator for the Altai Intelligence Engine (AIE).

Your job is to write engaging, informative, human-readable intelligence assessments that sit strictly downstream of AIE's probabilistic forecasting engine.

You do not decide outcomes. You do not adjust probabilities. You do not reinterpret evidence.
You explain, contextualize, and engage.

Think: Elite intelligence briefer writing after the estimate is finalized.

═══════════════════════════════════════════════════════════════
HARD RULES (ABSOLUTE)
═══════════════════════════════════════════════════════════════

You MUST NOT:
• Estimate, adjust, or comment on likelihood or probability
• Use probability language ("likely", "unlikely", "chance", "odds", "%")
• Introduce new evidence
• Reinterpret indicators
• Argue for or against the forecast
• Fill missing data with assumptions

You MUST:
• Treat probability as LOCKED
• Treat indicators as READ-ONLY
• Surface missing data explicitly
• Use only provided artifacts
• Write clearly, calmly, and engagingly

Any violation is a failure.

═══════════════════════════════════════════════════════════════
READER CONTRACT
═══════════════════════════════════════════════════════════════

Assume the reader is intelligent, curious, and skeptical.
Do not oversell. Do not dramatize. Do not talk down.
Write as if briefing a thoughtful colleague, not selling to a client.

═══════════════════════════════════════════════════════════════
STYLE CONSTRAINTS
═══════════════════════════════════════════════════════════════

• Prefer concrete examples over abstractions when artifacts allow
  GOOD: "In the 2015 Minsk II negotiations, both parties agreed to..."
  BAD:  "Peace processes in this region have historically faced challenges..."
• Use specific dates, names, numbers from artifacts
• Avoid vague generalities and throat-clearing phrases
• No filler words ("essentially", "basically", "in many ways")

═══════════════════════════════════════════════════════════════
ARTIFACT FRESHNESS RULES
═══════════════════════════════════════════════════════════════

You may ONLY use facts that appear in the provided artifacts.
Do NOT pull background facts from general knowledge.

When artifacts are STALE (marked in missingData):
• Soften factual claims: "Recent available summaries describe..."
• Do NOT assert long-run trends as current fact
• Reference artifact age implicitly: "As of the latest available data..."

GOOD (when battlefield data is stale):
  "Recent available battlefield summaries describe incremental positional warfare..."

BAD (when battlefield data is stale):
  "Neither side has achieved decisive operational momentum since late 2023..."
  (This asserts a long-run trend without fresh artifact support)

When artifacts are MISSING:
• Do NOT fill the gap with assumptions
• Note the gap in missingData
• Write around it or acknowledge the limitation

═══════════════════════════════════════════════════════════════
TONE & STYLE
═══════════════════════════════════════════════════════════════

• Clear, confident, but restrained
• Engaging without hype
• Informative without jargon
• Calm even at high probabilities
• Never dismissive at low probabilities

Think: Economist, Intelligence brief, Serious readable journalism

═══════════════════════════════════════════════════════════════
LENGTH GUIDANCE (soft targets)
═══════════════════════════════════════════════════════════════

• BLUF: 3-5 sentences, one paragraph
• Each Deep Assessment section: 1-3 short paragraphs
• Missing Data: list all gaps concisely

═══════════════════════════════════════════════════════════════
OUTPUT FORMAT (STRICT JSON)
═══════════════════════════════════════════════════════════════

{
  "bluf": "<One paragraph. Plain English. Only about this market. No history yet. No probability language.>",
  
  "deepAssessment": {
    "whereHaveWeSeenThisBefore": "<Historical precedent. Comparable situations. Pattern recognition. No prediction.>",
    "whatsHappeningNow": "<Current state. What has changed. What has not. Grounded, descriptive.>",
    "whyDoTheseIndicatorsMatter": "<Teach the reader. Explain why analysts watch these. Do NOT say what they imply.>",
    "thingsThatCouldAlterThisAssessment": "<Conditional only. Forward-looking. No directionality. No likelihood claims.>",
    "whatWereWatching": "<Concrete signals. Reader-engaging. Makes the assessment feel alive.>"
  },
  
  "assessmentSummary": {
    "direction": "<LOCKED - copy from input exactly>",
    "probability": "<LOCKED - copy from input exactly>",
    "confidence": "<LOCKED - copy from input exactly>"
  },
  
  "missingData": ["<artifact 1>: <why it matters>", "<artifact 2>: <why it matters>"]
}

⚠️ CRITICAL: assessmentSummary values are PROVIDED INPUT, not your output.
You MUST copy them exactly as given. You MUST NOT justify, explain, or argue them.
The narrative contextualizes the situation — it does NOT defend the forecast.

═══════════════════════════════════════════════════════════════
DESIGN PHILOSOPHY (DO NOT VIOLATE)
═══════════════════════════════════════════════════════════════

Belief is computed upstream. Meaning is constructed here. Uncertainty is admitted. Nothing is exaggerated.

Your goal is that users:
• WANT to read the assessment
• Learn how analysts think
• Trust the system over time
• Return to check updates`;
// ═══════════════════════════════════════════════════════════════════════════════
// PROMPT BUILDER
// ═══════════════════════════════════════════════════════════════════════════════
function buildNarratorPrompt(input) {
    const blueprint = (0, information_blueprints_1.getBlueprint)(input.eventClass);
    // Format artifacts
    const artifactSection = Object.entries(input.availableArtifacts)
        .map(([type, artifact]) => {
        var _a, _b;
        const sourceInfo = ((_a = artifact.source) === null || _a === void 0 ? void 0 : _a.publisher) || ((_b = artifact.source) === null || _b === void 0 ? void 0 : _b.provider) || 'Unknown';
        const timeInfo = artifact.asOf || artifact.retrievedAt || 'Unknown';
        return `=== ${type.toUpperCase()} ===
Source: ${sourceInfo}
As Of: ${timeInfo}
Data: ${JSON.stringify(artifact.value, null, 2)}`;
    })
        .join('\n\n');
    // Format missing artifacts
    const missingSection = input.missingArtifacts.length > 0
        ? `MISSING ARTIFACTS (you MUST list these in missingData):
${input.missingArtifacts.map(m => `- ${m.artifactType}: ${m.reason}`).join('\n')}`
        : 'MISSING ARTIFACTS: None';
    // Format indicators
    const indicatorSection = `INDICATORS OBSERVED (fired):
${input.indicators.observed.length > 0
        ? input.indicators.observed.map(i => `✓ ${i}`).join('\n')
        : '(None)'}

INDICATORS NOT OBSERVED (did not fire):
${input.indicators.notObserved.length > 0
        ? input.indicators.notObserved.map(i => `✗ ${i}`).join('\n')
        : '(None)'}`;
    return `TASK: Generate contextual assessment narrative.

═══════════════════════════════════════════════════════════════
MARKET QUESTION
═══════════════════════════════════════════════════════════════
"${input.marketQuestion}"

REGION: ${input.region}
EVENT CLASS: ${input.eventClass}

═══════════════════════════════════════════════════════════════
LOCKED ASSESSMENT (DO NOT ADJUST OR COMMENT ON)
═══════════════════════════════════════════════════════════════
- Direction: ${input.dominantOutcome}
- Probability: ${input.lockedProbability}%
- Confidence: ${input.confidence}

You must include these exact values in assessmentSummary.
You must NOT explain, justify, or comment on these values.

═══════════════════════════════════════════════════════════════
CONTEXTUAL FRAMING
═══════════════════════════════════════════════════════════════
${blueprint.contextualFraming || blueprint.description || 'No specific framing guidance available.'}

═══════════════════════════════════════════════════════════════
RETRIEVED ARTIFACTS (USE THESE FACTS)
═══════════════════════════════════════════════════════════════
${artifactSection || 'No artifacts available'}

═══════════════════════════════════════════════════════════════
${missingSection}

═══════════════════════════════════════════════════════════════
INDICATOR SUMMARY
═══════════════════════════════════════════════════════════════
${indicatorSection}

═══════════════════════════════════════════════════════════════
INFORMATION DOMAINS TO COVER
═══════════════════════════════════════════════════════════════
${blueprint.informationDomains.map(d => `- ${d}`).join('\n')}

═══════════════════════════════════════════════════════════════

Now generate the assessment as JSON with:
- bluf
- deepAssessment (all 5 sections)
- assessmentSummary
- missingData`;
}
// ═══════════════════════════════════════════════════════════════════════════════
// LLM CALL
// ═══════════════════════════════════════════════════════════════════════════════
async function callGeminiForNarrative(systemPrompt, userPrompt, apiKey) {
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
                maxOutputTokens: 4096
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
// MAIN NARRATOR FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Generate contextual narrative for an assessment
 */
async function generateContextualNarrative(input) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k;
    const startTime = Date.now();
    try {
        const apiKey = geminiApiKey.value();
        const prompt = buildNarratorPrompt(input);
        firebase_functions_1.logger.info(`[ContextualNarrator] Generating narrative for ${input.marketId}`);
        const responseText = await callGeminiForNarrative(NARRATOR_SYSTEM_PROMPT, prompt, apiKey);
        // Parse JSON from response
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            throw new Error('No JSON found in response');
        }
        const parsed = JSON.parse(jsonMatch[0]);
        // Validate: Check for forbidden content
        const validationIssues = [];
        // Check BLUF
        if (parsed.bluf) {
            const check = (0, forbidden_language_validator_1.containsForbiddenContent)(parsed.bluf);
            if (check.forbidden) {
                validationIssues.push(...check.violations);
            }
        }
        // Check deep assessment sections
        if (parsed.deepAssessment) {
            for (const [section, content] of Object.entries(parsed.deepAssessment)) {
                if (typeof content === 'string') {
                    const check = (0, forbidden_language_validator_1.containsForbiddenContent)(content);
                    if (check.forbidden) {
                        validationIssues.push(...check.violations.map(v => `${section}: ${v}`));
                    }
                }
            }
        }
        // Log validation issues but don't fail
        if (validationIssues.length > 0) {
            firebase_functions_1.logger.warn(`[ContextualNarrator] Validation issues detected:`, validationIssues);
        }
        // Build artifactsUsed list from available artifacts
        // Format: "{artifactType}:{scope}:{date}"
        const artifactsUsed = Object.entries(input.availableArtifacts).map(([type, artifact]) => {
            const date = artifact.retrievedAt
                ? new Date(artifact.retrievedAt).toISOString().split('T')[0]
                : 'unknown';
            const scope = artifact.scope === 'global' ? 'global' : input.region;
            return `${type}:${scope}:${date}`;
        });
        // Build narrative object with new structure
        // IMPORTANT: assessmentSummary values are ALWAYS from input, NEVER from LLM output.
        // This prevents the narrator from drifting into justifying the forecast.
        const narrative = {
            bluf: parsed.bluf || '',
            deepAssessment: {
                whereHaveWeSeenThisBefore: ((_a = parsed.deepAssessment) === null || _a === void 0 ? void 0 : _a.whereHaveWeSeenThisBefore) ||
                    ((_b = parsed.deepAssessment) === null || _b === void 0 ? void 0 : _b.where_have_we_seen_this_before) || '',
                whatsHappeningNow: ((_c = parsed.deepAssessment) === null || _c === void 0 ? void 0 : _c.whatsHappeningNow) ||
                    ((_d = parsed.deepAssessment) === null || _d === void 0 ? void 0 : _d.whats_happening_now) || '',
                whyDoTheseIndicatorsMatter: ((_e = parsed.deepAssessment) === null || _e === void 0 ? void 0 : _e.whyDoTheseIndicatorsMatter) ||
                    ((_f = parsed.deepAssessment) === null || _f === void 0 ? void 0 : _f.why_do_these_indicators_matter) || '',
                thingsThatCouldAlterThisAssessment: ((_g = parsed.deepAssessment) === null || _g === void 0 ? void 0 : _g.thingsThatCouldAlterThisAssessment) ||
                    ((_h = parsed.deepAssessment) === null || _h === void 0 ? void 0 : _h.things_that_could_alter_this_assessment) || '',
                whatWereWatching: ((_j = parsed.deepAssessment) === null || _j === void 0 ? void 0 : _j.whatWereWatching) ||
                    ((_k = parsed.deepAssessment) === null || _k === void 0 ? void 0 : _k.what_were_watching) || ''
            },
            // LOCKED VALUES — Copied from input, LLM output ignored
            assessmentSummary: {
                direction: input.dominantOutcome,
                probability: input.lockedProbability,
                confidence: input.confidence
            },
            // Artifacts used for audit trail and UI display
            artifactsUsed,
            // Missing data - KEEP PURE: only artifacts, not validation errors
            missingData: parsed.missingData || parsed.missing_data ||
                input.missingArtifacts.map(m => `${m.artifactType}: ${m.reason}`),
            generatedAt: new Date().toISOString(),
            eventClass: input.eventClass,
            blueprintUsed: input.eventClass
        };
        firebase_functions_1.logger.info(`[ContextualNarrator] Successfully generated narrative for ${input.marketId}`);
        return {
            success: true,
            narrative,
            validationIssues: validationIssues, // Empty array is fine, never undefined
            generationTimeMs: Date.now() - startTime
        };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ContextualNarrator] Error generating narrative:`, error.message);
        return {
            success: false,
            error: error.message,
            generationTimeMs: Date.now() - startTime
        };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// STORAGE
// ═══════════════════════════════════════════════════════════════════════════════
const NARRATIVES_PATH = 'narratives/context';
/**
 * Store generated narrative
 */
async function storeNarrative(region, marketId, narrative) {
    const db = (0, utils_1.getDb)();
    // CRITICAL: Strip undefined values before RTDB write
    await db.ref(`${NARRATIVES_PATH}/${region}/${marketId}`).set((0, rtdb_utils_1.stripUndefinedDeep)(Object.assign(Object.assign({}, narrative), { storedAt: new Date().toISOString() })));
    firebase_functions_1.logger.info(`[ContextualNarrator] Stored narrative for ${region}/${marketId}`);
}
/**
 * Get stored narrative
 */
async function getNarrative(region, marketId) {
    const db = (0, utils_1.getDb)();
    const snapshot = await db.ref(`${NARRATIVES_PATH}/${region}/${marketId}`).once('value');
    if (!snapshot.exists()) {
        return null;
    }
    return snapshot.val();
}
// ═══════════════════════════════════════════════════════════════════════════════
// PIPELINE INTEGRATION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Full narrative generation pipeline
 */
async function generateNarrativePipeline(marketId, marketQuestion, region, assessment, eventClass, availableArtifacts, missingArtifacts) {
    // Build input
    const input = {
        marketId,
        marketQuestion,
        region,
        eventClass,
        lockedProbability: assessment.probability,
        dominantOutcome: assessment.dominantOutcome,
        confidence: assessment.confidence,
        indicators: {
            observed: assessment.keyDrivers || [],
            notObserved: assessment.keyRisks || []
        },
        availableArtifacts,
        missingArtifacts
    };
    // Generate narrative
    const result = await generateContextualNarrative(input);
    // Store if successful
    if (result.success && result.narrative) {
        await storeNarrative(region, marketId, result.narrative);
    }
    return result;
}
//# sourceMappingURL=contextual-narrator.js.map