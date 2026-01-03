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

import { logger } from 'firebase-functions';

// ============================================================
// TYPES
// ============================================================

export type TemporalGuardStatus = 
  | 'VALID'                    // Market window is still open
  | 'MARKET_WINDOW_CLOSED'     // endDate has passed
  | 'QUESTION_YEAR_EXPIRED'    // Question references a past year
  | 'VOIDED';                  // Market is voided due to temporal expiry

export type TemporalVoidSource = 'END_DATE' | 'TEXT_INFERENCE';

export interface TemporalGuardResult {
  status: TemporalGuardStatus;
  canProceed: boolean;
  reason?: string;
  forcedProbability?: 0 | 100;  // Only set if market is expired
  forcedStatus?: 'VOIDED';      // Only set if market is expired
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

// ============================================================
// TEMPORAL BOUND EXTRACTION FROM QUESTION TEXT
// ============================================================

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
export function extractTemporalBound(question: string): TemporalBound | null {
  if (!question) return null;
  
  const q = question.toLowerCase();
  
  // ────────────────────────────────────────────────────────────
  // PATTERN 1: "before YYYY" - window closes at START of that year
  // Example: "before 2027" → expires Jan 1, 2027
  // ────────────────────────────────────────────────────────────
  const beforeYearMatch = q.match(/\bbefore\s+(\d{4})\b/i);
  if (beforeYearMatch) {
    const year = parseInt(beforeYearMatch[1], 10);
    // "Before 2027" means the event must happen before 2027 starts
    // So the window closes on Jan 1 of that year (UTC)
    return {
      upperBound: createUTCDate(year, 0, 1, 0, 0, 0), // Jan 1 of that year UTC
      inclusive: false,
      pattern: `before ${year}`,
      confidence: 'high'
    };
  }
  
  // ────────────────────────────────────────────────────────────
  // PATTERN 2: "before Month YYYY" - window closes at START of that month
  // Example: "before March 2026" → expires Mar 1, 2026
  // ────────────────────────────────────────────────────────────
  const beforeMonthYearMatch = q.match(/\bbefore\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{4})\b/i);
  if (beforeMonthYearMatch) {
    const monthName = beforeMonthYearMatch[1].toLowerCase();
    const year = parseInt(beforeMonthYearMatch[2], 10);
    const monthIndex = getMonthIndex(monthName);
    return {
      upperBound: createUTCDate(year, monthIndex, 1, 0, 0, 0),
      inclusive: false,
      pattern: `before ${monthName} ${year}`,
      confidence: 'high'
    };
  }
  
  // ────────────────────────────────────────────────────────────
  // PATTERN 3: "before Month Day YYYY" - window closes at START of that day
  // Example: "before March 31 2026" → expires Mar 31, 2026 00:00:00
  // ────────────────────────────────────────────────────────────
  const beforeFullDateMatch = q.match(/\bbefore\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i);
  if (beforeFullDateMatch) {
    const monthName = beforeFullDateMatch[1].toLowerCase();
    const day = parseInt(beforeFullDateMatch[2], 10);
    const year = parseInt(beforeFullDateMatch[3], 10);
    const monthIndex = getMonthIndex(monthName);
    return {
      upperBound: createUTCDate(year, monthIndex, day, 0, 0, 0),
      inclusive: false,
      pattern: `before ${monthName} ${day} ${year}`,
      confidence: 'high'
    };
  }
  
  // ────────────────────────────────────────────────────────────
  // PATTERN 4: "by Month Day YYYY" - window closes at END of that day
  // Example: "by March 31 2026" → expires Mar 31, 2026 23:59:59
  // ────────────────────────────────────────────────────────────
  const byFullDateMatch = q.match(/\bby\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i);
  if (byFullDateMatch) {
    const monthName = byFullDateMatch[1].toLowerCase();
    const day = parseInt(byFullDateMatch[2], 10);
    const year = parseInt(byFullDateMatch[3], 10);
    const monthIndex = getMonthIndex(monthName);
    return {
      upperBound: createUTCDate(year, monthIndex, day, 23, 59, 59),
      inclusive: true,
      pattern: `by ${monthName} ${day} ${year}`,
      confidence: 'high'
    };
  }
  
