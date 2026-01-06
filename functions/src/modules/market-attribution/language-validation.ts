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

import { FORBIDDEN_TERMS, ForbiddenTerm } from './types';

// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION RESULT
// ═══════════════════════════════════════════════════════════════════════════════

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

// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Check if text contains any forbidden trading terms.
 * 
 * @param text - Text to validate
 * @returns True if text contains forbidden terms
 */
export function containsForbiddenTerms(text: string): boolean {
  const lowerText = text.toLowerCase();
  
  for (const term of FORBIDDEN_TERMS) {
    // Use word boundary matching to avoid false positives
    // e.g., "probability" should not match "buy"
    const regex = new RegExp(`\\b${term}\\b`, 'i');
    if (regex.test(lowerText)) {
      return true;
    }
  }
  
  return false;
}

/**
 * Find all forbidden terms in text.
 * 
 * @param text - Text to scan
 * @returns List of forbidden terms found
 */
export function findForbiddenTerms(text: string): string[] {
  const lowerText = text.toLowerCase();
  const found: string[] = [];
  
  for (const term of FORBIDDEN_TERMS) {
    const regex = new RegExp(`\\b${term}\\b`, 'i');
    if (regex.test(lowerText)) {
      found.push(term);
    }
  }
  
  return found;
}

/**
 * Validate text for trading language.
 * 
 * Returns detailed validation result.
 * 
 * @param text - Text to validate
 * @returns Validation result with violations list
 */
export function validateLanguage(text: string): LanguageValidationResult {
  const violations = findForbiddenTerms(text);
  
  return {
    valid: violations.length === 0,
    violations,
    text
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// RATIONALE VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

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
export function validateRationale(rationale: string): LanguageValidationResult {
  return validateLanguage(rationale);
}

/**
 * Assert that rationale is valid.
 * 
 * Throws if rationale contains forbidden terms.
 * 
 * @param rationale - Rationale text to validate
 * @throws Error if rationale contains trading language
 */
export function assertValidRationale(rationale: string): void {
  const result = validateRationale(rationale);
  
  if (!result.valid) {
    throw new Error(
      `Rationale contains forbidden trading language: ${result.violations.join(', ')}. ` +
      `Rationales must be intelligence-framed, not trading-framed.`
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONTENT SANITIZATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Replacement map for common trading terms.
 * 
 * Used to suggest intelligence-framed alternatives.
 */
const REPLACEMENT_SUGGESTIONS: Record<string, string> = {
  'buy': 'supports YES direction',
  'sell': 'supports NO direction',
  'trade': 'assessment',
  'bet': 'assessment',
  'undervalued': 'probability may be lower than indicated',
  'overvalued': 'probability may be higher than indicated',
  'alpha': 'divergence',
  'edge': 'analytical insight',
  'profit': 'outcome',
  'loss': 'outcome',
  'position': 'assessment',
  'long': 'YES direction',
  'short': 'NO direction'
};

/**
 * Get suggested replacement for a forbidden term.
 * 
 * @param term - Forbidden term
 * @returns Suggested replacement or undefined
 */
export function getSuggestedReplacement(term: string): string | undefined {
  return REPLACEMENT_SUGGESTIONS[term.toLowerCase()];
}

/**
 * Get all replacement suggestions for violations.
 * 
 * @param violations - List of forbidden terms
 * @returns Map of term to suggested replacement
 */
export function getReplacementSuggestions(
  violations: string[]
): Record<string, string | undefined> {
  const suggestions: Record<string, string | undefined> = {};
  
  for (const term of violations) {
    suggestions[term] = getSuggestedReplacement(term);
  }
  
  return suggestions;
}

// ═══════════════════════════════════════════════════════════════════════════════
// BATCH VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Validate multiple text fields.
 * 
 * @param texts - Map of field name to text value
 * @returns Map of field name to validation result
 */
export function validateMultiple(
  texts: Record<string, string>
): Record<string, LanguageValidationResult> {
  const results: Record<string, LanguageValidationResult> = {};
  
  for (const [field, text] of Object.entries(texts)) {
    results[field] = validateLanguage(text);
  }
  
  return results;
}

/**
 * Check if all texts pass validation.
 * 
 * @param texts - Map of field name to text value
 * @returns True if all texts are valid
 */
export function allValid(texts: Record<string, string>): boolean {
  for (const text of Object.values(texts)) {
    if (containsForbiddenTerms(text)) {
      return false;
    }
  }
  return true;
}
