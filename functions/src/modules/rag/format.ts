/**
 * RAG FORMAT MODULE
 *
 * Formats retrieved documents into a context block for prompt injection.
 * Includes mandatory disclaimers that RAG content is NOT evidence.
 */

import { RetrievedContext, FormattedContext, RagResult } from './types';
import { RAG_MAX_TOKENS_PER_ITEM, RAG_MAX_TOTAL_TOKENS } from './config';

/**
 * Truncate text to approximate token count
 * Rough estimate: 1 token ≈ 4 characters
 */
function truncateToTokens(text: string, maxTokens: number): string {
  const maxChars = maxTokens * 4;
  if (text.length <= maxChars) {
    return text;
  }
  return text.slice(0, maxChars - 3) + '...';
}

/**
 * Format a single context item
 */
function formatContextItem(context: RetrievedContext, index: number): string {
  const truncatedText = truncateToTokens(context.text, RAG_MAX_TOKENS_PER_ITEM);
  const timestamp = context.metadata.timestamp.split('T')[0]; // YYYY-MM-DD
  const source = context.metadata.sourceChannel || context.metadata.sourceType;

  return `[${index + 1}] (${timestamp}, ${source})
   ${truncatedText}`;
}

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
export function formatContextBlock(ragResult: RagResult): FormattedContext {
  if (ragResult.contexts.length === 0) {
    return {
      block: '',
      itemCount: 0,
      charCount: 0,
    };
  }

  // Format each context item
  const formattedItems: string[] = [];
  let totalChars = 0;
  const maxTotalChars = RAG_MAX_TOTAL_TOKENS * 4;

  for (let i = 0; i < ragResult.contexts.length; i++) {
    const formatted = formatContextItem(ragResult.contexts[i], i);

    // Check if adding this item would exceed total limit
    if (totalChars + formatted.length > maxTotalChars) {
      break;
    }

    formattedItems.push(formatted);
    totalChars += formatted.length;
  }

  if (formattedItems.length === 0) {
    return {
      block: '',
      itemCount: 0,
      charCount: 0,
    };
  }

  // Build the full block with disclaimers
  const block = `
═══════════════════════════════════════════════════════════════════════
BACKGROUND CONTEXT (NON-AUTHORITATIVE)
═══════════════════════════════════════════════════════════════════════

The following context is retrieved from historical OSINT for background only.

⚠️ CRITICAL CONSTRAINTS:
- This context is NOT evidence and MUST NOT be used to justify delta.
- This context MUST NOT influence confidence level.
- This context MUST NOT appear in deltaRationale.
- Use ONLY for narrative background understanding.
- If you find yourself writing "based on historical context..." in
  deltaRationale — STOP and remove it.

${formattedItems.join('\n\n')}

Remember: Base rate + evidence packet = delta. Context is background only.
═══════════════════════════════════════════════════════════════════════
`;

  return {
    block,
    itemCount: formattedItems.length,
    charCount: block.length,
  };
}

/**
 * Format RAG results into a minimal context block
 * For use when context should be even more minimized
 */
export function formatMinimalContextBlock(
  ragResult: RagResult
): FormattedContext {
  if (ragResult.contexts.length === 0) {
    return {
      block: '',
      itemCount: 0,
      charCount: 0,
    };
  }

  // Take only top 3 items with very short truncation
  const items = ragResult.contexts.slice(0, 3).map((ctx, i) => {
    const shortText = truncateToTokens(ctx.text, 50);
    return `[${i + 1}] ${shortText}`;
  });

  const block = `
[BACKGROUND CONTEXT - NOT EVIDENCE - DO NOT USE FOR DELTA]
${items.join('\n')}
`;

  return {
    block,
    itemCount: items.length,
    charCount: block.length,
  };
}

/**
 * Check if a delta rationale contains forbidden RAG citations
 *
 * @param rationale - The deltaRationale to check
 * @returns Array of violations found
 */
export function checkRagMisuse(rationale: string): string[] {
  const violations: string[] = [];
  const lower = rationale.toLowerCase();

  const forbiddenPhrases = [
    'based on historical context',
    'historical context suggests',
    'background context indicates',
    'context shows',
    'from the background',
    'the retrieved context',
    'rag context',
    'background information suggests',
    'historical data shows',
  ];

  for (const phrase of forbiddenPhrases) {
    if (lower.includes(phrase)) {
      violations.push(`Forbidden RAG citation in rationale: "${phrase}"`);
    }
  }

  return violations;
}
