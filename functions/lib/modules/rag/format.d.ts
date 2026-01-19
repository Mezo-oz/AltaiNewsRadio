/**
 * RAG FORMAT MODULE
 *
 * Formats retrieved documents into a context block for prompt injection.
 * Includes mandatory disclaimers that RAG content is NOT evidence.
 */
import { FormattedContext, RagResult } from './types';
/**
 * Format RAG results into a context block for prompt injection
 *
 * The block includes:
 * 1. Clear section header marking it as NON-AUTHORITATIVE
 * 2. Explicit disclaimer that content is NOT evidence
 * 3. Warning against using context for delta justification
 * 4. The actual context items
 *
 * @param ragResult - RAG retrieval result
 * @returns Formatted context block
 */
export declare function formatContextBlock(ragResult: RagResult): FormattedContext;
/**
 * Format RAG results into a minimal context block
 * For use when context should be even more minimized
 */
export declare function formatMinimalContextBlock(ragResult: RagResult): FormattedContext;
/**
 * Check if a delta rationale contains forbidden RAG citations
 *
 * @param rationale - The deltaRationale to check
 * @returns Array of violations found
 */
export declare function checkRagMisuse(rationale: string): string[];
//# sourceMappingURL=format.d.ts.map