/**
 * Temporal Validity Guard (V1 Hardening)
 *
 * CRITICAL: This guard MUST run BEFORE any LLM invocation or indicator evaluation.
 *
 * Purpose:
 * - Detect markets whose outcome window has already passed
 * - Force probability to 0 or 1 for expired markets
 * - Set status to VOIDED
 * - Prevent LLM calls on expired markets
 *
 * PRECEDENCE RULES:
 * 1. endDate field ALWAYS wins - if present, no text parsing
 * 2. Text parsing ONLY if endDate is null/undefined
 * 3. Text parsing must infer a CLOSED interval to void
 *
 * Detection methods:
 * 1. endDate field: If endDate < now, market window is closed
 * 2. Question text parsing: Extract temporal bounds and check if window CLOSED
 *
 * INVARIANT: If now > marketResolutionDate:
 * - Probability MUST be forced to 0 or 1
 * - Status MUST be set to VOIDED
 * - LLM MUST NOT be called
 *
 * @version 1.2
 */
export type TemporalGuardStatus = 'VALID' | 'MARKET_WINDOW_CLOSED' | 'QUESTION_YEAR_EXPIRED' | 'VOIDED';
export type TemporalVoidSource = 'END_DATE' | 'TEXT_INFERENCE';
export interface TemporalGuardResult {
    status: TemporalGuardStatus;
    canProceed: boolean;
    reason?: string;
    forcedProbability?: 0 | 100;
    forcedStatus?: 'VOIDED';
    suggestedResolution?: {
        probability: 0 | 100;
        resolutionReason: string;
    };
    metadata?: {
        endDate?: string;
        parsedYear?: number;
        parsedUpperBound?: string;
        currentDate: string;
        checkTimestamp: number;
        temporalVoidSource?: TemporalVoidSource;
    };
}
export interface TemporalBound {
    /** The upper bound date (market window closes after this) */
    upperBound: Date;
    /** Whether the bound is inclusive (e.g., "by Dec 31" includes Dec 31) */
    inclusive: boolean;
    /** Raw pattern matched */
    pattern: string;
    /** Confidence in the extraction */
    confidence: 'high' | 'medium' | 'low';
}
/**
 * Extract temporal upper bound from market question text.
 *
 * CRITICAL: Only returns a bound if we can confidently determine
 * when the market window CLOSES.
 *
 * Pattern handling:
 * - "in 2025" → window closes end of 2025 (Dec 31 2025 23:59:59)
 * - "by December 31 2025" → window closes Dec 31 2025
 * - "before 2026" → window closes at START of 2026 (Jan 1 2026 00:00:00)
 * - "before March 2025" → window closes at START of March 2025
 * - "through 2026" → window closes end of 2026
 * - "until 2026" → window closes start of 2026
 */
export declare function extractTemporalBound(question: string): TemporalBound | null;
/**
 * Check if a market's temporal window is still valid for assessment.
 *
 * CRITICAL: Call this BEFORE any LLM invocation or indicator evaluation.
 *
 * PRECEDENCE RULES:
 * 1. endDate ALWAYS wins - if present, do NOT perform text parsing
 * 2. Text parsing ONLY if endDate is null/undefined
 * 3. Text parsing must determine window is CLOSED to void
 *
 * @param market - Market object with question and optional endDate
 * @param options - Optional configuration
 * @returns TemporalGuardResult indicating if assessment can proceed
 */
export declare function checkTemporalValidity(market: {
    question?: string;
    endDate?: string;
    id?: string;
    slug?: string;
}, options?: {
    /** Override current date for testing */
    referenceDate?: Date;
    /** Allow buffer days after expiry before marking expired (default: 0) */
    bufferDays?: number;
    /** Force strict mode - no buffer */
    strict?: boolean;
}): TemporalGuardResult;
/**
 * Simple boolean check - is the market still valid for assessment?
 */
export declare function isMarketTemporallyValid(market: {
    question?: string;
    endDate?: string;
}): boolean;
/**
 * Check and throw if market is not valid.
 * Use at the top of assessment functions.
 */
export declare function requireTemporalValidity(market: {
    question?: string;
    endDate?: string;
    id?: string;
    slug?: string;
}): void;
/**
 * Get the appropriate response for a past-dated market.
 * Use when handling rejected assessments gracefully.
 */
export declare function createPastDatedMarketResponse(guardResult: TemporalGuardResult, market: {
    id?: string;
    slug?: string;
    question?: string;
}): {
    ok: false;
    error: string;
    code: string;
    marketId: string | undefined;
    suggestion: string;
};
//# sourceMappingURL=temporal-validity-guard.d.ts.map