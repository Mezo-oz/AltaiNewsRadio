/**
 * ARTIFACT SCHEMAS - GENERAL CONTEXT (FALLBACK ONLY)
 * 
 * Schema for general context artifact:
 * - Only used when all authoritative providers fail
 * - Must be clearly labeled as contextual background, NOT factual claims
 */

import { z } from 'zod';
import { ArtifactEnvelope } from '../envelope';

// ═══════════════════════════════════════════════════════════════════════════════
// GENERAL CONTEXT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * General context artifact - only used when all authoritative providers fail
 * Must be clearly labeled as contextual background, NOT factual claims
 */
export const GeneralContextValue = z.object({
  contentType: z.literal('contextual_background'),
  background: z.string().describe('General background information'),
  topics: z.array(z.string()).describe('Topics covered'),
  limitations: z.string().describe('What this context does NOT cover'),
  disclaimer: z.string().describe('Warning about non-authoritative source')
});

export const GeneralContextArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('general_context'),
  value: GeneralContextValue
});
