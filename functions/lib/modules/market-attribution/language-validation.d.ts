/**
 * MARKET SIGNAL ATTRIBUTION - LANGUAGE VALIDATION
 *
 * Guards against trading language in user-facing content.
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * FORBIDDEN TERMS - MUST NOT APPEAR IN ANY USER-FACING TEXT
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * - buy, sell, trade, bet
 * - undervalued, overvalued
 * - alpha, edge
 * - expected return, profit, loss
 * - position, execute, order
 * - size, stake, wager
 * - long, short
 * - entry, exit, target, stop, limit
 *
 * @version 1.0.0
 */
export interface LanguageValidationResult {
    /**
     * True if text passes validation (no forbidden terms).
     */
    valid: boolean;
    /**
     * List of forbidden terms found in text.
     */
    violations: string[];
    /**
     * Original text that was validated.
     */
    text: string;
}
/**
 * Check if text contains any forbidden trading terms.
 *
 * @param text - Text to validate
 * @returns True if text contains forbidden terms
 */
export declare function containsForbiddenTerms(text: string): boolean;
/**
 * Find all forbidden terms in text.
 *
 * @param text - Text to scan
 * @returns List of forbidden terms found
 */
export declare function findForbiddenTerms(text: string): string[];
/**
 * Validate text for trading language.
 *
 * Returns detailed validation result.
 *
 * @param text - Text to validate
 * @returns Validation result with violations list
 */
export declare function validateLanguage(text: string): LanguageValidationResult;
/**
 * Validate a rationale string for use in assessments.
 *
 * Rationales must be intelligence-framed, not trading-framed.
 *
 * ALLOWED:
 * - "Recent OSINT indicates increased military activity"
 * - "Source credibility assessment suggests high reliability"
 * - "Historical patterns support this likelihood"
 *
 * FORBIDDEN:
 * - "This is a good trade"
 * - "Market is undervalued"
 * - "Strong buy signal"
 *
 * @param rationale - Rationale text to validate
 * @returns Validation result
 */
export declare function validateRationale(rationale: string): LanguageValidationResult;
/**
 * Assert that rationale is valid.
 *
 * Throws if rationale contains forbidden terms.
 *
 * @param rationale - Rationale text to validate
 * @throws Error if rationale contains trading language
 */
export declare function assertValidRationale(rationale: string): void;
/**
 * Get suggested replacement for a forbidden term.
 *
 * @param term - Forbidden term
 * @returns Suggested replacement or undefined
 */
export declare function getSuggestedReplacement(term: string): string | undefined;
/**
 * Get all replacement suggestions for violations.
 *
 * @param violations - List of forbidden terms
 * @returns Map of term to suggested replacement
 */
export declare function getReplacementSuggestions(violations: string[]): Record<string, string | undefined>;
/**
 * Validate multiple text fields.
 *
 * @param texts - Map of field name to text value
 * @returns Map of field name to validation result
 */
export declare function validateMultiple(texts: Record<string, string>): Record<string, LanguageValidationResult>;
/**
 * Check if all texts pass validation.
 *
 * @param texts - Map of field name to text value
 * @returns True if all texts are valid
 */
export declare function allValid(texts: Record<string, string>): boolean;
//# sourceMappingURL=language-validation.d.ts.map