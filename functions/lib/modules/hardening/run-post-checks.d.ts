/**
 * Post-Assessment Hardening Checks
 *
 * Orchestrates all hardening checks that run AFTER an assessment.
 *
 * INVARIANT: All checks are audit-only (do not block by default)
 * INVARIANT: All failures are logged
 * INVARIANT: This module does NOT re-export types to avoid circular deps
 *
 * @version 1.0
 */
import type { PostAssessmentCheckResult } from './types';
/**
 * Run post-assessment consistency checks.
 *
 * These checks validate that the assessment output is internally consistent.
 * They do NOT modify the assessment - only flag issues.
 *
 * @param narrative - The generated narrative text
 * @param probability - The computed probability (0-100)
 * @returns PostAssessmentCheckResult with pass/fail status
 */
export declare function runPostAssessmentHardeningChecks(narrative: string, probability: number): PostAssessmentCheckResult;
export type { PostAssessmentCheckResult };
//# sourceMappingURL=run-post-checks.d.ts.map