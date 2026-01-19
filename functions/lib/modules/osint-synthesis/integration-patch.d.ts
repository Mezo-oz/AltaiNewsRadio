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
export declare function prepareOsintContext(osintPackets: any[], iswEvidence: any | null, region: string, marketId: string, baseConfidence: 'low' | 'medium' | 'high'): Promise<OsintContext>;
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
export declare function checkAndRunDA(market: {
    id: string;
    question: string;
    probability: number;
    timeHorizon?: string;
    liquidity?: number;
}, modelProbability: number, osintContext: OsintContext, currentConfidence: 'low' | 'medium' | 'high'): Promise<import('../challenge/devils-advocate').DevilsAdvocateOutput>;
export interface OsintAuditLog {
    derivedSignalsCount: number;
    daTriggered: boolean;
    confidenceBefore: 'low' | 'medium' | 'high';
    confidenceAfter: 'low' | 'medium' | 'high';
    evidenceAgreement: 'confirming' | 'contradicting' | 'orthogonal' | 'insufficient';
    reconciliationNotes: string[];
}
export declare function createAuditLog(osintContext: OsintContext, daResult: import('../challenge/devils-advocate').DevilsAdvocateOutput, confidenceBefore: 'low' | 'medium' | 'high', confidenceAfter: 'low' | 'medium' | 'high'): OsintAuditLog;
//# sourceMappingURL=integration-patch.d.ts.map