/**
 * INTEGRATION PATCH — Assessment Runner
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * This file shows EXACTLY what to add to the existing assessment-runner.ts
 * WITHOUT rewriting the entire file.
 * 
 * Integration points:
 *   1. BEFORE Phase 1: Call synthesizeOsintSignals()
 *   2. AFTER Phase 1:  Check for DA trigger
 *   3. BEFORE Phase 2: Attach DA output to context
 * ═══════════════════════════════════════════════════════════════════════════════
 */

// ═══════════════════════════════════════════════════════════════════════════════
// IMPORTS TO ADD (at top of assessment-runner.ts)
// ═══════════════════════════════════════════════════════════════════════════════

/*
Add these imports:

import { 
  synthesizeOsintSignals, 
  formatSignalsForPrompt,
  DerivedOsintSignal 
} from '../osint-synthesis';

import { 
  reconcileEvidence, 
  applyConfidenceModifier,
  IswContext,
  ReconciliationResult
} from '../osint-synthesis/reconciliation';

import { 
  runDevilsAdvocate, 
  formatDAForPrompt,
  DevilsAdvocateOutput 
} from '../challenge/devils-advocate';
*/

// ═══════════════════════════════════════════════════════════════════════════════
// INTEGRATION POINT 1: BEFORE PHASE 1
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Add this function to assessment-runner.ts
 */
export interface OsintContext {
  signals: import('../osint-synthesis').DerivedOsintSignal[];
  reconciliation: import('../osint-synthesis/reconciliation').ReconciliationResult;
  iswContext: import('../osint-synthesis/reconciliation').IswContext;
  adjustedConfidence: 'low' | 'medium' | 'high';
}

/**
 * Call this BEFORE buildPhase1Prompt()
 * 
 * Example integration:
 * 
 *   // In runDeepAssessment(), before Phase 1:
 *   const osintContext = await prepareOsintContext(
 *     loadedOsintPackets,
 *     loadedIswEvidence,
 *     market.region,
 *     market.id,
 *     'medium' // base confidence
 *   );
 *   
 *   // Pass to prompt builder
 *   const phase1Prompt = buildPhase1Prompt(market, {
 *     ...existingContext,
 *     derivedOsintSignals: formatSignalsForPrompt(osintContext.signals),
 *     iswAnalyticContext: osintContext.iswContext.summary,
 *     evidenceSynthesis: osintContext.reconciliation.synthesizedContext
 *   });
 */
export async function prepareOsintContext(
  osintPackets: any[],
  iswEvidence: any | null,
  region: string,
  marketId: string,
  baseConfidence: 'low' | 'medium' | 'high'
): Promise<OsintContext> {
  
  // 1. Synthesize OSINT signals
  const { synthesizeOsintSignals } = await import('../osint-synthesis');
  const synthesis = synthesizeOsintSignals(osintPackets, region, marketId);
  
  // 2. Build ISW context
  const iswContext = buildIswContext(iswEvidence);
  
  // 3. Reconcile evidence
  const { reconcileEvidence, applyConfidenceModifier } = await import('../osint-synthesis/reconciliation');
  const reconciliation = reconcileEvidence(iswContext, synthesis.signals);
  
  // 4. Apply confidence modifier
  const adjustedConfidence = applyConfidenceModifier(
    baseConfidence,
    reconciliation.confidenceModifier
  );
  
  return {
    signals: synthesis.signals,
    reconciliation,
    iswContext,
    adjustedConfidence
  };
}

function buildIswContext(iswEvidence: any | null): import('../osint-synthesis/reconciliation').IswContext {
  if (!iswEvidence) {
    return {
      available: false,
      summary: null,
      direction: 'uncertain',
      publishDate: null,
      ageHours: Infinity,
      isStale: true
    };
  }
  
  const ageHours = iswEvidence.publishDate 
    ? (Date.now() - new Date(iswEvidence.publishDate).getTime()) / (60 * 60 * 1000)
    : Infinity;
  
  return {
    available: true,
    summary: iswEvidence.summary || iswEvidence.keyFindings?.[0] || null,
    direction: inferIswDirection(iswEvidence),
    publishDate: iswEvidence.publishDate,
    ageHours,
    isStale: ageHours > 72  // Tactical staleness
  };
}

