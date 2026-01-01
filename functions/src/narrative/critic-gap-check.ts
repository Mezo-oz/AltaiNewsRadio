/**
 * CRITIC GAP CHECK
 * 
 * Polyseer-inspired "critic" role that identifies:
 * 1. Missing artifacts relative to blueprint
 * 2. Contradictions between artifacts
 * 3. Expected-but-not-observed indicators
 * 
 * Does NOT affect probabilities. Outputs structured JSON only.
 * 
 * @version 1.0
 */

import { logger } from 'firebase-functions';
import { defineSecret } from 'firebase-functions/params';
import { NarrativeEventClass } from './event-classifier';
import { 
  InformationBlueprint, 
  GatedRetrievalQuestion,
  getBlueprint 
} from './information-blueprints';
import { BaseArtifactType, MissingArtifactType } from './artifact-schemas';
import { AvailabilityCheckResult } from './artifact-availability';

const geminiApiKey = defineSecret('GEMINI_API_KEY');

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface ArtifactGap {
  artifactType: string;
  required: boolean;
  reason: string;
  impact: 'high' | 'medium' | 'low';
  suggestion: string; // What to look for
}

export interface ArtifactContradiction {
  artifact1: string;
  artifact2: string;
  claim1: string;
  claim2: string;
  resolution: string; // How narrator should handle it
}

export interface MissingIndicatorFamily {
  indicatorFamily: string;
  expectedIn: string; // Which blueprint domain
  observation: string; // What we don't see
  significance: string; // Why it matters (without probability language)
}

export interface GapCheckResult {
  marketId: string;
  eventClass: NarrativeEventClass;
  checkedAt: string;
  
  // Gaps
  missingArtifacts: ArtifactGap[];
  staleArtifacts: ArtifactGap[];
  
  // Contradictions
  contradictions: ArtifactContradiction[];
  
  // Expected indicators not observed
  missingIndicatorFamilies: MissingIndicatorFamily[];
  
  // Summary
  overallCoverage: 'good' | 'partial' | 'poor';
  criticalGapsCount: number;
  narrativeGuidance: string; // Guidance for narrator on how to handle gaps
}

// ═══════════════════════════════════════════════════════════════════════════════
// DETERMINISTIC GAP ANALYSIS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Analyze gaps without LLM (deterministic based on blueprint)
 */
