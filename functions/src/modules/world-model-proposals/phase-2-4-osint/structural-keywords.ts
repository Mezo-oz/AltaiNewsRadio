/**
 * PHASE 2.4 - STRUCTURAL KEYWORDS ALLOW-LIST
 * 
 * Simple keyword matching for structural event detection.
 * 
 * ⚠️ HARD CONSTRAINTS:
 * - NO NLP
 * - NO inference
 * - NO regex beyond simple includes()
 * - ONLY exact keyword matching
 * 
 * @version 2.4.0
 * @phase 2.4
 */

// ═══════════════════════════════════════════════════════════════════════════════
// ALLOW-LIST (EXACT FROM SPEC)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Structural keywords that trigger proposal generation.
 * EXACT list from spec - do not add without explicit approval.
 */
export const STRUCTURAL_KEYWORDS: readonly string[] = [
  'appoints',
  'dismisses',
  'resigns',
  'assumes office',
  'forms government'
] as const;

// ═══════════════════════════════════════════════════════════════════════════════
// KEYWORD CHECKING
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Check if headline contains any structural keyword.
 * 
 * Simple case-insensitive string matching only.
 * NO NLP, NO inference, NO regex.
 * 
 * @param headline - Headline text to check
 * @returns true if any keyword found, false otherwise
 */
export function containsStructuralKeyword(headline: string): boolean {
  if (!headline || typeof headline !== 'string') {
    return false;
  }
  
  const lowerHeadline = headline.toLowerCase();
  
  for (const keyword of STRUCTURAL_KEYWORDS) {
    if (lowerHeadline.includes(keyword.toLowerCase())) {
      return true;
    }
  }
  
  return false;
}

/**
 * Get the first matching structural keyword from headline.
 * Returns null if no match found.
 * 
 * @param headline - Headline text to check
 * @returns Matched keyword or null
 */
export function getMatchedKeyword(headline: string): string | null {
  if (!headline || typeof headline !== 'string') {
    return null;
  }
  
  const lowerHeadline = headline.toLowerCase();
  
  for (const keyword of STRUCTURAL_KEYWORDS) {
    if (lowerHeadline.includes(keyword.toLowerCase())) {
      return keyword;
    }
  }
  
  return null;
}

/**
 * Detect likely role from matched keyword.
 * Simple heuristic for V1 - no NLP.
 * 
 * @param keyword - Matched structural keyword
 * @returns Detected role type or 'unknown'
 */
export function detectRoleType(keyword: string): string {
  const k = keyword.toLowerCase();
  
  if (k === 'appoints' || k === 'assumes office') {
    return 'appointed';
  }
  
  if (k === 'dismisses' || k === 'resigns') {
    return 'removed';
  }
  
  if (k === 'forms government') {
    return 'government_formation';
  }
  
  return 'unknown';
}
