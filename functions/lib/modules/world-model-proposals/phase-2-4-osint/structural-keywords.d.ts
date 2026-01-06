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
/**
 * Structural keywords that trigger proposal generation.
 * EXACT list from spec - do not add without explicit approval.
 */
export declare const STRUCTURAL_KEYWORDS: readonly string[];
/**
 * Check if headline contains any structural keyword.
 *
 * Simple case-insensitive string matching only.
 * NO NLP, NO inference, NO regex.
 *
 * @param headline - Headline text to check
 * @returns true if any keyword found, false otherwise
 */
export declare function containsStructuralKeyword(headline: string): boolean;
/**
 * Get the first matching structural keyword from headline.
 * Returns null if no match found.
 *
 * @param headline - Headline text to check
 * @returns Matched keyword or null
 */
export declare function getMatchedKeyword(headline: string): string | null;
/**
 * Detect likely role from matched keyword.
 * Simple heuristic for V1 - no NLP.
 *
 * @param keyword - Matched structural keyword
 * @returns Detected role type or 'unknown'
 */
export declare function detectRoleType(keyword: string): string;
//# sourceMappingURL=structural-keywords.d.ts.map