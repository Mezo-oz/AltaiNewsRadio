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

import { logger } from 'firebase-functions';
import { defineSecret } from 'firebase-functions/params';
import { getDb } from '../utils';
import { stripUndefinedDeep } from './rtdb-utils';
import { NarrativeEventClass } from './event-classifier';
import { InformationBlueprint, getBlueprint } from './information-blueprints';
import { BaseArtifactType, MissingArtifactType } from './artifact-schemas';
import { containsForbiddenContent } from './forbidden-language-validator';

const geminiApiKey = defineSecret('GEMINI_API_KEY');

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
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface NarratorInput {
  marketId: string;
  marketQuestion: string;
  region: string;
  eventClass: NarrativeEventClass;
  
  // From assessment (READ-ONLY)
  lockedProbability: number;
  dominantOutcome: 'YES' | 'NO';
  confidence: 'high' | 'medium' | 'low';
  
  // Indicators
  indicators: {
    observed: string[];
    notObserved: string[];
  };
  
  // Artifacts
  availableArtifacts: Record<string, BaseArtifactType>;
  missingArtifacts: MissingArtifactType[];
}

export interface ContextualNarrative {
  // BLUF - Bottom Line Up Front
  bluf: string;
  
  // Deep Assessment sections
  deepAssessment: {
    whereHaveWeSeenThisBefore: string;
    whatsHappeningNow: string;
    whyDoTheseIndicatorsMatter: string;
    thingsThatCouldAlterThisAssessment: string;
    whatWereWatching: string;
  };
  
  /**
   * Assessment Summary — LOCKED VALUES FROM UPSTREAM
   * 
   * These values are copied directly from the input assessment.
   * The narrator MUST NOT justify, explain, or argue these values.
   * They are provided input, not narrator output.
   */
  assessmentSummary: {
    direction: 'YES' | 'NO';
    probability: number;
    confidence: 'high' | 'medium' | 'low';
  };
  
  /**
   * Artifacts used to generate this narrative
   * Format: "{artifactType}:{scope}:{id}:{date}" 
   * e.g., "oil_prices:global:2025-01-01", "leader_rhetoric:ukraine:abc123:2025-01-01"
   * 
   * Used for:
   * - Audit trail ("what facts were used")
   * - UI display ("Sources: Oil prices (EIA), Treaty text (UN)")
   * - Debugging when narratives seem off
   */
  artifactsUsed: string[];
  
  // Data gaps (required - honest about limitations)
  // KEEP PURE: Only missing/stale artifacts, not validation errors
  missingData: string[];
  
  // Metadata
  generatedAt: string;
  eventClass: NarrativeEventClass;
  blueprintUsed: string;
}

