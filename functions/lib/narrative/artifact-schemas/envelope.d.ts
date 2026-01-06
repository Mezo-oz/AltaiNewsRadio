/**
 * ARTIFACT SCHEMAS - ENVELOPE & METADATA
 *
 * Universal artifact envelope with metadata schemas.
 * All artifacts are FACT-ONLY - no analysis, no implications.
 */
import { z } from 'zod';
/**
 * Source metadata - tracks where data came from
 */
export declare const SourceMetadata: z.ZodObject<{
    provider: z.ZodOptional<z.ZodEnum<["valyu", "manual", "rss", "telegram", "isw", "news", "eia", "imf", "worldbank", "un", "government", "academic", "exa", "direct_api", "llm", "llm_fallback", "other"]>>;
    tier: z.ZodOptional<z.ZodEnum<["A", "B", "C", "D"]>>;
    publisher: z.ZodOptional<z.ZodString>;
    title: z.ZodOptional<z.ZodString>;
    url: z.ZodOptional<z.ZodString>;
    publishedAt: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    title?: string;
    url?: string;
    publishedAt?: string;
    publisher?: string;
    tier?: "A" | "B" | "C" | "D";
    provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
}, {
    title?: string;
    url?: string;
    publishedAt?: string;
    publisher?: string;
    tier?: "A" | "B" | "C" | "D";
    provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
}>;
export type SourceMetadataType = z.infer<typeof SourceMetadata>;
/**
 * Extraction metadata - tracks how data was extracted
 */
export declare const ExtractionMetadata: z.ZodObject<{
    method: z.ZodOptional<z.ZodEnum<["structured_parse", "llm_extract", "llm_generate", "direct_quote", "manual_entry"]>>;
    extractorModel: z.ZodOptional<z.ZodString>;
    hash: z.ZodOptional<z.ZodString>;
    dedupeKey: z.ZodOptional<z.ZodString>;
    notes: z.ZodOptional<z.ZodString>;
    warnings: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
}, "strip", z.ZodTypeAny, {
    method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
    hash?: string;
    extractorModel?: string;
    dedupeKey?: string;
    notes?: string;
    warnings?: string[];
}, {
    method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
    hash?: string;
    extractorModel?: string;
    dedupeKey?: string;
    notes?: string;
    warnings?: string[];
}>;
export type ExtractionMetadataType = z.infer<typeof ExtractionMetadata>;
/**
 * UI Badge for displaying transparency indicators in the client interface
 * Used when artifacts come from lower-tier sources (e.g., LLM fallback)
 */