export function analyzeGapsDeterministic(
  marketId: string,
  eventClass: NarrativeEventClass,
  availability: AvailabilityCheckResult,
  observedIndicators: string[]
): GapCheckResult {
  const blueprint = getBlueprint(eventClass);
  
  const missingArtifacts: ArtifactGap[] = [];
  const staleArtifacts: ArtifactGap[] = [];
  
  // Process missing artifacts
  for (const missing of availability.missing) {
    const task = blueprint.retrievalTasks.find(
      t => t.artifactType === missing.artifactType
    );
    
    if (!task) continue;
    
    missingArtifacts.push({
      artifactType: missing.artifactType,
      required: task.required,
      reason: missing.missing?.reason || 'Not found in database',
      impact: task.required ? 'high' : 'medium',
      suggestion: task.whyItMatters
    });
  }
  
  // Process stale artifacts
  for (const stale of availability.stale) {
    const task = blueprint.retrievalTasks.find(
      t => t.artifactType === stale.artifactType
    );
    
    if (!task) continue;
    
    staleArtifacts.push({
      artifactType: stale.artifactType,
      required: task.required,
      reason: stale.missing?.reason || `Exceeds freshness requirement`,
      impact: task.required ? 'high' : 'low',
      suggestion: task.whyItMatters
    });
  }
  
  // Identify missing indicator families based on blueprint domains
  const missingIndicatorFamilies: MissingIndicatorFamily[] = [];
  const domainIndicatorMap = getDomainIndicatorMap(eventClass);
  
  for (const [domain, expectedIndicators] of Object.entries(domainIndicatorMap)) {
    if (!blueprint.informationDomains.includes(domain as any)) continue;
    
    const observedInDomain = expectedIndicators.filter(ind => 
      observedIndicators.some(obs => 
        obs.toLowerCase().includes(ind.toLowerCase())
      )
    );
    
    if (observedInDomain.length === 0 && expectedIndicators.length > 0) {
      missingIndicatorFamilies.push({
        indicatorFamily: domain,
        expectedIn: domain,
        observation: `No indicators observed in ${domain} domain`,
        significance: `Blueprint expects ${domain} signals for ${eventClass} events`
      });
    }
  }
  
  // Calculate overall coverage
  const requiredMissing = missingArtifacts.filter(a => a.required).length;
  const totalRequired = blueprint.retrievalTasks.filter(t => t.required).length;
  const coverageRatio = totalRequired > 0 
    ? (totalRequired - requiredMissing) / totalRequired 
    : 1;
  
  let overallCoverage: 'good' | 'partial' | 'poor';
  if (coverageRatio >= 0.8) {
    overallCoverage = 'good';
  } else if (coverageRatio >= 0.5) {
    overallCoverage = 'partial';
  } else {
    overallCoverage = 'poor';
  }
  
  // Generate narrative guidance
  const narrativeGuidance = generateNarrativeGuidance(
    overallCoverage,
    missingArtifacts,
    staleArtifacts,
    missingIndicatorFamilies
  );
  
  return {
    marketId,
    eventClass,
    checkedAt: new Date().toISOString(),
    missingArtifacts,
    staleArtifacts,
    contradictions: [], // Will be filled by LLM check if enabled
    missingIndicatorFamilies,
    overallCoverage,
    criticalGapsCount: requiredMissing,
    narrativeGuidance
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// LLM-BASED CONTRADICTION DETECTION
// ═══════════════════════════════════════════════════════════════════════════════

const CRITIC_SYSTEM_PROMPT = `You are an intelligence analyst critic reviewing artifacts for contradictions.

RULES:
1. Output ONLY valid JSON
2. Do NOT use probability language
3. Focus on factual contradictions, not interpretive differences
4. Be specific about what contradicts what

OUTPUT FORMAT:
{
  "contradictions": [
    {
      "artifact1": "artifact type 1",
      "artifact2": "artifact type 2", 
      "claim1": "what artifact 1 says",
      "claim2": "what artifact 2 says",
      "resolution": "how narrator should handle this"
    }
  ],
  "noContradictions": true/false
}`;

/**
 * Detect contradictions between artifacts using LLM
 */
export async function detectContradictions(
  artifacts: Record<string, BaseArtifactType>
): Promise<ArtifactContradiction[]> {
  // Skip if fewer than 2 artifacts
  if (Object.keys(artifacts).length < 2) {
    return [];
  }
  
  try {
    const apiKey = geminiApiKey.value();
    
    const artifactSummaries = Object.entries(artifacts)
      .map(([type, artifact]) => {
        const sourceInfo = artifact.source?.publisher || artifact.source?.provider || 'Unknown';
        const timeInfo = artifact.asOf || artifact.retrievedAt || 'Unknown';
        return `=== ${type.toUpperCase()} ===
Source: ${sourceInfo}
As Of: ${timeInfo}
Data: ${JSON.stringify(artifact.value, null, 2)}`;
      })
      .join('\n\n');
    
    const prompt = `Review these artifacts for factual contradictions:

${artifactSummaries}

Identify any direct contradictions between artifacts (e.g., one says X happened, another says X didn't happen).
Do NOT flag differences in interpretation or emphasis.
Do NOT use probability language.

Return JSON only.`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: CRITIC_SYSTEM_PROMPT + '\n\n' + prompt }] }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 1024
          }
        })
      }
    );

    if (!response.ok) {
      logger.warn('[CriticGapCheck] Contradiction detection API error');
      return [];
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return [];
    }
    
    const parsed = JSON.parse(jsonMatch[0]);
    
    if (parsed.noContradictions || !parsed.contradictions?.length) {
      return [];
    }
    
    return parsed.contradictions as ArtifactContradiction[];
    
  } catch (error: any) {
    logger.error('[CriticGapCheck] Contradiction detection failed:', error.message);
    return [];
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// FULL GAP CHECK (Deterministic + LLM)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Run full gap check including contradiction detection
 */
export async function runFullGapCheck(
  marketId: string,
  eventClass: NarrativeEventClass,
  availability: AvailabilityCheckResult,
  artifacts: Record<string, BaseArtifactType>,
  observedIndicators: string[]
): Promise<GapCheckResult> {
  // Start with deterministic analysis
  const result = analyzeGapsDeterministic(
    marketId,
    eventClass,
    availability,
    observedIndicators
  );
  
  // Add contradiction detection if we have artifacts
  if (Object.keys(artifacts).length >= 2) {
    try {
      const contradictions = await detectContradictions(artifacts);
      result.contradictions = contradictions;
      
      // Update guidance if contradictions found
      if (contradictions.length > 0) {
        result.narrativeGuidance += ` Note: ${contradictions.length} artifact contradiction(s) detected - narrator should acknowledge uncertainty.`;
      }
    } catch (error) {
      logger.warn('[CriticGapCheck] Contradiction check failed, continuing without');
    }
  }
  
  return result;
}

// ═══════════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Map domains to expected indicator families
 */
export function getDomainIndicatorMap(eventClass: NarrativeEventClass): Record<string, string[]> {
  // Base indicator families by domain
  const baseMap: Record<string, string[]> = {
    battlefield_dynamics: ['territorial', 'offensive', 'defensive', 'casualties', 'equipment'],
    political_signals: ['rhetoric', 'statement', 'speech', 'negotiation', 'summit'],
    economic_pressure: ['sanctions', 'trade', 'currency', 'reserves', 'oil', 'gas'],
    domestic_stability: ['protest', 'unrest', 'approval', 'election', 'coalition'],
    military_capabilities: ['mobilization', 'deployment', 'weapons', 'readiness'],
    diplomatic_history: ['treaty', 'agreement', 'talks', 'mediation'],
    external_shocks: ['crisis', 'conflict', 'intervention', 'disaster'],
    alliance_dynamics: ['nato', 'alliance', 'partnership', 'cooperation']
  };
  
  return baseMap;
}

/**
 * Generate guidance for narrator based on gaps
 */
function generateNarrativeGuidance(
  coverage: 'good' | 'partial' | 'poor',
  missingArtifacts: ArtifactGap[],
  staleArtifacts: ArtifactGap[],
  missingIndicatorFamilies: MissingIndicatorFamily[]
): string {
  const parts: string[] = [];
  
  if (coverage === 'good') {
    parts.push('Artifact coverage is good.');
  } else if (coverage === 'partial') {
    parts.push('Artifact coverage is partial - acknowledge gaps in narrative.');
  } else {
    parts.push('Artifact coverage is poor - heavily caveat analysis and emphasize missing data.');
  }
  
  const criticalMissing = missingArtifacts.filter(a => a.required);
  if (criticalMissing.length > 0) {
    parts.push(`Critical artifacts missing: ${criticalMissing.map(a => a.artifactType).join(', ')}.`);
  }
  
  if (staleArtifacts.length > 0) {
    parts.push(`Stale data for: ${staleArtifacts.map(a => a.artifactType).join(', ')}.`);
  }
  
  if (missingIndicatorFamilies.length > 0) {
    parts.push(`No signals in domains: ${missingIndicatorFamilies.map(m => m.indicatorFamily).join(', ')}.`);
  }
  
  return parts.join(' ');
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS (all items exported inline above)
// ═══════════════════════════════════════════════════════════════════════════════
