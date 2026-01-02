"use strict";
/**
 * ARTIFACT SCHEMAS - ENVELOPE & METADATA
 *
 * Universal artifact envelope with metadata schemas.
 * All artifacts are FACT-ONLY - no analysis, no implications.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.MissingArtifact = exports.ArtifactEnvelope = exports.UIBadge = exports.ExtractionMetadata = exports.SourceMetadata = void 0;
const zod_1 = require("zod");
const enums_1 = require("./enums");
// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE METADATA
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Source metadata - tracks where data came from
 */
exports.SourceMetadata = zod_1.z.object({
    provider: enums_1.SourceProvider.optional(),
    tier: enums_1.SourceTier.optional(),
    publisher: zod_1.z.string().optional(),
    title: zod_1.z.string().optional(),
    url: zod_1.z.string().url().optional(),
    publishedAt: zod_1.z.string().datetime().optional()
});
// ═══════════════════════════════════════════════════════════════════════════════
// EXTRACTION METADATA
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Extraction metadata - tracks how data was extracted
 */
exports.ExtractionMetadata = zod_1.z.object({
    method: enums_1.ExtractionMethod.optional(),
    extractorModel: zod_1.z.string().optional(), // e.g., "gemini-2.0-flash"
    hash: zod_1.z.string().optional(), // Content hash for dedup
    dedupeKey: zod_1.z.string().optional(), // Key for deduplication
    notes: zod_1.z.string().optional(), // Additional notes
    warnings: zod_1.z.array(zod_1.z.string()).optional() // Warnings about source quality
});
// ═══════════════════════════════════════════════════════════════════════════════
// UI BADGE
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * UI Badge for displaying transparency indicators in the client interface
 * Used when artifacts come from lower-tier sources (e.g., LLM fallback)
 */
exports.UIBadge = zod_1.z.object({
    show: zod_1.z.boolean(),
    type: zod_1.z.enum(['info', 'warning', 'error']),
    icon: zod_1.z.string().optional(),
    text: zod_1.z.string(),
    tooltip: zod_1.z.string().optional()
});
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
exports.ArtifactEnvelope = zod_1.z.object({
    // Identity
    artifactType: zod_1.z.string(),
    scope: enums_1.ArtifactScope,
    region: zod_1.z.string().optional(), // Required if scope !== 'global'
    marketId: zod_1.z.string().optional(), // Required if scope === 'market'
    // Timestamps
    asOf: zod_1.z.string().datetime(), // When the facts are from
    retrievedAt: zod_1.z.string().datetime(), // When we fetched it
    ttlDays: zod_1.z.number().nullable(), // Freshness requirement (null = no expiry)
    // Source tracking
    source: exports.SourceMetadata,
    extraction: exports.ExtractionMetadata,
    // UI transparency badge (optional, for lower-tier sources)
    uiBadge: exports.UIBadge.optional(),
    // Typed payload (extended per artifact type)
    value: zod_1.z.unknown()
});
// ═══════════════════════════════════════════════════════════════════════════════
// MISSING ARTIFACT SCHEMA
// ═══════════════════════════════════════════════════════════════════════════════
exports.MissingArtifact = zod_1.z.object({
    artifactType: zod_1.z.string(),
    scope: enums_1.ArtifactScope,
    region: zod_1.z.string().optional(),
    marketId: zod_1.z.string().optional(),
    status: enums_1.KnowledgeState,
    required: zod_1.z.boolean(),
    reason: zod_1.z.string(),
    whyItMatters: zod_1.z.string(), // Human-friendly explanation
    lastAttemptedAt: zod_1.z.string().datetime().optional(),
    staleData: exports.ArtifactEnvelope.optional() // Include stale data if available
});
//# sourceMappingURL=envelope.js.map