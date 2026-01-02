"use strict";
/**
 * ARTIFACT SCHEMAS - ENUMS & CONSTANTS
 *
 * Core enumerations used across artifact schema definitions.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.KnowledgeState = exports.ExtractionMethod = exports.SourceTier = exports.SourceProvider = exports.ArtifactScope = void 0;
const zod_1 = require("zod");
// ═══════════════════════════════════════════════════════════════════════════════
// SCOPE ENUM
// ═══════════════════════════════════════════════════════════════════════════════
exports.ArtifactScope = zod_1.z.enum(['global', 'region', 'market']);
// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE PROVIDER ENUM
// ═══════════════════════════════════════════════════════════════════════════════
exports.SourceProvider = zod_1.z.enum([
    'valyu', // Valyu API (future)
    'manual', // Hand-entered
    'rss', // RSS feed
    'telegram', // Telegram channel
    'isw', // Institute for the Study of War
    'news', // News scraping
    'eia', // Energy Information Administration
    'imf', // IMF data
    'worldbank', // World Bank
    'un', // United Nations
    'government', // Government sources
    'academic', // Academic papers
    'exa', // Exa search
    'direct_api', // Direct API calls
    'llm', // LLM-based retrieval
    'llm_fallback', // LLM fallback provider
    'other'
]);
// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE TIER ENUM
// ═══════════════════════════════════════════════════════════════════════════════
exports.SourceTier = zod_1.z.enum(['A', 'B', 'C', 'D']);
// ═══════════════════════════════════════════════════════════════════════════════
// EXTRACTION METHOD ENUM
// ═══════════════════════════════════════════════════════════════════════════════
exports.ExtractionMethod = zod_1.z.enum([
    'structured_parse', // Direct structured data (API, JSON)
    'llm_extract', // LLM-based extraction
    'llm_generate', // LLM-generated content (fallback)
    'direct_quote', // Verbatim quote
    'manual_entry' // Human entered
]);
// ═══════════════════════════════════════════════════════════════════════════════
// KNOWLEDGE STATE ENUM
// ═══════════════════════════════════════════════════════════════════════════════
exports.KnowledgeState = zod_1.z.enum([
    'AVAILABLE', // Exists locally and is fresh
    'STALE', // Exists but violates freshness requirement
    'MISSING', // Not present
    'UNRETRIEVABLE' // Retrieval attempted and failed
]);
//# sourceMappingURL=enums.js.map