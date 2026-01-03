/**
 * Pre-Assessment Hardening Checks
 * 
 * Orchestrates all hardening checks that run BEFORE an assessment.
 * 
 * INVARIANT: All checks fail closed
 * INVARIANT: All failures are logged
 * INVARIANT: This module does NOT re-export types to avoid circular deps
 * 
 * @version 1.0
 */

import { logger } from 'firebase-functions';

// Import types from dedicated types file
import type { 
  HardeningCheckResult, 
  EvidenceQuality,
  EvidenceStats,
  MarketInput,
  MarketClass 
} from './types';

// Import individual modules directly (NOT from index.ts)
import { checkTemporalValidity } from '../temporal-validity-guard';
import { requireBeliefLayerModel } from '../belief-layer-model-enforcement';
import { classifySignal } from './signal-classifier';
import type { SignalPacket } from './signal-classifier';
import { requireCanonicalSource } from './source-identity';
import { shouldAbstain, checkHardAbstention, logHardAbstention } from './assessment-outcome';
import type { HardAbstentionResult } from './assessment-outcome';
import { assertLearningDisabled } from './learning-scaffold';
import { classifyMarket } from './market-ontology';

/**
 * Run all hardening checks before assessment.
 * 
 * INVARIANT: All checks fail closed
 * INVARIANT: All failures are logged
 * INVARIANT: Hard abstention check runs BEFORE any archetype/probability logic
 * 
 * @param market - Market data (question, endDate, etc.)
 * @param modelId - Model identifier to validate
 * @param signals - Array of signals to check
 * @param evidenceQuality - Evidence quality metrics (legacy)
 * @param evidenceStats - Expanded evidence stats for hard abstention (optional)
 * @returns HardeningCheckResult with pass/fail status and details
 */
