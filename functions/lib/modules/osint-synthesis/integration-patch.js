"use strict";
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
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.prepareOsintContext = prepareOsintContext;
exports.checkAndRunDA = checkAndRunDA;
exports.createAuditLog = createAuditLog;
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
async function prepareOsintContext(osintPackets, iswEvidence, region, marketId, baseConfidence) {
    // 1. Synthesize OSINT signals
    const { synthesizeOsintSignals } = await Promise.resolve().then(() => __importStar(require('../osint-synthesis')));
    const synthesis = synthesizeOsintSignals(osintPackets, region, marketId);
    // 2. Build ISW context
    const iswContext = buildIswContext(iswEvidence);
    // 3. Reconcile evidence
    const { reconcileEvidence, applyConfidenceModifier } = await Promise.resolve().then(() => __importStar(require('../osint-synthesis/reconciliation')));
    const reconciliation = reconcileEvidence(iswContext, synthesis.signals);
    // 4. Apply confidence modifier
    const adjustedConfidence = applyConfidenceModifier(baseConfidence, reconciliation.confidenceModifier);
    return {
        signals: synthesis.signals,
        reconciliation,
        iswContext,
        adjustedConfidence
    };
}
function buildIswContext(iswEvidence) {
    var _a;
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
        summary: iswEvidence.summary || ((_a = iswEvidence.keyFindings) === null || _a === void 0 ? void 0 : _a[0]) || null,
        direction: inferIswDirection(iswEvidence),
        publishDate: iswEvidence.publishDate,
        ageHours,
        isStale: ageHours > 72 // Tactical staleness
    };
}
function inferIswDirection(isw) {
    var _a;
    const text = (isw.summary || ((_a = isw.keyFindings) === null || _a === void 0 ? void 0 : _a.join(' ')) || '').toLowerCase();
    if (/escala|intensif|offensive|threat|advanc/i.test(text))
        return 'escalation';
    if (/de.?escala|stabiliz|pause|withdraw|negotiat/i.test(text))
        return 'de-escalation';
    if (/stable|unchanged|status.?quo|stalemate/i.test(text))
        return 'stable';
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
async function checkAndRunDA(market, modelProbability, osintContext, currentConfidence) {
    const { runDevilsAdvocate } = await Promise.resolve().then(() => __importStar(require('../challenge/devils-advocate')));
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
function lowerConfidence(conf) {
    if (conf === 'high')
        return 'medium';
    if (conf === 'medium')
        return 'low';
    return 'low';
}
function createAuditLog(osintContext, daResult, confidenceBefore, confidenceAfter) {
    return {
        derivedSignalsCount: osintContext.signals.length,
        daTriggered: daResult.triggered,
        confidenceBefore,
        confidenceAfter,
        evidenceAgreement: osintContext.reconciliation.agreement,
        reconciliationNotes: osintContext.reconciliation.notes
    };
}
//# sourceMappingURL=integration-patch.js.map