  // ────────────────────────────────────────────────────────────
  // PATTERN 5: "by Month YYYY" - window closes at END of that month
  // Example: "by March 2026" → expires Mar 31, 2026 23:59:59
  // ────────────────────────────────────────────────────────────
  const byMonthYearMatch = q.match(/\bby\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{4})\b/i);
  if (byMonthYearMatch) {
    const monthName = byMonthYearMatch[1].toLowerCase();
    const year = parseInt(byMonthYearMatch[2], 10);
    const monthIndex = getMonthIndex(monthName);
    // Last day of month (UTC)
    const lastDay = getLastDayOfMonthUTC(year, monthIndex);
    return {
      upperBound: createUTCDate(year, monthIndex, lastDay, 23, 59, 59),
      inclusive: true,
      pattern: `by ${monthName} ${year}`,
      confidence: 'high'
    };
  }
  
  // ────────────────────────────────────────────────────────────
  // PATTERN 6: "in YYYY" - window closes at END of that year
  // Example: "in 2025" → expires Dec 31, 2025 23:59:59
  // ────────────────────────────────────────────────────────────
  const inYearMatch = q.match(/\bin\s+(\d{4})\b/i);
  if (inYearMatch) {
    const year = parseInt(inYearMatch[1], 10);
    return {
      upperBound: createUTCDate(year, 11, 31, 23, 59, 59), // Dec 31 of that year UTC
      inclusive: true,
      pattern: `in ${year}`,
      confidence: 'high'
    };
  }
  
  // ────────────────────────────────────────────────────────────
  // PATTERN 7: "in Month YYYY" - window closes at END of that month
  // Example: "in June 2026" → expires Jun 30, 2026 23:59:59
  // ────────────────────────────────────────────────────────────
  const inMonthYearMatch = q.match(/\bin\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{4})\b/i);
  if (inMonthYearMatch) {
    const monthName = inMonthYearMatch[1].toLowerCase();
    const year = parseInt(inMonthYearMatch[2], 10);
    const monthIndex = getMonthIndex(monthName);
    const lastDay = getLastDayOfMonthUTC(year, monthIndex);
    return {
      upperBound: createUTCDate(year, monthIndex, lastDay, 23, 59, 59),
      inclusive: true,
      pattern: `in ${monthName} ${year}`,
      confidence: 'high'
    };
  }
  
  // ────────────────────────────────────────────────────────────
  // PATTERN 8: "through YYYY" / "until end of YYYY" - window closes at END of that year
  // Example: "through 2026" → expires Dec 31, 2026 23:59:59
  // ────────────────────────────────────────────────────────────
  const throughYearMatch = q.match(/\b(?:through|until\s+(?:the\s+)?end\s+of)\s+(\d{4})\b/i);
  if (throughYearMatch) {
    const year = parseInt(throughYearMatch[1], 10);
    return {
      upperBound: createUTCDate(year, 11, 31, 23, 59, 59),
      inclusive: true,
      pattern: `through ${year}`,
      confidence: 'high'
    };
  }
  
  // ────────────────────────────────────────────────────────────
  // PATTERN 9: "end of YYYY" - window closes at END of that year
  // Example: "end of 2025" → expires Dec 31, 2025 23:59:59
  // ────────────────────────────────────────────────────────────
  const endOfYearMatch = q.match(/\bend\s+of\s+(\d{4})\b/i);
  if (endOfYearMatch) {
    const year = parseInt(endOfYearMatch[1], 10);
    return {
      upperBound: createUTCDate(year, 11, 31, 23, 59, 59),
      inclusive: true,
      pattern: `end of ${year}`,
      confidence: 'high'
    };
  }
  
  // ────────────────────────────────────────────────────────────
  // PATTERN 10: "YYYY?" at end of question - window closes at END of that year
  // Example: "Will X happen in 2025?" → expires Dec 31, 2025
  // ────────────────────────────────────────────────────────────
  const questionYearMatch = question.match(/(\d{4})\s*\??\s*$/);
  if (questionYearMatch) {
    const year = parseInt(questionYearMatch[1], 10);
    return {
      upperBound: createUTCDate(year, 11, 31, 23, 59, 59),
      inclusive: true,
      pattern: `${year} (end of question)`,
      confidence: 'medium'
    };
  }
  
  // ────────────────────────────────────────────────────────────
  // PATTERN 11: Standalone year reference (last resort, lower confidence)
  // Only match if it's clearly a prediction year (2024-2030)
  // ────────────────────────────────────────────────────────────
  const standaloneYearMatch = q.match(/\b(202[4-9]|2030)\b/);
  if (standaloneYearMatch) {
    const year = parseInt(standaloneYearMatch[1], 10);
    return {
      upperBound: createUTCDate(year, 11, 31, 23, 59, 59),
      inclusive: true,
      pattern: `${year} (standalone)`,
      confidence: 'low'
    };
  }
  
  return null;
}