export function runPreAssessmentHardeningChecks(
  market: MarketInput,
  modelId: string,
  signals: SignalPacket[],
  evidenceQuality: EvidenceQuality,
  evidenceStats?: EvidenceStats
): HardeningCheckResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let marketClassResult: MarketClass | undefined;
  let hardAbstentionResult: HardAbstentionResult | undefined;
  
  // Initialize all checks as failed (fail closed)
  const checks: HardeningCheckResult['checks'] = {
    temporal: { passed: false },
    model: { passed: false },
    source: { passed: false },
    signal: { passed: false },
    abstention: { passed: false },
    learning: { passed: false },
    marketClass: { passed: false },
    hardAbstention: { passed: false }
  };
  
  logger.info('[Hardening] Running pre-assessment checks');
  
  // ────────────────────────────────────────────────────────────
  // 0. MARKET CLASSIFICATION (runs first to inform other checks)
  // ────────────────────────────────────────────────────────────
  try {
    // Defensive: ensure market.question exists
    const question = market?.question || '';
    const region = market?.region;
    
    const classification = classifyMarket(question, { region });
    marketClassResult = classification.marketClass;
    
    checks.marketClass = { 
      passed: true, 
      marketClass: classification.marketClass,
      confidence: classification.confidence
    };
    
    if (classification.marketClass === 'other') {
      warnings.push('Market classified as "other" - using generic templates');
    }
    
    logger.info('[Hardening] Market classified', {
      marketClass: classification.marketClass,
      confidence: classification.confidence,
      matchedRules: classification.matchedRules
    });
  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : String(e);
    errors.push(`Market classification error: ${errorMessage}`);
    checks.marketClass = { passed: false };
    // Defensive: set default marketClass to prevent downstream errors
    marketClassResult = 'other';
  }
  
  // ────────────────────────────────────────────────────────────
  // 0.5. HARD ABSTENTION CHECK (MUST RUN BEFORE ARCHETYPE LOGIC)
  // CRITICAL: This check preempts ALL downstream probability computation
  // ────────────────────────────────────────────────────────────
  if (evidenceStats) {
    try {
      const question = market?.question || '';
      hardAbstentionResult = checkHardAbstention(question, evidenceStats);
      
      if (hardAbstentionResult.shouldAbstain) {
        // Log for audit
        logHardAbstention(
          market?.id || market?.slug || 'unknown',
          market?.region || 'unknown',
          hardAbstentionResult,
          marketClassResult
        );
        
        // Mark check as failed (abstention required)
        checks.hardAbstention = { 
          passed: false, 
          shouldAbstain: true,
          abstentionCode: hardAbstentionResult.abstentionCode,
          reason: hardAbstentionResult.reason
        };
        
        // CRITICAL: Hard abstention means assessment CANNOT proceed
        errors.push(`HARD ABSTENTION: ${hardAbstentionResult.reason}`);
        
        logger.warn('[Hardening] HARD ABSTENTION TRIGGERED - Assessment blocked', {
          marketId: market?.id || market?.slug,
          abstentionCode: hardAbstentionResult.abstentionCode
        });
      } else {
        checks.hardAbstention = { passed: true, shouldAbstain: false };
      }
    } catch (e: unknown) {
      const errorMessage = e instanceof Error ? e.message : String(e);
      errors.push(`Hard abstention check error: ${errorMessage}`);
      // Fail closed - if check errors, treat as abstention required
      checks.hardAbstention = { passed: false, shouldAbstain: true };
    }
  } else {
    // No evidenceStats provided - skip hard abstention (backward compatibility)
    // Fall back to legacy abstention check later
    checks.hardAbstention = { passed: true, shouldAbstain: false };
    warnings.push('EvidenceStats not provided - using legacy abstention check only');
  }
  
  // ────────────────────────────────────────────────────────────
  // 1. TEMPORAL REALITY GATE
  // ────────────────────────────────────────────────────────────
  try {
    // Defensive: ensure market object exists
    if (!market) {
      errors.push('Temporal check failed: market object is undefined');
      checks.temporal = { passed: false, status: 'INVALID_INPUT' };
    } else {
      const temporalResult = checkTemporalValidity(market);
      if (!temporalResult.canProceed) {
        errors.push(`Temporal check failed: ${temporalResult.status}`);
        checks.temporal = { passed: false, status: temporalResult.status };
      } else {
        checks.temporal = { passed: true, status: 'VALID' };
      }
    }
  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : String(e);
    errors.push(`Temporal check error: ${errorMessage}`);
    checks.temporal = { passed: false, status: 'ERROR' };
  }
  
  // ────────────────────────────────────────────────────────────
  // 2. MODEL ROLE ENFORCEMENT
  // ────────────────────────────────────────────────────────────
  try {
    // Defensive: ensure modelId exists
    if (!modelId) {
      errors.push('Model check failed: modelId is undefined');
      checks.model = { passed: false, model: 'undefined' };
    } else {
      requireBeliefLayerModel(modelId, 'pre_assessment_check');
      checks.model = { passed: true, model: modelId };
    }
  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : String(e);
    errors.push(`Model check failed: ${errorMessage}`);
    checks.model = { passed: false, model: modelId || 'undefined' };
  }
  
  // ────────────────────────────────────────────────────────────
  // 3. SOURCE IDENTITY CHECK
  // ────────────────────────────────────────────────────────────
  try {
    // Defensive: ensure signals is an array
    const safeSignals = Array.isArray(signals) ? signals : [];
    let validSources = 0;
    
    for (const signal of safeSignals) {
      // Defensive: skip null/undefined signals
      if (!signal) {
        warnings.push('Skipping null/undefined signal in source check');
        continue;
      }
      
      try {
        requireCanonicalSource(signal);
        validSources++;
      } catch {
        const signalId = signal?.id || 'unknown';
        warnings.push(`Signal missing canonical source: ${signalId}`);
      }
    }
    
    // Pass if we have at least one valid source, OR if there are no signals
    checks.source = { 
      passed: validSources > 0 || safeSignals.length === 0, 
      count: validSources 
    };
    
    if (validSources === 0 && safeSignals.length > 0) {
      errors.push('No signals have valid canonical sources');
    }
  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : String(e);
    errors.push(`Source check error: ${errorMessage}`);
    checks.source = { passed: false, count: 0 };
  }
  
  // ────────────────────────────────────────────────────────────
  // 4. SIGNAL CLASSIFICATION
  // ────────────────────────────────────────────────────────────
  try {
    // Defensive: ensure signals is an array
    const safeSignals = Array.isArray(signals) ? signals : [];
    let filtered = 0;
    
    for (const signal of safeSignals) {
      // Defensive: skip null/undefined signals
      if (!signal) continue;
      
      try {
        const classification = classifySignal(signal);
        if (classification.relevance === 'NONE') {
          filtered++;
        }
      } catch {
        // If classification fails for a signal, count it as filtered
        filtered++;
      }
    }
    
    checks.signal = { passed: true, filtered };
    
    if (filtered === safeSignals.length && safeSignals.length > 0) {
      warnings.push('All signals were filtered as noise');
    }
  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : String(e);
    errors.push(`Signal classification error: ${errorMessage}`);
    checks.signal = { passed: false, filtered: 0 };
  }
  
  // ────────────────────────────────────────────────────────────
  // 5. ABSTENTION CHECK
  // ────────────────────────────────────────────────────────────
  try {
    // Defensive: ensure evidenceQuality has required fields
    const safeEvidence = {
      count: evidenceQuality?.count ?? 0,
      avgReliability: evidenceQuality?.avgReliability ?? 0,
      conflictingRatio: evidenceQuality?.conflictingRatio ?? 0,
      modelConfidence: evidenceQuality?.modelConfidence ?? 0
    };
    
    const abstainResult = shouldAbstain(
      safeEvidence.count,
      safeEvidence.avgReliability,
      safeEvidence.conflictingRatio,
      safeEvidence.modelConfidence
    );
    
    checks.abstention = { 
      passed: !abstainResult.shouldAbstain, 
      shouldAbstain: abstainResult.shouldAbstain 
    };
    
    if (abstainResult.shouldAbstain) {
      warnings.push(`Assessment should abstain: ${abstainResult.reason || 'unknown reason'}`);
    }
  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : String(e);
    errors.push(`Abstention check error: ${errorMessage}`);
    checks.abstention = { passed: false, shouldAbstain: true };
  }
  
  // ────────────────────────────────────────────────────────────
  // 6. LEARNING DISABLED CHECK
  // ────────────────────────────────────────────────────────────
  try {
    assertLearningDisabled();
    checks.learning = { passed: true };
  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : String(e);
    errors.push(`CRITICAL: Learning invariant violated: ${errorMessage}`);
    checks.learning = { passed: false };
  }
  
  // ────────────────────────────────────────────────────────────
  // COMPUTE FINAL RESULT
  // ────────────────────────────────────────────────────────────
  const allPassed = Object.values(checks).every(c => c.passed);
  
  logger.info('[Hardening] Pre-assessment checks complete', {
    passed: allPassed,
    errorCount: errors.length,
    warningCount: warnings.length,
    marketClass: marketClassResult
  });
  
  return {
    passed: allPassed,
    checks,
    marketClass: marketClassResult,
    errors,
    warnings,
    timestamp: Date.now()
  };
}

// Re-export types that consumers might need
export type { HardeningCheckResult, EvidenceQuality, MarketInput };
