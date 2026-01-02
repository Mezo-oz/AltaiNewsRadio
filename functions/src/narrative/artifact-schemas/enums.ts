/**
 * ARTIFACT SCHEMAS - ENUMS & CONSTANTS
 * 
 * Core enumerations used across artifact schema definitions.
 */

import { z } from 'zod';

// ═══════════════════════════════════════════════════════════════════════════════
// SCOPE ENUM
// ═══════════════════════════════════════════════════════════════════════════════

export const ArtifactScope = z.enum(['global', 'region', 'market']);
export type ArtifactScopeType = z.infer<typeof ArtifactScope>;

// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE PROVIDER ENUM
// ═══════════════════════════════════════════════════════════════════════════════

export const SourceProvider = z.enum([
  'valyu',      // Valyu API (future)
  'manual',     // Hand-entered
  'rss',        // RSS feed
  'telegram',   // Telegram channel
  'isw',        // Institute for the Study of War
  'news',       // News scraping
  'eia',        // Energy Information Administration
  'imf',        // IMF data
  'worldbank',  // World Bank
  'un',         // United Nations
  'government', // Government sources
  'academic',   // Academic papers
  'exa',        // Exa search
  'direct_api', // Direct API calls
  'llm',        // LLM-based retrieval
  'llm_fallback', // LLM fallback provider
  'other'
]);
export type SourceProviderType = z.infer<typeof SourceProvider>;

// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE TIER ENUM
// ═══════════════════════════════════════════════════════════════════════════════

export const SourceTier = z.enum(['A', 'B', 'C', 'D']);
export type SourceTierType = z.infer<typeof SourceTier>;

// ═══════════════════════════════════════════════════════════════════════════════
// EXTRACTION METHOD ENUM
// ═══════════════════════════════════════════════════════════════════════════════

export const ExtractionMethod = z.enum([
  'structured_parse',  // Direct structured data (API, JSON)
  'llm_extract',       // LLM-based extraction
  'llm_generate',      // LLM-generated content (fallback)
  'direct_quote',      // Verbatim quote
  'manual_entry'       // Human entered
]);
export type ExtractionMethodType = z.infer<typeof ExtractionMethod>;

// ═══════════════════════════════════════════════════════════════════════════════
// KNOWLEDGE STATE ENUM
// ═══════════════════════════════════════════════════════════════════════════════

export const KnowledgeState = z.enum([
  'AVAILABLE',     // Exists locally and is fresh
  'STALE',         // Exists but violates freshness requirement
  'MISSING',       // Not present
  'UNRETRIEVABLE'  // Retrieval attempted and failed
]);
export type KnowledgeStateType = z.infer<typeof KnowledgeState>;