/**
 * Convert month name to zero-indexed month number.
 */
function getMonthIndex(monthName: string): number {
  const months: Record<string, number> = {
    january: 0, february: 1, march: 2, april: 3,
    may: 4, june: 5, july: 6, august: 7,
    september: 8, october: 9, november: 10, december: 11
  };
  return months[monthName.toLowerCase()] ?? 0;
}

/**
 * Create a UTC date from components.
 * 
 * CRITICAL: All temporal comparisons MUST use UTC to avoid timezone drift.
 * Firebase Functions run in various timezones, and endDate fields may be
 * stored as ISO strings (UTC). Using local time would cause inconsistent
 * behavior across deployments and comparison mismatches.
 */
function createUTCDate(
  year: number, 
  month: number, 
  day: number, 
  hour: number = 0, 
  minute: number = 0, 
  second: number = 0
): Date {
  return new Date(Date.UTC(year, month, day, hour, minute, second));
}

/**
 * Get the last day of a month (in UTC).
 */
function getLastDayOfMonthUTC(year: number, month: number): number {
  // Create date for first day of NEXT month, then go back one day
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/**
 * Parse end date string into Date object.
 * Handles ISO format and common date strings.
 */
function parseEndDate(endDate: string | undefined): Date | null {
  if (!endDate) return null;
  
  try {
    const parsed = new Date(endDate);
    if (isNaN(parsed.getTime())) return null;
    return parsed;
  } catch {
    return null;
  }
}

// ============================================================
// MAIN GUARD FUNCTION
// ============================================================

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
export function checkTemporalValidity(
  market: {
    question?: string;
    endDate?: string;
    id?: string;
    slug?: string;
  },
  options: {
    /** Override current date for testing */
    referenceDate?: Date;
    /** Allow buffer days after expiry before marking expired (default: 0) */
    bufferDays?: number;
    /** Force strict mode - no buffer */
    strict?: boolean;
  } = {}
): TemporalGuardResult {
  const now = options.referenceDate || new Date();
  const bufferMs = options.strict ? 0 : ((options.bufferDays ?? 0) * 24 * 60 * 60 * 1000);
  
  const metadata: TemporalGuardResult['metadata'] = {
    currentDate: now.toISOString(),
    checkTimestamp: Date.now()
  };
  
  // ────────────────────────────────────────────────────────────
  // RULE 1: endDate ALWAYS wins
  // If endDate exists, use it exclusively - NO text parsing
  // ────────────────────────────────────────────────────────────
  const endDate = parseEndDate(market.endDate);
  if (endDate) {
    metadata.endDate = market.endDate;
    
    // Add buffer if configured
    const effectiveEndDate = new Date(endDate.getTime() + bufferMs);
    
    if (now > effectiveEndDate) {
      // Market window has closed
      logger.info('[TemporalGuard] VOIDING via END_DATE', {
        marketId: market.id || market.slug,
        endDate: market.endDate,
        now: now.toISOString(),
        temporalVoidSource: 'END_DATE'
      });
      
      metadata.temporalVoidSource = 'END_DATE';
      
      return {
        status: 'VOIDED',
        canProceed: false,
        reason: `Market end date (${market.endDate}) has passed. Market is VOIDED.`,
        forcedProbability: 0,
        forcedStatus: 'VOIDED',
        suggestedResolution: {
          probability: 0,
          resolutionReason: `Market window closed on ${market.endDate}. Status set to VOIDED. LLM call blocked.`
        },
        metadata
      };
    }
    
    // endDate exists but hasn't passed - market is VALID
    // Do NOT proceed to text parsing
    return {
      status: 'VALID',
      canProceed: true,
      metadata
    };
  }
  
  // ────────────────────────────────────────────────────────────
  // RULE 2: Text parsing ONLY if endDate is missing
  // ────────────────────────────────────────────────────────────
  const question = market.question || '';
  const temporalBound = extractTemporalBound(question);
  
  if (temporalBound) {
    metadata.parsedUpperBound = temporalBound.upperBound.toISOString();
    metadata.parsedYear = temporalBound.upperBound.getFullYear();
    
    // Add buffer if configured
    const effectiveUpperBound = new Date(temporalBound.upperBound.getTime() + bufferMs);
    
    // ────────────────────────────────────────────────────────────
    // RULE 3: Text parsing must infer a CLOSED interval
    // ────────────────────────────────────────────────────────────
    if (now > effectiveUpperBound) {
      // Window has CLOSED
      logger.info('[TemporalGuard] VOIDING via TEXT_INFERENCE', {
        marketId: market.id || market.slug,
        question: question.substring(0, 100),
        pattern: temporalBound.pattern,
        upperBound: temporalBound.upperBound.toISOString(),
        now: now.toISOString(),
        confidence: temporalBound.confidence,
        temporalVoidSource: 'TEXT_INFERENCE'
      });
      
      metadata.temporalVoidSource = 'TEXT_INFERENCE';
      
      return {
        status: 'VOIDED',
        canProceed: false,
        reason: `Market temporal window (${temporalBound.pattern}) has closed. Market is VOIDED.`,
        forcedProbability: 0,
        forcedStatus: 'VOIDED',
        suggestedResolution: {
          probability: 0,
          resolutionReason: `Market window "${temporalBound.pattern}" closed on ${temporalBound.upperBound.toISOString()}. Status set to VOIDED. LLM call blocked.`
        },
        metadata
      };
    }
    
    // Window is still open
    logger.debug('[TemporalGuard] Window still open', {
      marketId: market.id || market.slug,
      pattern: temporalBound.pattern,
      upperBound: temporalBound.upperBound.toISOString(),
      now: now.toISOString()
    });
  }
  
  // All checks passed - market is temporally valid
  return {
    status: 'VALID',
    canProceed: true,
    metadata
  };
}

// ============================================================
// CONVENIENCE FUNCTIONS
// ============================================================

/**
 * Simple boolean check - is the market still valid for assessment?
 */
export function isMarketTemporallyValid(market: { question?: string; endDate?: string }): boolean {
  return checkTemporalValidity(market).canProceed;
}

/**
 * Check and throw if market is not valid.
 * Use at the top of assessment functions.
 */
export function requireTemporalValidity(
  market: { question?: string; endDate?: string; id?: string; slug?: string }
): void {
  const result = checkTemporalValidity(market);
  
  if (!result.canProceed) {
    const error = new Error(`Temporal validity check failed: ${result.reason}`);
    (error as any).code = result.status;
    (error as any).temporalGuardResult = result;
    throw error;
  }
}

/**
 * Get the appropriate response for a past-dated market.
 * Use when handling rejected assessments gracefully.
 */
export function createPastDatedMarketResponse(
  guardResult: TemporalGuardResult,
  market: { id?: string; slug?: string; question?: string }
): {
  ok: false;
  error: string;
  code: string;
  marketId: string | undefined;
  suggestion: string;
} {
  return {
    ok: false,
    error: guardResult.reason || 'Market window has closed',
    code: guardResult.status,
    marketId: market.id || market.slug,
    suggestion: guardResult.suggestedResolution?.resolutionReason || 
                'This market should be marked as resolved or archived.'
  };
}
