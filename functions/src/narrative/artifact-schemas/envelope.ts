/**
 * ARTIFACT SCHEMAS - ENVELOPE & METADATA
 * 
 * Universal artifact envelope with metadata schemas.
 * All artifacts are FACT-ONLY - no analysis, no implications.
 */

import { z } from 'zod';
import { 
  ArtifactScope, 
  SourceProvider, 
  SourceTier, 
  ExtractionMethod, 
  KnowledgeState 
} from './enums';

// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE METADATA
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Source metadata - tracks where data came from
 */
export const SourceMetadata = z.object({
  provider: SourceProvider.optional(),
  tier: SourceTier.optional(),
  publisher: z.string().optional(),
  title: z.string().optional(),
  url: z.string().url().optional(),
  publishedAt: z.string().datetime().optional()
});
export type SourceMetadataType = z.infer<typeof SourceMetadata>;

// ═══════════════════════════════════════════════════════════════════════════════
// EXTRACTION METADATA
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Extraction metadata - tracks how data was extracted
 */
export const ExtractionMetadata = z.object({
  method: ExtractionMethod.optional(),
  extractorModel: z.string().optional(),  // e.g., "gemini-2.0-flash"
  hash: z.string().optional(),            // Content hash for dedup
  dedupeKey: z.string().optional(),       // Key for deduplication
  notes: z.string().optional(),           // Additional notes
  warnings: z.array(z.string()).optional() // Warnings about source quality
});
export type ExtractionMetadataType = z.infer<typeof ExtractionMetadata>;

// ═══════════════════════════════════════════════════════════════════════════════
// UI BADGE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * UI Badge for displaying transparency indicators in the client interface
 * Used when artifacts come from lower-tier sources (e.g., LLM fallback)
 */
export const UIBadge = z.object({
  show: z.boolean(),
  type: z.enum(['info', 'warning', 'error']),
  icon: z.string().optional(),
  text: z.string(),
  tooltip: z.string().optional()
});
export type UIBadgeType = z.infer<typeof UIBadge>;

// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT ENVELOPE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Universal artifact envelope - all artifacts extend this
 * 
 * ENVELOPE STRUCTURE:
 * - artifactType: The type identifier
 * - scope: "global" | "region" | "market"
 * - region/marketId: Conditional on scope
 * - asOf: Timestamp of underlying facts (not retrieval)
 * - retrievedAt: When we fetched it
 * - ttlDays: Freshness requirement (from blueprint)
 * - source: Provider + metadata + tier
 * - extraction: How it was extracted
 * - value: Typed payload per artifactType
 */
export const ArtifactEnvelope = z.object({
  // Identity
  artifactType: z.string(),
  scope: ArtifactScope,
  region: z.string().optional(),    // Required if scope !== 'global'
  marketId: z.string().optional(),  // Required if scope === 'market'
  
  // Timestamps
  asOf: z.string().datetime(),        // When the facts are from
  retrievedAt: z.string().datetime(), // When we fetched it
  ttlDays: z.number().nullable(),     // Freshness requirement (null = no expiry)
  
  // Source tracking
  source: SourceMetadata,
  extraction: ExtractionMetadata,
  
  // UI transparency badge (optional, for lower-tier sources)
  uiBadge: UIBadge.optional(),
  
  // Typed payload (extended per artifact type)
  value: z.unknown()
});
export type ArtifactEnvelopeType = z.infer<typeof ArtifactEnvelope>;

// ═══════════════════════════════════════════════════════════════════════════════
// MISSING ARTIFACT SCHEMA
// ═══════════════════════════════════════════════════════════════════════════════

export const MissingArtifact = z.object({
  artifactType: z.string(),
  scope: ArtifactScope,
  region: z.string().optional(),
  marketId: z.string().optional(),
  status: KnowledgeState,
  required: z.boolean(),
  reason: z.string(),
  whyItMatters: z.string(),  // Human-friendly explanation
  lastAttemptedAt: z.string().datetime().optional(),
  staleData: ArtifactEnvelope.optional()  // Include stale data if available
});
export type MissingArtifactType = z.infer<typeof MissingArtifact>;
