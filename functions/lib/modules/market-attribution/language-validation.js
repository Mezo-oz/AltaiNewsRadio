"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.containsForbiddenTerms = containsForbiddenTerms;
exports.findForbiddenTerms = findForbiddenTerms;
exports.validateLanguage = validateLanguage;
exports.validateRationale = validateRationale;
exports.assertValidRationale = assertValidRationale;
exports.getSuggestedReplacement = getSuggestedReplacement;
exports.getReplacementSuggestions = getReplacementSuggestions;
exports.validateMultiple = validateMultiple;
exports.allValid = allValid;
const types_1 = require("./types");
// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Check if text contains any forbidden trading terms.
 *
 * @param text - Text to validate
 * @returns True if text contains forbidden terms
 */
function containsForbiddenTerms(text) {
    const lowerText = text.toLowerCase();
    for (const term of types_1.FORBIDDEN_TERMS) {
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
function findForbiddenTerms(text) {
    const lowerText = text.toLowerCase();
    const found = [];
    for (const term of types_1.FORBIDDEN_TERMS) {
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
function validateLanguage(text) {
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
function validateRationale(rationale) {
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
function assertValidRationale(rationale) {
    const result = validateRationale(rationale);
    if (!result.valid) {
        throw new Error(`Rationale contains forbidden trading language: ${result.violations.join(', ')}. ` +
            `Rationales must be intelligence-framed, not trading-framed.`);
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
const REPLACEMENT_SUGGESTIONS = {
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
function getSuggestedReplacement(term) {
    return REPLACEMENT_SUGGESTIONS[term.toLowerCase()];
}
/**
 * Get all replacement suggestions for violations.
 *
 * @param violations - List of forbidden terms
 * @returns Map of term to suggested replacement
 */
function getReplacementSuggestions(violations) {
    const suggestions = {};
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
function validateMultiple(texts) {
    const results = {};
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
function allValid(texts) {
    for (const text of Object.values(texts)) {
        if (containsForbiddenTerms(text)) {
            return false;
        }
    }
    return true;
}
//# sourceMappingURL=language-validation.js.map