/**
 * ASSESSMENT PROMPTS
 * 
 * System prompts and builders for Phase 1 (Analytical) and Phase 2 (Brief).
 * 
 * @version 4.4
 */

import type { Phase1Result } from './types';
import type { FormattedIntelligence } from '../assessment-data';
import type { GreatPowerConflictInfo } from './probability-processing';
import type { StateArchetype, NonStateArchetype } from '../archetype-priors';
import type { ProbeOutput } from '../probe-mode/types';

// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 1: ANALYTICAL CORE
// ═══════════════════════════════════════════════════════════════════════════════

export const PHASE1_SYSTEM_PROMPT = `ROLE:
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

export interface ArchetypeInfo {
  found: boolean;
  archetype: string | null;
  source: 'state' | 'non_state' | 'mapped' | 'unknown';
  data: StateArchetype | NonStateArchetype | null;
}

export function buildPhase1Prompt(
  marketQuestion: string,
  marketDeadline: string | null,
  region: string,
  polymarketProb: number,
  archetypeInfo: ArchetypeInfo,
  prior: number | null,
  confidenceBand: [number, number] | null,
  conflictInfo: GreatPowerConflictInfo,
  intelligenceText: string,
  probeOutput?: ProbeOutput
): string {
  const archetypeSection = archetypeInfo.found 
    ? `ARCHETYPE: ${archetypeInfo.archetype} (${archetypeInfo.source})
PRIOR: ${prior ? (prior * 100).toFixed(0) + '%' : 'none'}
BREAK CONDITIONS: ${archetypeInfo.data?.breakConditions?.join(', ') || 'none specified'}`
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

  // PHASE 3: Probe summary header (anchors full assessment reasoning)
  const probeSummarySection = probeOutput ? `
═══════════════════════════════════════════════════════════════
PROBE SUMMARY (PHASE 3 - Reasoning Anchor)
═══════════════════════════════════════════════════════════════
Base rate: ${probeOutput.baseRate}%
Probe delta: ${probeOutput.delta > 0 ? '+' : ''}${probeOutput.delta}pp → ${probeOutput.probeProbability}%
Confidence: ${probeOutput.probeConfidence}
Key drivers: ${probeOutput.deltaRationale || 'Not specified'}
Caveats: ${probeOutput.caveats?.join('; ') || 'None'}

This probe assessment anchors your reasoning. You may explain and expand,
but MUST NOT introduce new evidence or abandon the base rate without justification.
If your final probability differs from the probe by >10pp, you MUST justify why.
` : '';

  return `MARKET QUESTION: ${marketQuestion}
${marketDeadline ? `DEADLINE: ${marketDeadline}` : ''}
REGION: ${region}
POLYMARKET PROBABILITY: ${polymarketProb}%
${probeSummarySection}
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

export const PHASE2_SYSTEM_PROMPT = `ROLE:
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

export function buildPhase2Prompt(
  marketQuestion: string,
  phase1: Phase1Result,
  intelligence: FormattedIntelligence,
  worldModelContext: string
): string {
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
