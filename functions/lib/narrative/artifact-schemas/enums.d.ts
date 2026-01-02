/**
 * ARTIFACT SCHEMAS - ENUMS & CONSTANTS
 *
 * Core enumerations used across artifact schema definitions.
 */
import { z } from 'zod';
export declare const ArtifactScope: z.ZodEnum<["global", "region", "market"]>;
export type ArtifactScopeType = z.infer<typeof ArtifactScope>;
export declare const SourceProvider: z.ZodEnum<["valyu", "manual", "rss", "telegram", "isw", "news", "eia", "imf", "worldbank", "un", "government", "academic", "exa", "direct_api", "llm", "llm_fallback", "other"]>;
export type SourceProviderType = z.infer<typeof SourceProvider>;
export declare const SourceTier: z.ZodEnum<["A", "B", "C", "D"]>;
export type SourceTierType = z.infer<typeof SourceTier>;
export declare const ExtractionMethod: z.ZodEnum<["structured_parse", "llm_extract", "llm_generate", "direct_quote", "manual_entry"]>;
export type ExtractionMethodType = z.infer<typeof ExtractionMethod>;
export declare const KnowledgeState: z.ZodEnum<["AVAILABLE", "STALE", "MISSING", "UNRETRIEVABLE"]>;
export type KnowledgeStateType = z.infer<typeof KnowledgeState>;
//# sourceMappingURL=enums.d.ts.map