export declare const UIBadge: z.ZodObject<{
    show: z.ZodBoolean;
    type: z.ZodEnum<["info", "warning", "error"]>;
    icon: z.ZodOptional<z.ZodString>;
    text: z.ZodString;
    tooltip: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    type?: "error" | "warning" | "info";
    text?: string;
    show?: boolean;
    icon?: string;
    tooltip?: string;
}, {
    type?: "error" | "warning" | "info";
    text?: string;
    show?: boolean;
    icon?: string;
    tooltip?: string;
}>;
export type UIBadgeType = z.infer<typeof UIBadge>;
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
export declare const ArtifactEnvelope: z.ZodObject<{
    artifactType: z.ZodString;
    scope: z.ZodEnum<["global", "region", "market"]>;
    region: z.ZodOptional<z.ZodString>;
    marketId: z.ZodOptional<z.ZodString>;
    asOf: z.ZodString;
    retrievedAt: z.ZodString;
    ttlDays: z.ZodNullable<z.ZodNumber>;
    source: z.ZodObject<{
        provider: z.ZodOptional<z.ZodEnum<["valyu", "manual", "rss", "telegram", "isw", "news", "eia", "imf", "worldbank", "un", "government", "academic", "exa", "direct_api", "llm", "llm_fallback", "other"]>>;
        tier: z.ZodOptional<z.ZodEnum<["A", "B", "C", "D"]>>;
        publisher: z.ZodOptional<z.ZodString>;
        title: z.ZodOptional<z.ZodString>;
        url: z.ZodOptional<z.ZodString>;
        publishedAt: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        title?: string;
        url?: string;
        publishedAt?: string;
        publisher?: string;
        tier?: "A" | "B" | "C" | "D";
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
    }, {
        title?: string;
        url?: string;
        publishedAt?: string;
        publisher?: string;
        tier?: "A" | "B" | "C" | "D";
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
    }>;
    extraction: z.ZodObject<{
        method: z.ZodOptional<z.ZodEnum<["structured_parse", "llm_extract", "llm_generate", "direct_quote", "manual_entry"]>>;
        extractorModel: z.ZodOptional<z.ZodString>;
        hash: z.ZodOptional<z.ZodString>;
        dedupeKey: z.ZodOptional<z.ZodString>;
        notes: z.ZodOptional<z.ZodString>;
        warnings: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        hash?: string;
        extractorModel?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    }, {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        hash?: string;
        extractorModel?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    }>;
    uiBadge: z.ZodOptional<z.ZodObject<{
        show: z.ZodBoolean;
        type: z.ZodEnum<["info", "warning", "error"]>;
        icon: z.ZodOptional<z.ZodString>;
        text: z.ZodString;
        tooltip: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        type?: "error" | "warning" | "info";
        text?: string;
        show?: boolean;
        icon?: string;
        tooltip?: string;
    }, {
        type?: "error" | "warning" | "info";
        text?: string;
        show?: boolean;
        icon?: string;
        tooltip?: string;
    }>>;
    value: z.ZodUnknown;
}, "strip", z.ZodTypeAny, {
    value?: unknown;
    region?: string;
    marketId?: string;
    source?: {
        title?: string;
        url?: string;
        publishedAt?: string;
        publisher?: string;
        tier?: "A" | "B" | "C" | "D";
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
    };
    artifactType?: string;
    scope?: "region" | "global" | "market";
    asOf?: string;
    retrievedAt?: string;
    ttlDays?: number;
    extraction?: {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        hash?: string;
        extractorModel?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    };
    uiBadge?: {
        type?: "error" | "warning" | "info";
        text?: string;
        show?: boolean;
        icon?: string;
        tooltip?: string;
    };
}, {
    value?: unknown;
    region?: string;
    marketId?: string;
    source?: {
        title?: string;
        url?: string;
        publishedAt?: string;
        publisher?: string;
        tier?: "A" | "B" | "C" | "D";
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
    };
    artifactType?: string;
    scope?: "region" | "global" | "market";
    asOf?: string;
    retrievedAt?: string;
    ttlDays?: number;
    extraction?: {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        hash?: string;
        extractorModel?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    };
    uiBadge?: {
        type?: "error" | "warning" | "info";
        text?: string;
        show?: boolean;
        icon?: string;
        tooltip?: string;
    };
}>;
export type ArtifactEnvelopeType = z.infer<typeof ArtifactEnvelope>;
export declare const MissingArtifact: z.ZodObject<{
    artifactType: z.ZodString;
    scope: z.ZodEnum<["global", "region", "market"]>;
    region: z.ZodOptional<z.ZodString>;
    marketId: z.ZodOptional<z.ZodString>;
    status: z.ZodEnum<["AVAILABLE", "STALE", "MISSING", "UNRETRIEVABLE"]>;
    required: z.ZodBoolean;
    reason: z.ZodString;
    whyItMatters: z.ZodString;
    lastAttemptedAt: z.ZodOptional<z.ZodString>;
    staleData: z.ZodOptional<z.ZodObject<{
        artifactType: z.ZodString;
        scope: z.ZodEnum<["global", "region", "market"]>;
        region: z.ZodOptional<z.ZodString>;
        marketId: z.ZodOptional<z.ZodString>;
        asOf: z.ZodString;
        retrievedAt: z.ZodString;
        ttlDays: z.ZodNullable<z.ZodNumber>;
        source: z.ZodObject<{
            provider: z.ZodOptional<z.ZodEnum<["valyu", "manual", "rss", "telegram", "isw", "news", "eia", "imf", "worldbank", "un", "government", "academic", "exa", "direct_api", "llm", "llm_fallback", "other"]>>;
            tier: z.ZodOptional<z.ZodEnum<["A", "B", "C", "D"]>>;
            publisher: z.ZodOptional<z.ZodString>;
            title: z.ZodOptional<z.ZodString>;
            url: z.ZodOptional<z.ZodString>;
            publishedAt: z.ZodOptional<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            title?: string;
            url?: string;
            publishedAt?: string;
            publisher?: string;
            tier?: "A" | "B" | "C" | "D";
            provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        }, {
            title?: string;
            url?: string;
            publishedAt?: string;
            publisher?: string;
            tier?: "A" | "B" | "C" | "D";
            provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        }>;
        extraction: z.ZodObject<{
            method: z.ZodOptional<z.ZodEnum<["structured_parse", "llm_extract", "llm_generate", "direct_quote", "manual_entry"]>>;
            extractorModel: z.ZodOptional<z.ZodString>;
            hash: z.ZodOptional<z.ZodString>;
            dedupeKey: z.ZodOptional<z.ZodString>;
            notes: z.ZodOptional<z.ZodString>;
            warnings: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
        }, "strip", z.ZodTypeAny, {
            method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
            hash?: string;
            extractorModel?: string;
            dedupeKey?: string;
            notes?: string;
            warnings?: string[];
        }, {
            method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
            hash?: string;
            extractorModel?: string;
            dedupeKey?: string;
            notes?: string;
            warnings?: string[];
        }>;
        uiBadge: z.ZodOptional<z.ZodObject<{
            show: z.ZodBoolean;
            type: z.ZodEnum<["info", "warning", "error"]>;
            icon: z.ZodOptional<z.ZodString>;
            text: z.ZodString;
            tooltip: z.ZodOptional<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            type?: "error" | "warning" | "info";
            text?: string;
            show?: boolean;
            icon?: string;
            tooltip?: string;
        }, {
            type?: "error" | "warning" | "info";
            text?: string;
            show?: boolean;
            icon?: string;
            tooltip?: string;
        }>>;
        value: z.ZodUnknown;
    }, "strip", z.ZodTypeAny, {
        value?: unknown;
        region?: string;
        marketId?: string;
        source?: {
            title?: string;
            url?: string;
            publishedAt?: string;
            publisher?: string;
            tier?: "A" | "B" | "C" | "D";
            provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        };
        artifactType?: string;
        scope?: "region" | "global" | "market";
        asOf?: string;
        retrievedAt?: string;
        ttlDays?: number;
        extraction?: {
            method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
            hash?: string;
            extractorModel?: string;
            dedupeKey?: string;
            notes?: string;
            warnings?: string[];
        };
        uiBadge?: {
            type?: "error" | "warning" | "info";
            text?: string;
            show?: boolean;
            icon?: string;
            tooltip?: string;
        };
    }, {
        value?: unknown;
        region?: string;
        marketId?: string;
        source?: {
            title?: string;
            url?: string;
            publishedAt?: string;
            publisher?: string;
            tier?: "A" | "B" | "C" | "D";
            provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        };
        artifactType?: string;
        scope?: "region" | "global" | "market";
        asOf?: string;
        retrievedAt?: string;
        ttlDays?: number;
        extraction?: {
            method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
            hash?: string;
            extractorModel?: string;
            dedupeKey?: string;
            notes?: string;
            warnings?: string[];
        };
        uiBadge?: {
            type?: "error" | "warning" | "info";
            text?: string;
            show?: boolean;
            icon?: string;
            tooltip?: string;
        };
    }>>;
}, "strip", z.ZodTypeAny, {
    region?: string;
    reason?: string;
    required?: boolean;
    marketId?: string;
    status?: "MISSING" | "AVAILABLE" | "STALE" | "UNRETRIEVABLE";
    artifactType?: string;
    scope?: "region" | "global" | "market";
    whyItMatters?: string;
    lastAttemptedAt?: string;
    staleData?: {
        value?: unknown;
        region?: string;
        marketId?: string;
        source?: {
            title?: string;
            url?: string;
            publishedAt?: string;
            publisher?: string;
            tier?: "A" | "B" | "C" | "D";
            provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        };
        artifactType?: string;
        scope?: "region" | "global" | "market";
        asOf?: string;
        retrievedAt?: string;
        ttlDays?: number;
        extraction?: {
            method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
            hash?: string;
            extractorModel?: string;
            dedupeKey?: string;
            notes?: string;
            warnings?: string[];
        };
        uiBadge?: {
            type?: "error" | "warning" | "info";
            text?: string;
            show?: boolean;
            icon?: string;
            tooltip?: string;
        };
    };
}, {
    region?: string;
    reason?: string;
    required?: boolean;
    marketId?: string;
    status?: "MISSING" | "AVAILABLE" | "STALE" | "UNRETRIEVABLE";
    artifactType?: string;
    scope?: "region" | "global" | "market";
    whyItMatters?: string;
    lastAttemptedAt?: string;
    staleData?: {
        value?: unknown;
        region?: string;
        marketId?: string;
        source?: {
            title?: string;
            url?: string;
            publishedAt?: string;
            publisher?: string;
            tier?: "A" | "B" | "C" | "D";
            provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        };
        artifactType?: string;
        scope?: "region" | "global" | "market";
        asOf?: string;
        retrievedAt?: string;
        ttlDays?: number;
        extraction?: {
            method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
            hash?: string;
            extractorModel?: string;
            dedupeKey?: string;
            notes?: string;
            warnings?: string[];
        };
        uiBadge?: {
            type?: "error" | "warning" | "info";
            text?: string;
            show?: boolean;
            icon?: string;
            tooltip?: string;
        };
    };
}>;
export type MissingArtifactType = z.infer<typeof MissingArtifact>;
//# sourceMappingURL=envelope.d.ts.map