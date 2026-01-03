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
import type { HardeningCheckResult, EvidenceQuality, EvidenceStats, MarketInput } from './types';
import type { SignalPacket } from './signal-classifier';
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
export declare function runPreAssessmentHardeningChecks(market: MarketInput, modelId: string, signals: SignalPacket[], evidenceQuality: EvidenceQuality, evidenceStats?: EvidenceStats): HardeningCheckResult;
export type { HardeningCheckResult, EvidenceQuality, MarketInput };
//# sourceMappingURL=run-pre-checks.d.ts.map