/**
 * FORBIDDEN LANGUAGE VALIDATOR
 *
 * Validates narrative outputs for probability language and other forbidden content.
 * Any narrative that fails validation must be rejected or flagged.
 *
 * DESIGN PRINCIPLE: Target probabilistic implications about outcomes,
 * not generic reasoning connectives. "Therefore" is fine in explanation;
 * "therefore a ceasefire will happen" is not.
 *
 * @version 1.1
 */
export interface ValidationViolation {
    pattern: string;
    match: string;
    location: string;
    severity: 'critical' | 'warning';
}
export interface ValidationResult {
    valid: boolean;
    violations: ValidationViolation[];
    criticalCount: number;
    warningCount: number;
    summary: string;
}
/**
 * Validate a single text field
 */
export declare function validateTextField(text: string, fieldName: string): ValidationViolation[];
/**
 * Validate full narrative output
 */
export declare function validateNarrative(narrative: {
    bluf?: string;
    deepAssessment?: {
        whereHaveWeSeenThisBefore?: string;
        whatsHappeningNow?: string;
        whyDoTheseIndicatorsMatter?: string;
        thingsThatCouldAlterThisAssessment?: string;
        whatWereWatching?: string;
    };
    missingData?: string[];
}): ValidationResult;
/**
 * Quick check if text contains any forbidden content (for use in retriever)
 */
export declare function containsForbiddenContent(text: string): {
    forbidden: boolean;
    violations: string[];
};
/**
 * Sanitize text by removing forbidden patterns (last resort)
 * Use only when regeneration has failed
 */
export declare function sanitizeText(text: string): string;
/**
 * Log validation result for audit
 */
export declare function logValidationResult(marketId: string, result: ValidationResult): void;
//# sourceMappingURL=forbidden-language-validator.d.ts.map