export interface NarratorResult {
  success: boolean;
  narrative?: ContextualNarrative;
  error?: string;
  validationIssues?: string[];
  generationTimeMs: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROMPT BUILDER
// ═══════════════════════════════════════════════════════════════════════════════

function buildNarratorPrompt(input: NarratorInput): string {
  const blueprint = getBlueprint(input.eventClass);
  
  // Format artifacts
  const artifactSection = Object.entries(input.availableArtifacts)
    .map(([type, artifact]) => {
      const sourceInfo = artifact.source?.publisher || artifact.source?.provider || 'Unknown';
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

async function callGeminiForNarrative(
  systemPrompt: string,
  userPrompt: string,
  apiKey: string
): Promise<string> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
    {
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
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Gemini API error: ${error}`);
  }

  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN NARRATOR FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Generate contextual narrative for an assessment
 */
export async function generateContextualNarrative(
  input: NarratorInput
): Promise<NarratorResult> {
  const startTime = Date.now();
  
  try {
    const apiKey = geminiApiKey.value();
    const prompt = buildNarratorPrompt(input);
    
    logger.info(`[ContextualNarrator] Generating narrative for ${input.marketId}`);
    
    const responseText = await callGeminiForNarrative(NARRATOR_SYSTEM_PROMPT, prompt, apiKey);
    
    // Parse JSON from response
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('No JSON found in response');
    }
    
    const parsed = JSON.parse(jsonMatch[0]);
    
    // Validate: Check for forbidden content
    const validationIssues: string[] = [];
    
    // Check BLUF
    if (parsed.bluf) {
      const check = containsForbiddenContent(parsed.bluf);
      if (check.forbidden) {
        validationIssues.push(...check.violations);
      }
    }
    
    // Check deep assessment sections
    if (parsed.deepAssessment) {
      for (const [section, content] of Object.entries(parsed.deepAssessment)) {
        if (typeof content === 'string') {
          const check = containsForbiddenContent(content);
          if (check.forbidden) {
            validationIssues.push(...check.violations.map(v => `${section}: ${v}`));
          }
        }
      }
    }
    
    // Log validation issues but don't fail
    if (validationIssues.length > 0) {
      logger.warn(`[ContextualNarrator] Validation issues detected:`, validationIssues);
    }
    
    // Build artifactsUsed list from available artifacts
    // Format: "{artifactType}:{scope}:{date}"
    const artifactsUsed: string[] = Object.entries(input.availableArtifacts).map(([type, artifact]) => {
      const date = artifact.retrievedAt 
        ? new Date(artifact.retrievedAt).toISOString().split('T')[0]
        : 'unknown';
      const scope = artifact.scope === 'global' ? 'global' : input.region;
      return `${type}:${scope}:${date}`;
    });
    
    // Build narrative object with new structure
    // IMPORTANT: assessmentSummary values are ALWAYS from input, NEVER from LLM output.
    // This prevents the narrator from drifting into justifying the forecast.
    const narrative: ContextualNarrative = {
      bluf: parsed.bluf || '',
      deepAssessment: {
        whereHaveWeSeenThisBefore: parsed.deepAssessment?.whereHaveWeSeenThisBefore || 
          parsed.deepAssessment?.where_have_we_seen_this_before || '',
        whatsHappeningNow: parsed.deepAssessment?.whatsHappeningNow || 
          parsed.deepAssessment?.whats_happening_now || '',
        whyDoTheseIndicatorsMatter: parsed.deepAssessment?.whyDoTheseIndicatorsMatter || 
          parsed.deepAssessment?.why_do_these_indicators_matter || '',
        thingsThatCouldAlterThisAssessment: parsed.deepAssessment?.thingsThatCouldAlterThisAssessment || 
          parsed.deepAssessment?.things_that_could_alter_this_assessment || '',
        whatWereWatching: parsed.deepAssessment?.whatWereWatching || 
          parsed.deepAssessment?.what_were_watching || ''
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
    
    logger.info(`[ContextualNarrator] Successfully generated narrative for ${input.marketId}`);
    
    return {
      success: true,
      narrative,
      validationIssues: validationIssues,  // Empty array is fine, never undefined
      generationTimeMs: Date.now() - startTime
    };
    
  } catch (error: any) {
    logger.error(`[ContextualNarrator] Error generating narrative:`, error.message);
    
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
export async function storeNarrative(
  region: string,
  marketId: string,
  narrative: ContextualNarrative
): Promise<void> {
  const db = getDb();
  
  // CRITICAL: Strip undefined values before RTDB write
  await db.ref(`${NARRATIVES_PATH}/${region}/${marketId}`).set(stripUndefinedDeep({
    ...narrative,
    storedAt: new Date().toISOString()
  }));
  
  logger.info(`[ContextualNarrator] Stored narrative for ${region}/${marketId}`);
}

/**
 * Get stored narrative
 */
export async function getNarrative(
  region: string,
  marketId: string
): Promise<ContextualNarrative | null> {
  const db = getDb();
  
  const snapshot = await db.ref(`${NARRATIVES_PATH}/${region}/${marketId}`).once('value');
  
  if (!snapshot.exists()) {
    return null;
  }
  
  return snapshot.val() as ContextualNarrative;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PIPELINE INTEGRATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Full narrative generation pipeline
 */
export async function generateNarrativePipeline(
  marketId: string,
  marketQuestion: string,
  region: string,
  assessment: {
    probability: number;
    dominantOutcome: 'YES' | 'NO';
    confidence: 'high' | 'medium' | 'low';
    keyDrivers?: string[];
    keyRisks?: string[];
  },
  eventClass: NarrativeEventClass,
  availableArtifacts: Record<string, BaseArtifactType>,
  missingArtifacts: MissingArtifactType[]
): Promise<NarratorResult> {
  
  // Build input
  const input: NarratorInput = {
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