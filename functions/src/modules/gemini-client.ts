/**
 * Gemini API Client
 * 
 * Provides reasoning, synthesis, and validation layers for assessments.
 * 
 * Add to: functions/src/modules/gemini-client.ts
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

export interface ReasoningOutput {
  reasoning_chain: {
    step: number;
    observation: string;
    implication: string;
    confidence: number;
  }[];
  probability_calculation: {
    base_rate: number;
    adjustments: { factor: string; delta: number; evidence: string }[];
    final_probability: number;
  };
  scenarios: {
    name: string;
    probability: number;
    description: string;
    key_triggers: string[];
  }[];
  key_factors: {
    bullish: string[];
    bearish: string[];
  };
  key_actors: {
    name: string;
    role: string;
    likely_action: string;
  }[];
}

export interface SynthesisOutput {
  bluf: string;
  probability: number;
  confidence: 'high' | 'medium' | 'low';
  drivers: string[];
  risks: string[];
  timeline?: string;
  evidence_quality?: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: string[];
  corrected_probability?: number;
}

// ============================================================
// LAYER 1: REASONING (Gemini Pro)
// ============================================================

export async function runReasoningLayer(
  marketQuestion: string,
  polymarketProb: number,
  indicators: any[],
  worldModelContext: string,
  recentOsint: string[]
): Promise<ReasoningOutput> {
  const { proModel } = initGemini();
  
  const prompt = `You are an elite intelligence analyst. Analyze these indicators to assess probability.

MARKET QUESTION: "${marketQuestion}"
CURRENT POLYMARKET PROBABILITY: ${polymarketProb}%

INDICATORS:
${JSON.stringify(indicators.slice(0, 15), null, 2)}

WORLD MODEL:
${worldModelContext}

RECENT OSINT:
${recentOsint.slice(0, 10).map((o, i) => `${i + 1}. ${o}`).join('\n')}

INSTRUCTIONS:
1. Think step-by-step through key indicators
2. Weigh by source reliability (A=highest, E=lowest)
3. Calculate probability adjustments with evidence
4. Generate 2-3 scenarios summing to ~100%

OUTPUT ONLY VALID JSON:
{
  "reasoning_chain": [
    { "step": 1, "observation": "...", "implication": "...", "confidence": 0.8 }
  ],
  "probability_calculation": {
    "base_rate": ${polymarketProb},
    "adjustments": [
      { "factor": "description", "delta": <+/- points>, "evidence": "specific source" }
    ],
    "final_probability": <5-95>
  },
  "scenarios": [
    { "name": "...", "probability": <0-100>, "description": "...", "key_triggers": [] }
  ],
  "key_factors": {
    "bullish": ["specific factor with evidence"],
    "bearish": ["specific factor with evidence"]
  },
  "key_actors": [
    { "name": "...", "role": "...", "likely_action": "..." }
  ]
}

RULES:
- Probability must be 5-95% (never 0 or 100)
- Every adjustment needs specific evidence
- Conservative adjustments (-20 to +20 range)
- JSON only, no other text`;

  logger.info('[Gemini] Calling Pro for reasoning...');
  const result = await proModel.generateContent(prompt);
  const text = result.response.text();
  
  const jsonMatch = text.match(/\{[\s\S]*\}/);
if (!jsonMatch) {
  throw new Error('No valid JSON in reasoning response');
}

// Sanitize: remove + prefix from numbers (invalid JSON)
const sanitizedJson = jsonMatch[0].replace(/:\s*\+(\d)/g, ': $1');

const parsed = JSON.parse(sanitizedJson) as ReasoningOutput;
  
  // Enforce bounds
  if (parsed.probability_calculation.final_probability < 5) {
    parsed.probability_calculation.final_probability = 5;
  }
  if (parsed.probability_calculation.final_probability > 95) {
    parsed.probability_calculation.final_probability = 95;
  }
  
  return parsed;
}

// ============================================================
// LAYER 2: SYNTHESIS (Gemini Pro)
// ============================================================

export async function runSynthesisLayer(
  marketQuestion: string,
  reasoning: ReasoningOutput
): Promise<SynthesisOutput> {
  const { proModel } = initGemini();
  
  const finalProb = reasoning.probability_calculation.final_probability;
  
  const prompt = `You are a senior intelligence writer. Write a professional assessment.

MARKET: "${marketQuestion}"
PROBABILITY FROM ANALYSIS: ${finalProb}%

REASONING:
${JSON.stringify(reasoning, null, 2)}

WRITE a polished assessment:
1. Use EXACTLY ${finalProb}% probability
2. BLUF must start with "We assess a ${finalProb}% probability that..."
3. 3-5 specific drivers with evidence
4. 3-5 specific risks with evidence
5. Professional tone, no hedging

OUTPUT ONLY JSON:
{
  "bluf": "We assess a ${finalProb}% probability that... [2-3 sentences with evidence]",
  "probability": ${finalProb},
  "confidence": "high|medium|low",
  "drivers": ["Specific with evidence (source, date, data)"],
  "risks": ["Specific with evidence"],
  "timeline": "Expected resolution timeframe"
}

RULES:
- Keep probability at ${finalProb}
- Every driver/risk cites specific evidence
- No vague claims like "military advantage"
- Professional intelligence tone
- JSON only`;

  logger.info('[Gemini] Calling Pro for synthesis...');
  const result = await proModel.generateContent(prompt);
  const text = result.response.text();
  
  const jsonMatch = text.match(/\{[\s\S]*\}/);
if (!jsonMatch) {
  throw new Error('No valid JSON in synthesis response');
}

// Sanitize: remove + prefix from numbers (invalid JSON)
const sanitizedJson = jsonMatch[0].replace(/:\s*\+(\d)/g, ': $1');

return JSON.parse(sanitizedJson) as SynthesisOutput;
}

// ============================================================
// LAYER 3: VALIDATION (Gemini Flash - cheap)
// ============================================================

export async function runValidationLayer(
  marketQuestion: string,
  reasoning: ReasoningOutput,
  synthesis: SynthesisOutput
): Promise<ValidationResult> {
  const { flashModel } = initGemini();
  
  const prompt = `Check this intelligence assessment for quality issues.

MARKET: "${marketQuestion}"

REASONING:
- Calculated probability: ${reasoning.probability_calculation.final_probability}%
- Adjustments: ${JSON.stringify(reasoning.probability_calculation.adjustments)}

SYNTHESIS:
- Stated probability: ${synthesis.probability}%
- BLUF: "${synthesis.bluf}"
- Drivers: ${synthesis.drivers.length}
- Risks: ${synthesis.risks.length}

CHECK FOR:
1. Probability match (reasoning vs synthesis)
2. BLUF starts with "We assess a X% probability"
3. Drivers/risks cite specific evidence
4. No grammatical errors in BLUF
5. Probability between 5-95%

OUTPUT JSON:
{
  "valid": true/false,
  "issues": ["list of issues found"],
  "corrected_probability": <only if probability wrong>
}`;

  logger.info('[Gemini] Calling Flash for validation...');
  
  try {
    const result = await flashModel.generateContent(prompt);
    const text = result.response.text();
    
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return { valid: true, issues: ['Validation parse failed'] };
    }
    
    return JSON.parse(jsonMatch[0]) as ValidationResult;
  } catch (error) {
    logger.warn('[Gemini] Validation failed, proceeding anyway');
    return { valid: true, issues: ['Validation error, skipped'] };
  }
}

// ============================================================
// UTILITY: Quick extraction (optional)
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
