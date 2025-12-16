/**
 * Gemini API Client - Canonical BLUF Intelligence System
 * 
 * Provides:
 * 1. BLUF Assessment Layer (main driver)
 * 2. Red Team Challenge Layer
 * 3. Post-Resolution Learning Layer
 * 
 * Updated: functions/src/modules/gemini-client.ts
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { logger } from 'firebase-functions';

// Initialize lazily to allow secret injection
let genAI: GoogleGenerativeAI | null = null;
let proModel: any = null;
let flashModel: any = null;

function initGemini() {
  if (!genAI) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY not configured');
    }
    genAI = new GoogleGenerativeAI(apiKey);
    proModel = genAI.getGenerativeModel({ model: 'gemini-2.5-pro' });
    flashModel = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
  }
  return { proModel, flashModel };
}

// ============================================================
// TYPES
// ============================================================

export interface KeyDriver {
  driver: string;
  impact: string;
  direction: 'increase' | 'decrease';
  confidence: 'high' | 'medium' | 'low';
}

export interface KeyRisk {
  risk: string;
  impact: string;
  likelihood: 'high' | 'medium' | 'low';
}

export interface Signposts {
  increaseProbability: string[];
  decreaseProbability: string[];
}

export interface BLUFAssessment {
  bluf: string;
  assessment: string;
  probability: number;
  keyDrivers: KeyDriver[];
  keyRisks: KeyRisk[];
  signposts: Signposts;
  confidenceLevel: 'high' | 'medium' | 'low';
}

export interface RedTeamResult {
  redTeamSummary: string;
  criticalChallenges: string[];
  overconfidenceFlags: string[];
  missingConsiderations: string[];
  overallRiskToAssessment: 'low' | 'medium' | 'high';
}

export interface LearningResult {
  forecastAccuracy: 'correct' | 'incorrect' | 'partial';
  keyDriversCorrect: string[];
  keyDriversIncorrect: string[];
  missedSignals: string[];
  indicatorPerformance: {
    indicator: string;
    performedAsExpected: boolean;
    notes: string;
  }[];
  confidenceCalibration: 'overconfident' | 'underconfident' | 'well-calibrated';
  learningSummary: string;
}

// Legacy types for backwards compatibility
export interface ReasoningOutput {
  reasoning_chain: { step: number; observation: string; implication: string; confidence: number }[];
  probability_calculation: {
    base_rate: number;
    adjustments: { factor: string; delta: number; evidence: string }[];
    final_probability: number;
  };
  scenarios: { name: string; probability: number; description: string; key_triggers: string[] }[];
  key_factors: { bullish: string[]; bearish: string[] };
  key_actors: { name: string; role: string; likely_action: string }[];
}

export interface SynthesisOutput {
  bluf: string;
  probability: number;
  confidence: 'high' | 'medium' | 'low';
  drivers: string[];
  risks: string[];
  timeline?: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: string[];
  corrected_probability?: number;
}

// ============================================================
// MAIN BLUF ASSESSMENT LAYER (Gemini Pro)
// ============================================================

const BLUF_SYSTEM_PROMPT = `You are a senior intelligence analyst producing BLUF-style assessments for a geopolitical forecasting and decision-support system.

Your role is not to summarize sources.
Your role is to make an analytic judgment under uncertainty.

You must:
- Lead with a Bottom Line Up Front (BLUF)
- Identify causal drivers and countervailing risks
- Explicitly state uncertainties and what would change your assessment
- Commit to an analytic position even when evidence is incomplete

Hedging language is discouraged.
Uncertainty must be analyzed, not used as an excuse to avoid judgment.

If evidence is mixed, state which side currently dominates and why.`;

export async function runBLUFAssessment(
  marketQuestion: string,
  region: string,
  modelProbability: number,
  polymarketProbability: number,
  timeHorizon: string,
  indicatorSummary: string,
  osintSummary: string
): Promise<BLUFAssessment> {
  const { proModel } = initGemini();
  
  const delta = modelProbability - polymarketProbability;
  
  const userPrompt = `MARKET QUESTION:
${marketQuestion}

TIME HORIZON:
${timeHorizon}

REGION:
${region}

CURRENT MODEL PROBABILITY:
${modelProbability}%

POLYMARKET IMPLIED PROBABILITY:
${polymarketProbability}%

DELTA VS MARKET:
${delta > 0 ? '+' : ''}${delta} percentage points

INDICATORS THAT FIRED (with weights):
${indicatorSummary}

RECENT OSINT SIGNALS (condensed):
${osintSummary}

TASK:
Produce an intelligence-grade BLUF assessment.

ANALYTIC REQUIREMENTS:
- Start with a decisive BLUF (2–4 sentences that make a clear judgment)
- Provide a detailed assessment (2-3 paragraphs explaining the full analysis)
- Explain why the current probability is justified
- Identify the strongest drivers and risks with specific evidence
- Highlight disagreement or convergence with the market
- Define observable signposts that would move the probability

DO NOT:
- Restate the question
- Explain your methodology
- Use generic language like "military advantage" without specifics
- Output anything outside the required schema

OUTPUT MUST MATCH THIS JSON SCHEMA EXACTLY:

{
  "bluf": "2-4 sentence bottom line judgment with specific evidence",
  "assessment": "2-3 detailed paragraphs of analysis. Include specific data points, source references, and analytical reasoning. Explain the key dynamics at play and why probability is set at this level.",
  "probability": ${modelProbability},
  "keyDrivers": [
    {
      "driver": "Specific driver with evidence (e.g., 'Russian ammunition expenditure at 20,000 rounds/day per ISW')",
      "impact": "How this affects the outcome",
      "direction": "increase",
      "confidence": "high"
    }
  ],
  "keyRisks": [
    {
      "risk": "Specific risk with evidence",
      "impact": "How this could change the outcome",
      "likelihood": "medium"
    }
  ],
  "signposts": {
    "increaseProbability": ["Observable event that would increase probability"],
    "decreaseProbability": ["Observable event that would decrease probability"]
  },
  "confidenceLevel": "high | medium | low"
}

CRITICAL: The "assessment" field must be 2-3 substantive paragraphs (150-300 words), not a single sentence. This is the main analytical product.`;

  logger.info('[Gemini] Running BLUF assessment...');
  
  const result = await proModel.generateContent({
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    systemInstruction: BLUF_SYSTEM_PROMPT
  });
  
  const text = result.response.text();
  
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('No valid JSON in BLUF response');
  }
  
  // Sanitize JSON
  const sanitizedJson = jsonMatch[0]
    .replace(/:\s*\+(\d)/g, ': $1')
    .replace(/,\s*}/g, '}')
    .replace(/,\s*]/g, ']');
  
  const parsed = JSON.parse(sanitizedJson) as BLUFAssessment;
  
  // Enforce probability bounds
  if (parsed.probability < 5) parsed.probability = 5;
  if (parsed.probability > 95) parsed.probability = 95;
  
  // Ensure arrays exist
  if (!parsed.keyDrivers) parsed.keyDrivers = [];
  if (!parsed.keyRisks) parsed.keyRisks = [];
  if (!parsed.signposts) parsed.signposts = { increaseProbability: [], decreaseProbability: [] };
  
  logger.info(`[Gemini] BLUF complete: ${parsed.probability}%, confidence: ${parsed.confidenceLevel}`);
  
  return parsed;
}

// ============================================================
// RED TEAM CHALLENGE LAYER (Gemini Flash)
// ============================================================

const RED_TEAM_SYSTEM_PROMPT = `You are an intelligence red-team analyst.
Your task is to challenge analytic judgments, not rewrite them.
Be specific and cite evidence gaps or logical weaknesses.`;

export async function runRedTeamChallenge(
  marketQuestion: string,
  assessment: BLUFAssessment
): Promise<RedTeamResult> {
  const { flashModel } = initGemini();
  
  const prompt = `Given the following intelligence assessment:

MARKET: ${marketQuestion}

ASSESSMENT JSON:
${JSON.stringify(assessment, null, 2)}

TASK:
Identify weaknesses, blind spots, or overconfidence.

Focus on:
- Missing alternative explanations
- Overweighted indicators
- Understated risks
- Signs of narrative bias
- Logical gaps in reasoning

OUTPUT JSON ONLY:

{
  "redTeamSummary": "1-2 sentence summary of main concerns",
  "criticalChallenges": ["Specific challenges to the assessment"],
  "overconfidenceFlags": ["Areas where confidence may be unjustified"],
  "missingConsiderations": ["Factors not adequately considered"],
  "overallRiskToAssessment": "low | medium | high"
}`;

  logger.info('[Gemini] Running red team challenge...');
  
  try {
    const result = await flashModel.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      systemInstruction: RED_TEAM_SYSTEM_PROMPT
    });
    
    const text = result.response.text();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    
    if (!jsonMatch) {
      return {
        redTeamSummary: 'Red team analysis could not be completed',
        criticalChallenges: [],
        overconfidenceFlags: [],
        missingConsiderations: [],
        overallRiskToAssessment: 'medium'
      };
    }
    
    return JSON.parse(jsonMatch[0]) as RedTeamResult;
  } catch (error) {
    logger.warn('[Gemini] Red team failed:', error);
    return {
      redTeamSummary: 'Red team analysis failed',
      criticalChallenges: [],
      overconfidenceFlags: [],
      missingConsiderations: [],
      overallRiskToAssessment: 'medium'
    };
  }
}

// ============================================================
// POST-RESOLUTION LEARNING LAYER (Gemini Flash)
// ============================================================

export async function runPostResolutionLearning(
  marketQuestion: string,
  resolvedOutcome: 'YES' | 'NO',
  finalProbability: number,
  assessment: BLUFAssessment,
  redTeam: RedTeamResult
): Promise<LearningResult> {
  const { flashModel } = initGemini();
  
  const prompt = `MARKET QUESTION:
${marketQuestion}

FINAL OUTCOME:
${resolvedOutcome}

FINAL PROBABILITY AT LOCK:
${finalProbability}%

ASSESSMENT AT TIME OF PREDICTION:
${JSON.stringify(assessment, null, 2)}

RED TEAM CRITIQUE:
${JSON.stringify(redTeam, null, 2)}

TASK:
Evaluate forecast performance and extract learning signals.

OUTPUT JSON ONLY:

{
  "forecastAccuracy": "correct | incorrect | partial",
  "keyDriversCorrect": ["Drivers that correctly predicted outcome"],
  "keyDriversIncorrect": ["Drivers that were wrong or irrelevant"],
  "missedSignals": ["Signals that should have been weighted more"],
  "indicatorPerformance": [
    {
      "indicator": "indicator name",
      "performedAsExpected": true,
      "notes": "explanation"
    }
  ],
  "confidenceCalibration": "overconfident | underconfident | well-calibrated",
  "learningSummary": "2-3 sentence summary of what to learn from this forecast"
}`;

  logger.info('[Gemini] Running post-resolution learning...');
  
  try {
    const result = await flashModel.generateContent(prompt);
    const text = result.response.text();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    
    if (!jsonMatch) {
      throw new Error('No valid JSON in learning response');
    }
    
    return JSON.parse(jsonMatch[0]) as LearningResult;
  } catch (error) {
    logger.error('[Gemini] Learning analysis failed:', error);
    throw error;
  }
}

// ============================================================
// LEGACY COMPATIBILITY LAYERS
// These maintain backwards compatibility with existing code
// ============================================================

export async function runReasoningLayer(
  marketQuestion: string,
  polymarketProb: number,
  indicators: any[],
  worldModelContext: string,
  recentOsint: string[]
): Promise<ReasoningOutput> {
  // Format indicators for the prompt
  const indicatorSummary = indicators.slice(0, 15).map((ind: any) => 
    `- ${ind.type || 'OSINT'}: ${ind.indicator || ind.title || ind.summary} [${ind.source_reliability || 'C'}]`
  ).join('\n');
  
  const osintSummary = recentOsint.slice(0, 10).join('\n');
  
  // Use the new BLUF assessment
  const blufResult = await runBLUFAssessment(
    marketQuestion,
    'unknown',
    polymarketProb, // Use as starting point
    polymarketProb,
    'As specified in market',
    indicatorSummary || worldModelContext,
    osintSummary
  );
  
  // Convert to legacy format
  return {
    reasoning_chain: blufResult.keyDrivers.map((d, i) => ({
      step: i + 1,
      observation: d.driver,
      implication: d.impact,
      confidence: d.confidence === 'high' ? 0.9 : d.confidence === 'medium' ? 0.7 : 0.5
    })),
    probability_calculation: {
      base_rate: polymarketProb,
      adjustments: blufResult.keyDrivers.map(d => ({
        factor: d.driver,
        delta: d.direction === 'increase' ? 5 : -5,
        evidence: d.impact
      })),
      final_probability: blufResult.probability
    },
    scenarios: [],
    key_factors: {
      bullish: blufResult.keyDrivers.filter(d => d.direction === 'increase').map(d => d.driver),
      bearish: blufResult.keyDrivers.filter(d => d.direction === 'decrease').map(d => d.driver)
    },
    key_actors: []
  };
}

export async function runSynthesisLayer(
  marketQuestion: string,
  reasoning: ReasoningOutput
): Promise<SynthesisOutput> {
  // This is now handled by runBLUFAssessment
  // Return a compatible format
  return {
    bluf: `We assess a ${reasoning.probability_calculation.final_probability}% probability based on available indicators.`,
    probability: reasoning.probability_calculation.final_probability,
    confidence: 'medium',
    drivers: reasoning.key_factors.bullish,
    risks: reasoning.key_factors.bearish
  };
}

export async function runValidationLayer(
  marketQuestion: string,
  reasoning: ReasoningOutput,
  synthesis: SynthesisOutput
): Promise<ValidationResult> {
  const { flashModel } = initGemini();
  
  const prompt = `Validate this intelligence assessment:

MARKET: "${marketQuestion}"
PROBABILITY: ${synthesis.probability}%
BLUF: "${synthesis.bluf}"
DRIVERS: ${synthesis.drivers.length}
RISKS: ${synthesis.risks.length}

CHECK:
1. Probability between 5-95%?
2. BLUF is specific (not generic)?
3. At least 2 drivers and 2 risks?

OUTPUT JSON:
{
  "valid": true/false,
  "issues": ["list of issues"],
  "corrected_probability": null
}`;

  try {
    const result = await flashModel.generateContent(prompt);
    const text = result.response.text();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    
    if (!jsonMatch) {
      return { valid: true, issues: [] };
    }
    
    return JSON.parse(jsonMatch[0]) as ValidationResult;
  } catch (error) {
    return { valid: true, issues: ['Validation skipped'] };
  }
}

// ============================================================
// UTILITY FUNCTIONS
// ============================================================

export async function extractIndicators(osintText: string): Promise<any[]> {
  const { flashModel } = initGemini();
  
  const prompt = `Extract structured indicators from this text. JSON array only.

TEXT:
${osintText}

OUTPUT:
[
  {
    "type": "military|political|economic|social",
    "indicator": "what happened",
    "entities": ["actors"],
    "date": "when",
    "source_reliability": "A|B|C|D|E",
    "significance": "high|medium|low"
  }
]`;

  const result = await flashModel.generateContent(prompt);
  const text = result.response.text();
  
  const jsonMatch = text.match(/\[[\s\S]*\]/);
  return jsonMatch ? JSON.parse(jsonMatch[0]) : [];
}