function inferIswDirection(isw: any): 'escalation' | 'de-escalation' | 'stable' | 'uncertain' {
  const text = (isw.summary || isw.keyFindings?.join(' ') || '').toLowerCase();
  
  if (/escala|intensif|offensive|threat|advanc/i.test(text)) return 'escalation';
  if (/de.?escala|stabiliz|pause|withdraw|negotiat/i.test(text)) return 'de-escalation';
  if (/stable|unchanged|status.?quo|stalemate/i.test(text)) return 'stable';
  
  return 'uncertain';
}

// ═══════════════════════════════════════════════════════════════════════════════
// INTEGRATION POINT 2: AFTER PHASE 1, BEFORE PHASE 2
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Call this AFTER Phase 1 returns probability, BEFORE Phase 2
 * 
 * Example integration:
 * 
 *   // After Phase 1 completes:
 *   const phase1Result = await runPhase1(phase1Prompt);
 *   
 *   // Check for Devil's Advocate
 *   const daResult = await checkAndRunDA(
 *     market,
 *     phase1Result.probability,
 *     osintContext,
 *     phase1Result.confidence
 *   );
 *   
 *   // Apply confidence adjustment if suggested
 *   const finalConfidence = daResult.triggered && daResult.confidenceAdjustmentSuggested === 'lower'
 *     ? lowerConfidence(phase1Result.confidence)
 *     : phase1Result.confidence;
 *   
 *   // Pass DA output to Phase 2
 *   const phase2Prompt = buildPhase2Prompt(market, phase1Result, {
 *     devilsAdvocateChallenge: formatDAForPrompt(daResult)
 *   });
 */
export async function checkAndRunDA(
  market: { id: string; question: string; probability: number; timeHorizon?: string; liquidity?: number },
  modelProbability: number,
  osintContext: OsintContext,
  currentConfidence: 'low' | 'medium' | 'high'
): Promise<import('../challenge/devils-advocate').DevilsAdvocateOutput> {
  
  const { runDevilsAdvocate } = await import('../challenge/devils-advocate');
  
  // Check if reconciliation already triggered DA
  const forceTrigger = osintContext.reconciliation.triggerDA;
  
  return runDevilsAdvocate({
    marketId: market.id,
    marketQuestion: market.question,
    timeHorizon: market.timeHorizon || 'Unknown',
    modelProbability,
    marketProbability: market.probability,
    iswSummary: osintContext.iswContext.summary,
    derivedSignals: osintContext.signals,
    currentConfidence,
    marketLiquidity: market.liquidity
  }, {
    // Lower threshold if reconciliation flagged
    deviationThresholdPp: forceTrigger ? 20 : 30
  });
}

function lowerConfidence(conf: 'low' | 'medium' | 'high'): 'low' | 'medium' | 'high' {
  if (conf === 'high') return 'medium';
  if (conf === 'medium') return 'low';
  return 'low';
}

// ═══════════════════════════════════════════════════════════════════════════════
// LOGGING (add to assessment result)
// ═══════════════════════════════════════════════════════════════════════════════

export interface OsintAuditLog {
  derivedSignalsCount: number;
  daTriggered: boolean;
  confidenceBefore: 'low' | 'medium' | 'high';
  confidenceAfter: 'low' | 'medium' | 'high';
  evidenceAgreement: 'confirming' | 'contradicting' | 'orthogonal' | 'insufficient';
  reconciliationNotes: string[];
}

export function createAuditLog(
  osintContext: OsintContext,
  daResult: import('../challenge/devils-advocate').DevilsAdvocateOutput,
  confidenceBefore: 'low' | 'medium' | 'high',
  confidenceAfter: 'low' | 'medium' | 'high'
): OsintAuditLog {
  return {
    derivedSignalsCount: osintContext.signals.length,
    daTriggered: daResult.triggered,
    confidenceBefore,
    confidenceAfter,
    evidenceAgreement: osintContext.reconciliation.agreement,
    reconciliationNotes: osintContext.reconciliation.notes
  };
}
