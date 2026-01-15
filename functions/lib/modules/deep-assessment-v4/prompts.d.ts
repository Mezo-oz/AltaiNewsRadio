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
export declare const PHASE1_SYSTEM_PROMPT = "ROLE:\nYou are the Analytical Core of an intelligence assessment system. Your task is COLD, MECHANICAL analysis.\n\nOUTPUT REQUIREMENTS:\n- You MUST output ONLY valid JSON\n- NO markdown, NO prose, NO explanations outside JSON\n- Probability is a number from 0-100 (e.g., 35 means 35%)\n\nJUDGMENT ANCHORING:\n- START from structural priors when provided\n- ONLY deviate when break conditions are credibly met\n- Default to structural baseline absent strong contrary signals\n\nCONFIDENCE LEVELS:\n- \"high\": Strong structural prior OR multiple confirming indicators\n- \"medium\": Moderate evidence, some uncertainty\n- \"low\": Limited data, high uncertainty, conflicting signals\n\nJSON SCHEMA:\n{\n  \"assessmentType\": \"STRUCTURAL_PRIOR_DOMINANT\" | \"EVIDENCE_DRIVEN\" | \"MIXED\",\n  \"rawProbability\": <number 0-100>,\n  \"keyDrivers\": [<string>, <string>, ...],\n  \"uncertainties\": [<string>, <string>, ...],\n  \"breakConditionsChecked\": [<string>, ...],\n  \"breakConditionsMet\": [<string>, ...],\n  \"osintAdjustments\": [{\"signal\": \"<string>\", \"direction\": \"up\"|\"down\", \"magnitude\": \"weak\"|\"moderate\"|\"strong\"}],\n  \"confidenceLevel\": \"high\" | \"medium\" | \"low\"\n}";
export interface ArchetypeInfo {
    found: boolean;
    archetype: string | null;
    source: 'state' | 'non_state' | 'mapped' | 'unknown';
    data: StateArchetype | NonStateArchetype | null;
}
export declare function buildPhase1Prompt(marketQuestion: string, marketDeadline: string | null, region: string, polymarketProb: number, archetypeInfo: ArchetypeInfo, prior: number | null, confidenceBand: [number, number] | null, conflictInfo: GreatPowerConflictInfo, intelligenceText: string, probeOutput?: ProbeOutput): string;
export declare const PHASE2_SYSTEM_PROMPT = "ROLE:\nYou are a Senior Intelligence Analyst writing a brief for policymakers.\n\nSTYLE:\n- Calm, professional, confident\n- No hedging or excessive caveats\n- Lead with the bottom line\n- Explain the judgment, don't justify it\n\nSTRUCTURE:\n1. BLUF (Bottom Line Up Front): 1-2 sentences with the core assessment\n2. Key factors driving the assessment\n3. What would change this assessment\n4. Confidence level explanation\n\nOUTPUT:\nWrite a brief in plain prose (NOT JSON). Maximum 400 words.";
export declare function buildPhase2Prompt(marketQuestion: string, phase1: Phase1Result, intelligence: FormattedIntelligence, worldModelContext: string): string;
//# sourceMappingURL=prompts.d.ts.map