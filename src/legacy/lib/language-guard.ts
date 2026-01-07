/**
 * LANGUAGE GUARD - FORBIDDEN TERM FILTER
 * 
 * Prevents trading-oriented language from appearing in the UI.
 * Altai is an intelligence platform, not a trading interface.
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ V1 NON-NEGOTIABLE: Intelligence-first, not trading-first
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * @module lib/language-guard
 */

// ═══════════════════════════════════════════════════════════════════════════════
// FORBIDDEN TERMS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Terms that must NEVER appear in user-facing UI.
 * These suggest trading advice, which Altai does not provide.
 */
export const FORBIDDEN_TERMS = [
  // Trading actions
  'buy',
  'sell',
  'trade',
  'bet',
  'wager',
  'stake',
  
  // Value judgments (trading context)
  'undervalued',
  'overvalued',
  'mispriced',
  'cheap',
  'expensive',
  
  // Trading edge language
  'alpha',
  'edge',
  'arbitrage',
  'opportunity',
  
  // Financial outcomes
  'profit',
  'loss',
  'pnl',
  'p&l',
  'roi',
  'return',
  'yield',
  
  // Position language
  'position',
  'size',
  'sizing',
  'allocation',
  'exposure',
  
  // Order language
  'execute',
  'order',
  'fill',
  'limit',
  'market order',
  
  // Direction bias language (trading context)
  'long',
  'short',
  'bullish',
  'bearish',
  
  // Timing language
  'entry',
  'exit',
  'timing',
  'when to',
  
  // Leverage
  'leverage',
  'margin',
  'collateral'
] as const;

// Pre-compile regex for performance
const FORBIDDEN_PATTERN = new RegExp(
  `\\b(${FORBIDDEN_TERMS.join('|')})\\b`,
  'gi'
);

// ═══════════════════════════════════════════════════════════════════════════════
// GUARD FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Check if a string contains forbidden trading terms.
 * 
 * @param text - Text to check
 * @returns true if forbidden terms found
 */
export function containsForbiddenTerms(text: string): boolean {
  if (!text) return false;
  return FORBIDDEN_PATTERN.test(text);
}

/**
 * Get list of forbidden terms found in text.
 * 
 * @param text - Text to check
 * @returns Array of forbidden terms found
 */
export function getForbiddenTerms(text: string): string[] {
  if (!text) return [];
  
  const matches = text.match(FORBIDDEN_PATTERN);
  if (!matches) return [];
  
  // Deduplicate and lowercase
  return [...new Set(matches.map(m => m.toLowerCase()))];
}

/**
 * Guard a string for UI rendering.
 * If forbidden terms are found, returns null and logs a warning (dev mode).
 * 
 * @param text - Text to guard
 * @param context - Context for logging (e.g., component name)
 * @returns Original text if clean, null if forbidden terms found
 */
export function guardText(text: string, context?: string): string | null {
  if (!text) return text;
  
  const forbidden = getForbiddenTerms(text);
  
  if (forbidden.length > 0) {
    // Dev-only warning to catch regressions early
    if (process.env.NODE_ENV === 'development') {
      console.warn(
        `[LanguageGuard] Blocked trading term${forbidden.length > 1 ? 's' : ''} detected${context ? ` in ${context}` : ''}:`,
        forbidden,
        '\nOriginal text:',
        text.substring(0, 100) + (text.length > 100 ? '...' : '')
      );
    }
    return null;
  }
  
  return text;
}

/**
 * Guard an array of strings, filtering out any with forbidden terms.
 * 
 * @param texts - Array of texts to guard
 * @param context - Context for logging
 * @returns Filtered array with only clean texts
 */
export function guardTextArray(texts: string[], context?: string): string[] {
  return texts.filter(text => guardText(text, context) !== null);
}

/**
 * Dev-only inline check with warning.
 * Use this for quick checks without blocking rendering.
 * 
 * @param text - Text to check
 * @param context - Context for logging
 * @returns true if blocked terms found (and logs warning in dev)
 * 
 * @example
 * if (warnIfBlocked(rationale, 'AssessmentCard')) {
 *   // Handle blocked content
 * }
 */
export function warnIfBlocked(text: string, context?: string): boolean {
  if (!text) return false;
  
  const forbidden = getForbiddenTerms(text);
  
  if (forbidden.length > 0) {
    if (process.env.NODE_ENV === 'development') {
      console.warn(
        `[LanguageGuard] Blocked trading term${forbidden.length > 1 ? 's' : ''} detected${context ? ` in ${context}` : ''}:`,
        forbidden
      );
    }
    return true;
  }
  
  return false;
}

// ═══════════════════════════════════════════════════════════════════════════════
// INTELLIGENCE VOCABULARY (PREFERRED TERMS)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Preferred intelligence-first vocabulary.
 * Use these instead of trading terms.
 */
export const INTELLIGENCE_VOCABULARY = {
  // Assessment language (not trading)
  ASSESSMENT: 'assessment',
  LIKELIHOOD: 'likelihood',
  PROBABILITY: 'probability',
  DIRECTION: 'direction',
  
  // Confidence (not edge)
  CONFIDENCE: 'confidence',
  CERTAINTY: 'certainty',
  UNCERTAINTY: 'uncertainty',
  
  // Analysis (not opportunity)
  ANALYSIS: 'analysis',
  ESTIMATE: 'estimate',
  FORECAST: 'forecast',
  
  // Evidence (not signal)
  EVIDENCE: 'evidence',
  SOURCES: 'sources',
  REPORTING: 'reporting',
  
  // Handoff language
  VIEW_ON_POLYMARKET: 'View on Polymarket',
  HANDOFF_VIA_ALTAI: 'via Altai',
} as const;
