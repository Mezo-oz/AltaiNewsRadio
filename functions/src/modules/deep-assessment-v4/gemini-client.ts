/**
 * GEMINI CLIENT
 * 
 * API client for Gemini with model tier enforcement.
 * 
 * MODEL TIER ENFORCEMENT:
 * - BELIEF_LAYER (probability computation): gemini-2.5-pro
 * - SYNTHESIS_LAYER (narrative only): gemini-2.5-flash
 * 
 * @version 4.4
 */

import { logger } from 'firebase-functions';
import { logBeliefLayerUsage } from '../belief-layer-model-enforcement';

// ═══════════════════════════════════════════════════════════════════════════════
// MODEL CONFIGURATION
// ═══════════════════════════════════════════════════════════════════════════════

export type GeminiModelTier = 'BELIEF_LAYER' | 'SYNTHESIS_LAYER';

export const MODEL_CONFIG = {
  BELIEF_LAYER: 'gemini-2.5-pro',
  SYNTHESIS_LAYER: 'gemini-2.5-flash'
} as const;

// ═══════════════════════════════════════════════════════════════════════════════
// GEMINI API CALL
// ═══════════════════════════════════════════════════════════════════════════════

export async function callGemini(
  systemPrompt: string,
  userPrompt: string,
  apiKey: string,
  tier: GeminiModelTier = 'SYNTHESIS_LAYER'
): Promise<string> {
  const modelId = MODEL_CONFIG[tier];
  
  logger.info(`[Gemini] Invoking ${modelId} (tier: ${tier})`);
  
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${apiKey}`,
    {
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
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Gemini API error (${modelId}): ${error}`);
  }

  const data = await response.json();
  
  logBeliefLayerUsage(
    modelId, 
    tier === 'BELIEF_LAYER' ? 'probability_computation' : 'narrative_synthesis', 
    { success: true }
  );
  
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

// ═══════════════════════════════════════════════════════════════════════════════
// JSON PARSING
// ═══════════════════════════════════════════════════════════════════════════════

export function parsePhase1Response(response: string): any {
  // Extract JSON from response (may be wrapped in markdown)
  let jsonStr = response.trim();
  
  // Remove markdown code blocks if present
  if (jsonStr.startsWith('```json')) {
    jsonStr = jsonStr.slice(7);
  } else if (jsonStr.startsWith('```')) {
    jsonStr = jsonStr.slice(3);
  }
  
  if (jsonStr.endsWith('```')) {
    jsonStr = jsonStr.slice(0, -3);
  }
  
  jsonStr = jsonStr.trim();
  
  try {
    return JSON.parse(jsonStr);
  } catch (error) {
    logger.error('[Gemini] Failed to parse Phase 1 JSON response', { 
      error, 
      responsePreview: response.substring(0, 200) 
    });
    throw new Error('Failed to parse Phase 1 JSON response');
  }
}

export function parsePhase2Response(response: string): {
  bluf: string;
  fullBrief: string;
} {
  const text = response.trim();
  
  // Try to extract BLUF
  const blufMatch = text.match(/(?:BLUF|Bottom Line)[:\s]*([^\n]+(?:\n[^\n]+)?)/i);
  const bluf = blufMatch?.[1]?.trim() || text.split('\n')[0];
  
  return {
    bluf,
    fullBrief: text
  };
}
