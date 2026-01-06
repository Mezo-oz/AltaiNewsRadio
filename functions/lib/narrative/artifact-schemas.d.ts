/**
 * ARTIFACT SCHEMAS V2 — Global Full Set
 *
 * Universal artifact envelope with typed payloads for all artifact types.
 * All artifacts are FACT-ONLY - no analysis, no implications.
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
 *
 * @version 2.0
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
export declare const OilPricesValue: z.ZodObject<{
    benchmarks: z.ZodArray<z.ZodObject<{
        name: z.ZodEnum<["Brent", "WTI"]>;
        avgPrice: z.ZodNumber;
        lastPrice: z.ZodNumber;
        range: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
        currency: z.ZodLiteral<"USD">;
        unit: z.ZodLiteral<"barrel">;
    }, "strip", z.ZodTypeAny, {
        name?: "Brent" | "WTI";
        currency?: "USD";
        avgPrice?: number;
        lastPrice?: number;
        range?: [number, number, ...unknown[]];
        unit?: "barrel";
    }, {
        name?: "Brent" | "WTI";
        currency?: "USD";
        avgPrice?: number;
        lastPrice?: number;
        range?: [number, number, ...unknown[]];
        unit?: "barrel";
    }>, "many">;
    period: z.ZodString;
    notableEvents: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
}, "strip", z.ZodTypeAny, {
    benchmarks?: {
        name?: "Brent" | "WTI";
        currency?: "USD";
        avgPrice?: number;
        lastPrice?: number;
        range?: [number, number, ...unknown[]];
        unit?: "barrel";
    }[];
    period?: string;
    notableEvents?: string[];
}, {
    benchmarks?: {
        name?: "Brent" | "WTI";
        currency?: "USD";
        avgPrice?: number;
        lastPrice?: number;
        range?: [number, number, ...unknown[]];
        unit?: "barrel";
    }[];
    period?: string;
    notableEvents?: string[];
}>;
export declare const OilPricesArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"oil_prices">;
    scope: z.ZodLiteral<"global">;
    value: z.ZodObject<{
        benchmarks: z.ZodArray<z.ZodObject<{
            name: z.ZodEnum<["Brent", "WTI"]>;
            avgPrice: z.ZodNumber;
            lastPrice: z.ZodNumber;
            range: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
            currency: z.ZodLiteral<"USD">;
            unit: z.ZodLiteral<"barrel">;
        }, "strip", z.ZodTypeAny, {
            name?: "Brent" | "WTI";
            currency?: "USD";
            avgPrice?: number;
            lastPrice?: number;
            range?: [number, number, ...unknown[]];
            unit?: "barrel";
        }, {
            name?: "Brent" | "WTI";
            currency?: "USD";
            avgPrice?: number;
            lastPrice?: number;
            range?: [number, number, ...unknown[]];
            unit?: "barrel";
        }>, "many">;
        period: z.ZodString;
        notableEvents: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        benchmarks?: {
            name?: "Brent" | "WTI";
            currency?: "USD";
            avgPrice?: number;
            lastPrice?: number;
            range?: [number, number, ...unknown[]];
            unit?: "barrel";
        }[];
        period?: string;
        notableEvents?: string[];
    }, {
        benchmarks?: {
            name?: "Brent" | "WTI";
            currency?: "USD";
            avgPrice?: number;
            lastPrice?: number;
            range?: [number, number, ...unknown[]];
            unit?: "barrel";
        }[];
        period?: string;
        notableEvents?: string[];
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        benchmarks?: {
            name?: "Brent" | "WTI";
            currency?: "USD";
            avgPrice?: number;
            lastPrice?: number;
            range?: [number, number, ...unknown[]];
            unit?: "barrel";
        }[];
        period?: string;
        notableEvents?: string[];
    };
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
    artifactType?: "oil_prices";
    scope?: "global";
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
    value?: {
        benchmarks?: {
            name?: "Brent" | "WTI";
            currency?: "USD";
            avgPrice?: number;
            lastPrice?: number;
            range?: [number, number, ...unknown[]];
            unit?: "barrel";
        }[];
        period?: string;
        notableEvents?: string[];
    };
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
    artifactType?: "oil_prices";
    scope?: "global";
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
export declare const GasPricesEuropeValue: z.ZodObject<{
    benchmark: z.ZodString;
    avgPrice: z.ZodNumber;
    lastPrice: z.ZodNumber;
    range: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
    unit: z.ZodString;
    period: z.ZodString;
    notableEvents: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
}, "strip", z.ZodTypeAny, {
    avgPrice?: number;
    lastPrice?: number;
    range?: [number, number, ...unknown[]];
    unit?: string;
    period?: string;
    notableEvents?: string[];
    benchmark?: string;
}, {
    avgPrice?: number;
    lastPrice?: number;
    range?: [number, number, ...unknown[]];
    unit?: string;
    period?: string;
    notableEvents?: string[];
    benchmark?: string;
}>;
export declare const GasPricesEuropeArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"gas_prices_europe">;
    scope: z.ZodLiteral<"global">;
    value: z.ZodObject<{
        benchmark: z.ZodString;
        avgPrice: z.ZodNumber;
        lastPrice: z.ZodNumber;
        range: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
        unit: z.ZodString;
        period: z.ZodString;
        notableEvents: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        avgPrice?: number;
        lastPrice?: number;
        range?: [number, number, ...unknown[]];
        unit?: string;
        period?: string;
        notableEvents?: string[];
        benchmark?: string;
    }, {
        avgPrice?: number;
        lastPrice?: number;
        range?: [number, number, ...unknown[]];
        unit?: string;
        period?: string;
        notableEvents?: string[];
        benchmark?: string;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        avgPrice?: number;
        lastPrice?: number;
        range?: [number, number, ...unknown[]];
        unit?: string;
        period?: string;
        notableEvents?: string[];
        benchmark?: string;
    };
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
    artifactType?: "gas_prices_europe";
    scope?: "global";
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
    value?: {
        avgPrice?: number;
        lastPrice?: number;
        range?: [number, number, ...unknown[]];
        unit?: string;
        period?: string;
        notableEvents?: string[];
        benchmark?: string;
    };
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
    artifactType?: "gas_prices_europe";
    scope?: "global";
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
export declare const CommodityPricesValue: z.ZodObject<{
    commodities: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        avgPrice: z.ZodNumber;
        lastPrice: z.ZodNumber;
        range: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
        unit: z.ZodString;
        currency: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        name?: string;
        currency?: string;
        avgPrice?: number;
        lastPrice?: number;
        range?: [number, number, ...unknown[]];
        unit?: string;
    }, {
        name?: string;
        currency?: string;
        avgPrice?: number;
        lastPrice?: number;
        range?: [number, number, ...unknown[]];
        unit?: string;
    }>, "many">;
    period: z.ZodString;
}, "strip", z.ZodTypeAny, {
    period?: string;
    commodities?: {
        name?: string;
        currency?: string;
        avgPrice?: number;
        lastPrice?: number;
        range?: [number, number, ...unknown[]];
        unit?: string;
    }[];
}, {
    period?: string;
    commodities?: {
        name?: string;
        currency?: string;
        avgPrice?: number;
        lastPrice?: number;
        range?: [number, number, ...unknown[]];
        unit?: string;
    }[];
}>;
export declare const CommodityPricesArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"commodity_prices">;
    scope: z.ZodLiteral<"global">;
    value: z.ZodObject<{
        commodities: z.ZodArray<z.ZodObject<{
            name: z.ZodString;
            avgPrice: z.ZodNumber;
            lastPrice: z.ZodNumber;
            range: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
            unit: z.ZodString;
            currency: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            name?: string;
            currency?: string;
            avgPrice?: number;
            lastPrice?: number;
            range?: [number, number, ...unknown[]];
            unit?: string;
        }, {
            name?: string;
            currency?: string;
            avgPrice?: number;
            lastPrice?: number;
            range?: [number, number, ...unknown[]];
            unit?: string;
        }>, "many">;
        period: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        period?: string;
        commodities?: {
            name?: string;
            currency?: string;
            avgPrice?: number;
            lastPrice?: number;
            range?: [number, number, ...unknown[]];
            unit?: string;
        }[];
    }, {
        period?: string;
        commodities?: {
            name?: string;
            currency?: string;
            avgPrice?: number;
            lastPrice?: number;
            range?: [number, number, ...unknown[]];
            unit?: string;
        }[];
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        period?: string;
        commodities?: {
            name?: string;
            currency?: string;
            avgPrice?: number;
            lastPrice?: number;
            range?: [number, number, ...unknown[]];
            unit?: string;
        }[];
    };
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
    artifactType?: "commodity_prices";
    scope?: "global";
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
    value?: {
        period?: string;
        commodities?: {
            name?: string;
            currency?: string;
            avgPrice?: number;
            lastPrice?: number;
            range?: [number, number, ...unknown[]];
            unit?: string;
        }[];
    };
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
    artifactType?: "commodity_prices";
    scope?: "global";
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
export declare const FxRatesValue: z.ZodObject<{
    pair: z.ZodString;
    baseCurrency: z.ZodString;
    quoteCurrency: z.ZodString;
    avgRate: z.ZodNumber;
    lastRate: z.ZodNumber;
    range: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
    period: z.ZodString;
}, "strip", z.ZodTypeAny, {
    range?: [number, number, ...unknown[]];
    period?: string;
    pair?: string;
    baseCurrency?: string;
    quoteCurrency?: string;
    avgRate?: number;
    lastRate?: number;
}, {
    range?: [number, number, ...unknown[]];
    period?: string;
    pair?: string;
    baseCurrency?: string;
    quoteCurrency?: string;
    avgRate?: number;
    lastRate?: number;
}>;
export declare const FxRatesArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"fx_rates">;
    scope: z.ZodLiteral<"global">;
    value: z.ZodObject<{
        pair: z.ZodString;
        baseCurrency: z.ZodString;
        quoteCurrency: z.ZodString;
        avgRate: z.ZodNumber;
        lastRate: z.ZodNumber;
        range: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
        period: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        range?: [number, number, ...unknown[]];
        period?: string;
        pair?: string;
        baseCurrency?: string;
        quoteCurrency?: string;
        avgRate?: number;
        lastRate?: number;
    }, {
        range?: [number, number, ...unknown[]];
        period?: string;
        pair?: string;
        baseCurrency?: string;
        quoteCurrency?: string;
        avgRate?: number;
        lastRate?: number;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        range?: [number, number, ...unknown[]];
        period?: string;
        pair?: string;
        baseCurrency?: string;
        quoteCurrency?: string;
        avgRate?: number;
        lastRate?: number;
    };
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
    artifactType?: "fx_rates";
    scope?: "global";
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
    value?: {
        range?: [number, number, ...unknown[]];
        period?: string;
        pair?: string;
        baseCurrency?: string;
        quoteCurrency?: string;
        avgRate?: number;
        lastRate?: number;
    };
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
    artifactType?: "fx_rates";
    scope?: "global";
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
export declare const ShippingRatesValue: z.ZodObject<{
    routes: z.ZodArray<z.ZodObject<{
        route: z.ZodString;
        avgRate: z.ZodNumber;
        range: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
        unit: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        range?: [number, number, ...unknown[]];
        unit?: string;
        avgRate?: number;
        route?: string;
    }, {
        range?: [number, number, ...unknown[]];
        unit?: string;
        avgRate?: number;
        route?: string;
    }>, "many">;
    period: z.ZodString;
}, "strip", z.ZodTypeAny, {
    period?: string;
    routes?: {
        range?: [number, number, ...unknown[]];
        unit?: string;
        avgRate?: number;
        route?: string;
    }[];
}, {
    period?: string;
    routes?: {
        range?: [number, number, ...unknown[]];
        unit?: string;
        avgRate?: number;
        route?: string;
    }[];
}>;
export declare const ShippingRatesArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"shipping_rates">;
    scope: z.ZodLiteral<"global">;
    value: z.ZodObject<{
        routes: z.ZodArray<z.ZodObject<{
            route: z.ZodString;
            avgRate: z.ZodNumber;
            range: z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>;
            unit: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            range?: [number, number, ...unknown[]];
            unit?: string;
            avgRate?: number;
            route?: string;
        }, {
            range?: [number, number, ...unknown[]];
            unit?: string;
            avgRate?: number;
            route?: string;
        }>, "many">;
        period: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        period?: string;
        routes?: {
            range?: [number, number, ...unknown[]];
            unit?: string;
            avgRate?: number;
            route?: string;
        }[];
    }, {
        period?: string;
        routes?: {
            range?: [number, number, ...unknown[]];
            unit?: string;
            avgRate?: number;
            route?: string;
        }[];
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        period?: string;
        routes?: {
            range?: [number, number, ...unknown[]];
            unit?: string;
            avgRate?: number;
            route?: string;
        }[];
    };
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
    artifactType?: "shipping_rates";
    scope?: "global";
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
    value?: {
        period?: string;
        routes?: {
            range?: [number, number, ...unknown[]];
            unit?: string;
            avgRate?: number;
            route?: string;
        }[];
    };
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
    artifactType?: "shipping_rates";
    scope?: "global";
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
export declare const GlobalRiskEventsTimelineValue: z.ZodObject<{
    events: z.ZodArray<z.ZodObject<{
        date: z.ZodString;
        event: z.ZodString;
        category: z.ZodString;
        region: z.ZodString;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        region?: string;
        date?: string;
        source?: string;
        category?: string;
        event?: string;
    }, {
        region?: string;
        date?: string;
        source?: string;
        category?: string;
        event?: string;
    }>, "many">;
    period: z.ZodString;
}, "strip", z.ZodTypeAny, {
    period?: string;
    events?: {
        region?: string;
        date?: string;
        source?: string;
        category?: string;
        event?: string;
    }[];
}, {
    period?: string;
    events?: {
        region?: string;
        date?: string;
        source?: string;
        category?: string;
        event?: string;
    }[];
}>;
export declare const GlobalRiskEventsTimelineArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"global_risk_events_timeline">;
    scope: z.ZodLiteral<"global">;
    value: z.ZodObject<{
        events: z.ZodArray<z.ZodObject<{
            date: z.ZodString;
            event: z.ZodString;
            category: z.ZodString;
            region: z.ZodString;
            source: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            region?: string;
            date?: string;
            source?: string;
            category?: string;
            event?: string;
        }, {
            region?: string;
            date?: string;
            source?: string;
            category?: string;
            event?: string;
        }>, "many">;
        period: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        period?: string;
        events?: {
            region?: string;
            date?: string;
            source?: string;
            category?: string;
            event?: string;
        }[];
    }, {
        period?: string;
        events?: {
            region?: string;
            date?: string;
            source?: string;
            category?: string;
            event?: string;
        }[];
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        period?: string;
        events?: {
            region?: string;
            date?: string;
            source?: string;
            category?: string;
            event?: string;
        }[];
    };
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
    artifactType?: "global_risk_events_timeline";
    scope?: "global";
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
    value?: {
        period?: string;
        events?: {
            region?: string;
            date?: string;
            source?: string;
            category?: string;
            event?: string;
        }[];
    };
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
    artifactType?: "global_risk_events_timeline";
    scope?: "global";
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
export declare const SanctionsPolicyUpdateValue: z.ZodObject<{
    entries: z.ZodArray<z.ZodObject<{
        date: z.ZodString;
        issuer: z.ZodString;
        target: z.ZodString;
        action: z.ZodEnum<["imposed", "expanded", "lifted", "modified"]>;
        summary: z.ZodString;
        sectors: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        date?: string;
        summary?: string;
        action?: "modified" | "imposed" | "expanded" | "lifted";
        issuer?: string;
        target?: string;
        sectors?: string[];
    }, {
        date?: string;
        summary?: string;
        action?: "modified" | "imposed" | "expanded" | "lifted";
        issuer?: string;
        target?: string;
        sectors?: string[];
    }>, "many">;
    period: z.ZodString;
}, "strip", z.ZodTypeAny, {
    entries?: {
        date?: string;
        summary?: string;
        action?: "modified" | "imposed" | "expanded" | "lifted";
        issuer?: string;
        target?: string;
        sectors?: string[];
    }[];
    period?: string;
}, {
    entries?: {
        date?: string;
        summary?: string;
        action?: "modified" | "imposed" | "expanded" | "lifted";
        issuer?: string;
        target?: string;
        sectors?: string[];
    }[];
    period?: string;
}>;
export declare const SanctionsPolicyUpdateArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"sanctions_policy_update">;
    value: z.ZodObject<{
        entries: z.ZodArray<z.ZodObject<{
            date: z.ZodString;
            issuer: z.ZodString;
            target: z.ZodString;
            action: z.ZodEnum<["imposed", "expanded", "lifted", "modified"]>;
            summary: z.ZodString;
            sectors: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
        }, "strip", z.ZodTypeAny, {
            date?: string;
            summary?: string;
            action?: "modified" | "imposed" | "expanded" | "lifted";
            issuer?: string;
            target?: string;
            sectors?: string[];
        }, {
            date?: string;
            summary?: string;
            action?: "modified" | "imposed" | "expanded" | "lifted";
            issuer?: string;
            target?: string;
            sectors?: string[];
        }>, "many">;
        period: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        entries?: {
            date?: string;
            summary?: string;
            action?: "modified" | "imposed" | "expanded" | "lifted";
            issuer?: string;
            target?: string;
            sectors?: string[];
        }[];
        period?: string;
    }, {
        entries?: {
            date?: string;
            summary?: string;
            action?: "modified" | "imposed" | "expanded" | "lifted";
            issuer?: string;
            target?: string;
            sectors?: string[];
        }[];
        period?: string;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        entries?: {
            date?: string;
            summary?: string;
            action?: "modified" | "imposed" | "expanded" | "lifted";
            issuer?: string;
            target?: string;
            sectors?: string[];
        }[];
        period?: string;
    };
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
    artifactType?: "sanctions_policy_update";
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
    value?: {
        entries?: {
            date?: string;
            summary?: string;
            action?: "modified" | "imposed" | "expanded" | "lifted";
            issuer?: string;
            target?: string;
            sectors?: string[];
        }[];
        period?: string;
    };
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
    artifactType?: "sanctions_policy_update";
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
export declare const TradeFlowSnapshotValue: z.ZodObject<{
    country: z.ZodString;
    period: z.ZodString;
    exports: z.ZodObject<{
        total: z.ZodNumber;
        currency: z.ZodString;
        topPartners: z.ZodArray<z.ZodObject<{
            partner: z.ZodString;
            value: z.ZodNumber;
        }, "strip", z.ZodTypeAny, {
            value?: number;
            partner?: string;
        }, {
            value?: number;
            partner?: string;
        }>, "many">;
        topProducts: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        currency?: string;
        total?: number;
        topPartners?: {
            value?: number;
            partner?: string;
        }[];
        topProducts?: string[];
    }, {
        currency?: string;
        total?: number;
        topPartners?: {
            value?: number;
            partner?: string;
        }[];
        topProducts?: string[];
    }>;
    imports: z.ZodObject<{
        total: z.ZodNumber;
        currency: z.ZodString;
        topPartners: z.ZodArray<z.ZodObject<{
            partner: z.ZodString;
            value: z.ZodNumber;
        }, "strip", z.ZodTypeAny, {
            value?: number;
            partner?: string;
        }, {
            value?: number;
            partner?: string;
        }>, "many">;
        topProducts: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
    }, "strip", z.ZodTypeAny, {
        currency?: string;
        total?: number;
        topPartners?: {
            value?: number;
            partner?: string;
        }[];
        topProducts?: string[];
    }, {
        currency?: string;
        total?: number;
        topPartners?: {
            value?: number;
            partner?: string;
        }[];
        topProducts?: string[];
    }>;
    tradeBalance: z.ZodNumber;
}, "strip", z.ZodTypeAny, {
    country?: string;
    period?: string;
    exports?: {
        currency?: string;
        total?: number;
        topPartners?: {
            value?: number;
            partner?: string;
        }[];
        topProducts?: string[];
    };
    imports?: {
        currency?: string;
        total?: number;
        topPartners?: {
            value?: number;
            partner?: string;
        }[];
        topProducts?: string[];
    };
    tradeBalance?: number;
}, {
    country?: string;
    period?: string;
    exports?: {
        currency?: string;
        total?: number;
        topPartners?: {
            value?: number;
            partner?: string;
        }[];
        topProducts?: string[];
    };
    imports?: {
        currency?: string;
        total?: number;
        topPartners?: {
            value?: number;
            partner?: string;
        }[];
        topProducts?: string[];
    };
    tradeBalance?: number;
}>;
export declare const TradeFlowSnapshotArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"trade_flow_snapshot">;
    value: z.ZodObject<{
        country: z.ZodString;
        period: z.ZodString;
        exports: z.ZodObject<{
            total: z.ZodNumber;
            currency: z.ZodString;
            topPartners: z.ZodArray<z.ZodObject<{
                partner: z.ZodString;
                value: z.ZodNumber;
            }, "strip", z.ZodTypeAny, {
                value?: number;
                partner?: string;
            }, {
                value?: number;
                partner?: string;
            }>, "many">;
            topProducts: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
        }, "strip", z.ZodTypeAny, {
            currency?: string;
            total?: number;
            topPartners?: {
                value?: number;
                partner?: string;
            }[];
            topProducts?: string[];
        }, {
            currency?: string;
            total?: number;
            topPartners?: {
                value?: number;
                partner?: string;
            }[];
            topProducts?: string[];
        }>;
        imports: z.ZodObject<{
            total: z.ZodNumber;
            currency: z.ZodString;
            topPartners: z.ZodArray<z.ZodObject<{
                partner: z.ZodString;
                value: z.ZodNumber;
            }, "strip", z.ZodTypeAny, {
                value?: number;
                partner?: string;
            }, {
                value?: number;
                partner?: string;
            }>, "many">;
            topProducts: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
        }, "strip", z.ZodTypeAny, {
            currency?: string;
            total?: number;
            topPartners?: {
                value?: number;
                partner?: string;
            }[];
            topProducts?: string[];
        }, {
            currency?: string;
            total?: number;
            topPartners?: {
                value?: number;
                partner?: string;
            }[];
            topProducts?: string[];
        }>;
        tradeBalance: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        country?: string;
        period?: string;
        exports?: {
            currency?: string;
            total?: number;
            topPartners?: {
                value?: number;
                partner?: string;
            }[];
            topProducts?: string[];
        };
        imports?: {
            currency?: string;
            total?: number;
            topPartners?: {
                value?: number;
                partner?: string;
            }[];
            topProducts?: string[];
        };
        tradeBalance?: number;
    }, {
        country?: string;
        period?: string;
        exports?: {
            currency?: string;
            total?: number;
            topPartners?: {
                value?: number;
                partner?: string;
            }[];
            topProducts?: string[];
        };
        imports?: {
            currency?: string;
            total?: number;
            topPartners?: {
                value?: number;
                partner?: string;
            }[];
            topProducts?: string[];
        };
        tradeBalance?: number;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        country?: string;
        period?: string;
        exports?: {
            currency?: string;
            total?: number;
            topPartners?: {
                value?: number;
                partner?: string;
            }[];
            topProducts?: string[];
        };
        imports?: {
            currency?: string;
            total?: number;
            topPartners?: {
                value?: number;
                partner?: string;
            }[];
            topProducts?: string[];
        };
        tradeBalance?: number;
    };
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
    artifactType?: "trade_flow_snapshot";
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
    value?: {
        country?: string;
        period?: string;
        exports?: {
            currency?: string;
            total?: number;
            topPartners?: {
                value?: number;
                partner?: string;
            }[];
            topProducts?: string[];
        };
        imports?: {
            currency?: string;
            total?: number;
            topPartners?: {
                value?: number;
                partner?: string;
            }[];
            topProducts?: string[];
        };
        tradeBalance?: number;
    };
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
    artifactType?: "trade_flow_snapshot";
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
export declare const EconomicPressureIndicatorsValue: z.ZodObject<{
    country: z.ZodString;
    asOfDate: z.ZodString;
    indicators: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        value: z.ZodString;
        trend: z.ZodOptional<z.ZodEnum<["rising", "falling", "stable", "unknown"]>>;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        value?: string;
        source?: string;
        name?: string;
        trend?: "unknown" | "stable" | "rising" | "falling";
    }, {
        value?: string;
        source?: string;
        name?: string;
        trend?: "unknown" | "stable" | "rising" | "falling";
    }>, "many">;
    overallPressure: z.ZodEnum<["severe", "high", "moderate", "low", "unknown"]>;
}, "strip", z.ZodTypeAny, {
    country?: string;
    asOfDate?: string;
    indicators?: {
        value?: string;
        source?: string;
        name?: string;
        trend?: "unknown" | "stable" | "rising" | "falling";
    }[];
    overallPressure?: "unknown" | "high" | "low" | "moderate" | "severe";
}, {
    country?: string;
    asOfDate?: string;
    indicators?: {
        value?: string;
        source?: string;
        name?: string;
        trend?: "unknown" | "stable" | "rising" | "falling";
    }[];
    overallPressure?: "unknown" | "high" | "low" | "moderate" | "severe";
}>;
export declare const EconomicPressureIndicatorsArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"economic_pressure_indicators">;
    value: z.ZodObject<{
        country: z.ZodString;
        asOfDate: z.ZodString;
        indicators: z.ZodArray<z.ZodObject<{
            name: z.ZodString;
            value: z.ZodString;
            trend: z.ZodOptional<z.ZodEnum<["rising", "falling", "stable", "unknown"]>>;
            source: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            value?: string;
            source?: string;
            name?: string;
            trend?: "unknown" | "stable" | "rising" | "falling";
        }, {
            value?: string;
            source?: string;
            name?: string;
            trend?: "unknown" | "stable" | "rising" | "falling";
        }>, "many">;
        overallPressure: z.ZodEnum<["severe", "high", "moderate", "low", "unknown"]>;
    }, "strip", z.ZodTypeAny, {
        country?: string;
        asOfDate?: string;
        indicators?: {
            value?: string;
            source?: string;
            name?: string;
            trend?: "unknown" | "stable" | "rising" | "falling";
        }[];
        overallPressure?: "unknown" | "high" | "low" | "moderate" | "severe";
    }, {
        country?: string;
        asOfDate?: string;
        indicators?: {
            value?: string;
            source?: string;
            name?: string;
            trend?: "unknown" | "stable" | "rising" | "falling";
        }[];
        overallPressure?: "unknown" | "high" | "low" | "moderate" | "severe";
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        country?: string;
        asOfDate?: string;
        indicators?: {
            value?: string;
            source?: string;
            name?: string;
            trend?: "unknown" | "stable" | "rising" | "falling";
        }[];
        overallPressure?: "unknown" | "high" | "low" | "moderate" | "severe";
    };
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
    artifactType?: "economic_pressure_indicators";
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
    value?: {
        country?: string;
        asOfDate?: string;
        indicators?: {
            value?: string;
            source?: string;
            name?: string;
            trend?: "unknown" | "stable" | "rising" | "falling";
        }[];
        overallPressure?: "unknown" | "high" | "low" | "moderate" | "severe";
    };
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
    artifactType?: "economic_pressure_indicators";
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
export declare const PeaceProcessStatusValue: z.ZodObject<{
    conflict: z.ZodString;
    status: z.ZodEnum<["active_talks", "stalled", "collapsed", "no_process", "preliminary"]>;
    meetings: z.ZodArray<z.ZodObject<{
        date: z.ZodString;
        location: z.ZodString;
        participants: z.ZodArray<z.ZodString, "many">;
        outcome: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        date?: string;
        location?: string;
        participants?: string[];
        outcome?: string;
    }, {
        date?: string;
        location?: string;
        participants?: string[];
        outcome?: string;
    }>, "many">;
    mediators: z.ZodArray<z.ZodString, "many">;
    keyObstacles: z.ZodArray<z.ZodString, "many">;
    lastUpdate: z.ZodString;
}, "strip", z.ZodTypeAny, {
    status?: "stalled" | "collapsed" | "active_talks" | "no_process" | "preliminary";
    conflict?: string;
    meetings?: {
        date?: string;
        location?: string;
        participants?: string[];
        outcome?: string;
    }[];
    mediators?: string[];
    keyObstacles?: string[];
    lastUpdate?: string;
}, {
    status?: "stalled" | "collapsed" | "active_talks" | "no_process" | "preliminary";
    conflict?: string;
    meetings?: {
        date?: string;
        location?: string;
        participants?: string[];
        outcome?: string;
    }[];
    mediators?: string[];
    keyObstacles?: string[];
    lastUpdate?: string;
}>;
export declare const PeaceProcessStatusArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"peace_process_status">;
    value: z.ZodObject<{
        conflict: z.ZodString;
        status: z.ZodEnum<["active_talks", "stalled", "collapsed", "no_process", "preliminary"]>;
        meetings: z.ZodArray<z.ZodObject<{
            date: z.ZodString;
            location: z.ZodString;
            participants: z.ZodArray<z.ZodString, "many">;
            outcome: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            date?: string;
            location?: string;
            participants?: string[];
            outcome?: string;
        }, {
            date?: string;
            location?: string;
            participants?: string[];
            outcome?: string;
        }>, "many">;
        mediators: z.ZodArray<z.ZodString, "many">;
        keyObstacles: z.ZodArray<z.ZodString, "many">;
        lastUpdate: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        status?: "stalled" | "collapsed" | "active_talks" | "no_process" | "preliminary";
        conflict?: string;
        meetings?: {
            date?: string;
            location?: string;
            participants?: string[];
            outcome?: string;
        }[];
        mediators?: string[];
        keyObstacles?: string[];
        lastUpdate?: string;
    }, {
        status?: "stalled" | "collapsed" | "active_talks" | "no_process" | "preliminary";
        conflict?: string;
        meetings?: {
            date?: string;
            location?: string;
            participants?: string[];
            outcome?: string;
        }[];
        mediators?: string[];
        keyObstacles?: string[];
        lastUpdate?: string;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        status?: "stalled" | "collapsed" | "active_talks" | "no_process" | "preliminary";
        conflict?: string;
        meetings?: {
            date?: string;
            location?: string;
            participants?: string[];
            outcome?: string;
        }[];
        mediators?: string[];
        keyObstacles?: string[];
        lastUpdate?: string;
    };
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
    artifactType?: "peace_process_status";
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
    value?: {
        status?: "stalled" | "collapsed" | "active_talks" | "no_process" | "preliminary";
        conflict?: string;
        meetings?: {
            date?: string;
            location?: string;
            participants?: string[];
            outcome?: string;
        }[];
        mediators?: string[];
        keyObstacles?: string[];
        lastUpdate?: string;
    };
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
    artifactType?: "peace_process_status";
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
export declare const MediatorActivityValue: z.ZodObject<{
    conflict: z.ZodString;
    activities: z.ZodArray<z.ZodObject<{
        date: z.ZodString;
        mediator: z.ZodString;
        action: z.ZodString;
        outcome: z.ZodOptional<z.ZodString>;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        date?: string;
        source?: string;
        action?: string;
        mediator?: string;
        outcome?: string;
    }, {
        date?: string;
        source?: string;
        action?: string;
        mediator?: string;
        outcome?: string;
    }>, "many">;
    period: z.ZodString;
}, "strip", z.ZodTypeAny, {
    conflict?: string;
    period?: string;
    activities?: {
        date?: string;
        source?: string;
        action?: string;
        mediator?: string;
        outcome?: string;
    }[];
}, {
    conflict?: string;
    period?: string;
    activities?: {
        date?: string;
        source?: string;
        action?: string;
        mediator?: string;
        outcome?: string;
    }[];
}>;
export declare const MediatorActivityArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"mediator_activity">;
    value: z.ZodObject<{
        conflict: z.ZodString;
        activities: z.ZodArray<z.ZodObject<{
            date: z.ZodString;
            mediator: z.ZodString;
            action: z.ZodString;
            outcome: z.ZodOptional<z.ZodString>;
            source: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            date?: string;
            source?: string;
            action?: string;
            mediator?: string;
            outcome?: string;
        }, {
            date?: string;
            source?: string;
            action?: string;
            mediator?: string;
            outcome?: string;
        }>, "many">;
        period: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        conflict?: string;
        period?: string;
        activities?: {
            date?: string;
            source?: string;
            action?: string;
            mediator?: string;
            outcome?: string;
        }[];
    }, {
        conflict?: string;
        period?: string;
        activities?: {
            date?: string;
            source?: string;
            action?: string;
            mediator?: string;
            outcome?: string;
        }[];
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        conflict?: string;
        period?: string;
        activities?: {
            date?: string;
            source?: string;
            action?: string;
            mediator?: string;
            outcome?: string;
        }[];
    };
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
    artifactType?: "mediator_activity";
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
    value?: {
        conflict?: string;
        period?: string;
        activities?: {
            date?: string;
            source?: string;
            action?: string;
            mediator?: string;
            outcome?: string;
        }[];
    };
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
    artifactType?: "mediator_activity";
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
export declare const OfficialStatementsValue: z.ZodObject<{
    statements: z.ZodArray<z.ZodObject<{
        date: z.ZodString;
        speaker: z.ZodString;
        role: z.ZodString;
        country: z.ZodString;
        quote: z.ZodString;
        context: z.ZodString;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        date?: string;
        source?: string;
        country?: string;
        speaker?: string;
        role?: string;
        quote?: string;
        context?: string;
    }, {
        date?: string;
        source?: string;
        country?: string;
        speaker?: string;
        role?: string;
        quote?: string;
        context?: string;
    }>, "many">;
    topic: z.ZodString;
    period: z.ZodString;
}, "strip", z.ZodTypeAny, {
    period?: string;
    statements?: {
        date?: string;
        source?: string;
        country?: string;
        speaker?: string;
        role?: string;
        quote?: string;
        context?: string;
    }[];
    topic?: string;
}, {
    period?: string;
    statements?: {
        date?: string;
        source?: string;
        country?: string;
        speaker?: string;
        role?: string;
        quote?: string;
        context?: string;
    }[];
    topic?: string;
}>;
export declare const OfficialStatementsArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"official_statements">;
    value: z.ZodObject<{
        statements: z.ZodArray<z.ZodObject<{
            date: z.ZodString;
            speaker: z.ZodString;
            role: z.ZodString;
            country: z.ZodString;
            quote: z.ZodString;
            context: z.ZodString;
            source: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            date?: string;
            source?: string;
            country?: string;
            speaker?: string;
            role?: string;
            quote?: string;
            context?: string;
        }, {
            date?: string;
            source?: string;
            country?: string;
            speaker?: string;
            role?: string;
            quote?: string;
            context?: string;
        }>, "many">;
        topic: z.ZodString;
        period: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        period?: string;
        statements?: {
            date?: string;
            source?: string;
            country?: string;
            speaker?: string;
            role?: string;
            quote?: string;
            context?: string;
        }[];
        topic?: string;
    }, {
        period?: string;
        statements?: {
            date?: string;
            source?: string;
            country?: string;
            speaker?: string;
            role?: string;
            quote?: string;
            context?: string;
        }[];
        topic?: string;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        period?: string;
        statements?: {
            date?: string;
            source?: string;
            country?: string;
            speaker?: string;
            role?: string;
            quote?: string;
            context?: string;
        }[];
        topic?: string;
    };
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
    artifactType?: "official_statements";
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
    value?: {
        period?: string;
        statements?: {
            date?: string;
            source?: string;
            country?: string;
            speaker?: string;
            role?: string;
            quote?: string;
            context?: string;
        }[];
        topic?: string;
    };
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
    artifactType?: "official_statements";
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
export declare const TreatyTextReferenceValue: z.ZodObject<{
    treaties: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        date: z.ZodString;
        parties: z.ZodArray<z.ZodString, "many">;
        status: z.ZodEnum<["in_force", "expired", "suspended", "withdrawn"]>;
        canonicalUrl: z.ZodOptional<z.ZodString>;
        keyProvisions: z.ZodArray<z.ZodString, "many">;
    }, "strip", z.ZodTypeAny, {
        status?: "expired" | "in_force" | "suspended" | "withdrawn";
        date?: string;
        name?: string;
        canonicalUrl?: string;
        parties?: string[];
        keyProvisions?: string[];
    }, {
        status?: "expired" | "in_force" | "suspended" | "withdrawn";
        date?: string;
        name?: string;
        canonicalUrl?: string;
        parties?: string[];
        keyProvisions?: string[];
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    treaties?: {
        status?: "expired" | "in_force" | "suspended" | "withdrawn";
        date?: string;
        name?: string;
        canonicalUrl?: string;
        parties?: string[];
        keyProvisions?: string[];
    }[];
}, {
    treaties?: {
        status?: "expired" | "in_force" | "suspended" | "withdrawn";
        date?: string;
        name?: string;
        canonicalUrl?: string;
        parties?: string[];
        keyProvisions?: string[];
    }[];
}>;
export declare const TreatyTextReferenceArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"treaty_text_reference">;
    value: z.ZodObject<{
        treaties: z.ZodArray<z.ZodObject<{
            name: z.ZodString;
            date: z.ZodString;
            parties: z.ZodArray<z.ZodString, "many">;
            status: z.ZodEnum<["in_force", "expired", "suspended", "withdrawn"]>;
            canonicalUrl: z.ZodOptional<z.ZodString>;
            keyProvisions: z.ZodArray<z.ZodString, "many">;
        }, "strip", z.ZodTypeAny, {
            status?: "expired" | "in_force" | "suspended" | "withdrawn";
            date?: string;
            name?: string;
            canonicalUrl?: string;
            parties?: string[];
            keyProvisions?: string[];
        }, {
            status?: "expired" | "in_force" | "suspended" | "withdrawn";
            date?: string;
            name?: string;
            canonicalUrl?: string;
            parties?: string[];
            keyProvisions?: string[];
        }>, "many">;
    }, "strip", z.ZodTypeAny, {
        treaties?: {
            status?: "expired" | "in_force" | "suspended" | "withdrawn";
            date?: string;
            name?: string;
            canonicalUrl?: string;
            parties?: string[];
            keyProvisions?: string[];
        }[];
    }, {
        treaties?: {
            status?: "expired" | "in_force" | "suspended" | "withdrawn";
            date?: string;
            name?: string;
            canonicalUrl?: string;
            parties?: string[];
            keyProvisions?: string[];
        }[];
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        treaties?: {
            status?: "expired" | "in_force" | "suspended" | "withdrawn";
            date?: string;
            name?: string;
            canonicalUrl?: string;
            parties?: string[];
            keyProvisions?: string[];
        }[];
    };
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
    artifactType?: "treaty_text_reference";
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
    value?: {
        treaties?: {
            status?: "expired" | "in_force" | "suspended" | "withdrawn";
            date?: string;
            name?: string;
            canonicalUrl?: string;
            parties?: string[];
            keyProvisions?: string[];
        }[];
    };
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
    artifactType?: "treaty_text_reference";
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
export declare const DiplomaticEventsTimelineValue: z.ZodObject<{
    events: z.ZodArray<z.ZodObject<{
        date: z.ZodString;
        event: z.ZodString;
        participants: z.ZodArray<z.ZodString, "many">;
        outcome: z.ZodOptional<z.ZodString>;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        date?: string;
        source?: string;
        event?: string;
        participants?: string[];
        outcome?: string;
    }, {
        date?: string;
        source?: string;
        event?: string;
        participants?: string[];
        outcome?: string;
    }>, "many">;
    topic: z.ZodString;
    period: z.ZodString;
}, "strip", z.ZodTypeAny, {
    period?: string;
    events?: {
        date?: string;
        source?: string;
        event?: string;
        participants?: string[];
        outcome?: string;
    }[];
    topic?: string;
}, {
    period?: string;
    events?: {
        date?: string;
        source?: string;
        event?: string;
        participants?: string[];
        outcome?: string;
    }[];
    topic?: string;
}>;
export declare const DiplomaticEventsTimelineArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"diplomatic_events_timeline">;
    value: z.ZodObject<{
        events: z.ZodArray<z.ZodObject<{
            date: z.ZodString;
            event: z.ZodString;
            participants: z.ZodArray<z.ZodString, "many">;
            outcome: z.ZodOptional<z.ZodString>;
            source: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            date?: string;
            source?: string;
            event?: string;
            participants?: string[];
            outcome?: string;
        }, {
            date?: string;
            source?: string;
            event?: string;
            participants?: string[];
            outcome?: string;
        }>, "many">;
        topic: z.ZodString;
        period: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        period?: string;
        events?: {
            date?: string;
            source?: string;
            event?: string;
            participants?: string[];
            outcome?: string;
        }[];
        topic?: string;
    }, {
        period?: string;
        events?: {
            date?: string;
            source?: string;
            event?: string;
            participants?: string[];
            outcome?: string;
        }[];
        topic?: string;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        period?: string;
        events?: {
            date?: string;
            source?: string;
            event?: string;
            participants?: string[];
            outcome?: string;
        }[];
        topic?: string;
    };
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
    artifactType?: "diplomatic_events_timeline";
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
    value?: {
        period?: string;
        events?: {
            date?: string;
            source?: string;
            event?: string;
            participants?: string[];
            outcome?: string;
        }[];
        topic?: string;
    };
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
    artifactType?: "diplomatic_events_timeline";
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
export declare const BattlefieldTrendSummaryValue: z.ZodObject<{
    conflict: z.ZodString;
    period: z.ZodString;
    window: z.ZodString;
    overallTrend: z.ZodString;
    axes: z.ZodOptional<z.ZodArray<z.ZodObject<{
        axis: z.ZodString;
        trend: z.ZodString;
        keyDevelopments: z.ZodArray<z.ZodString, "many">;
    }, "strip", z.ZodTypeAny, {
        keyDevelopments?: string[];
        trend?: string;
        axis?: string;
    }, {
        keyDevelopments?: string[];
        trend?: string;
        axis?: string;
    }>, "many">>;
    territorialChanges: z.ZodString;
    attritionAssessment: z.ZodString;
    source: z.ZodString;
}, "strip", z.ZodTypeAny, {
    source?: string;
    conflict?: string;
    period?: string;
    window?: string;
    overallTrend?: string;
    axes?: {
        keyDevelopments?: string[];
        trend?: string;
        axis?: string;
    }[];
    territorialChanges?: string;
    attritionAssessment?: string;
}, {
    source?: string;
    conflict?: string;
    period?: string;
    window?: string;
    overallTrend?: string;
    axes?: {
        keyDevelopments?: string[];
        trend?: string;
        axis?: string;
    }[];
    territorialChanges?: string;
    attritionAssessment?: string;
}>;
export declare const BattlefieldTrendSummaryArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"battlefield_trend_summary">;
    value: z.ZodObject<{
        conflict: z.ZodString;
        period: z.ZodString;
        window: z.ZodString;
        overallTrend: z.ZodString;
        axes: z.ZodOptional<z.ZodArray<z.ZodObject<{
            axis: z.ZodString;
            trend: z.ZodString;
            keyDevelopments: z.ZodArray<z.ZodString, "many">;
        }, "strip", z.ZodTypeAny, {
            keyDevelopments?: string[];
            trend?: string;
            axis?: string;
        }, {
            keyDevelopments?: string[];
            trend?: string;
            axis?: string;
        }>, "many">>;
        territorialChanges: z.ZodString;
        attritionAssessment: z.ZodString;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        source?: string;
        conflict?: string;
        period?: string;
        window?: string;
        overallTrend?: string;
        axes?: {
            keyDevelopments?: string[];
            trend?: string;
            axis?: string;
        }[];
        territorialChanges?: string;
        attritionAssessment?: string;
    }, {
        source?: string;
        conflict?: string;
        period?: string;
        window?: string;
        overallTrend?: string;
        axes?: {
            keyDevelopments?: string[];
            trend?: string;
            axis?: string;
        }[];
        territorialChanges?: string;
        attritionAssessment?: string;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        source?: string;
        conflict?: string;
        period?: string;
        window?: string;
        overallTrend?: string;
        axes?: {
            keyDevelopments?: string[];
            trend?: string;
            axis?: string;
        }[];
        territorialChanges?: string;
        attritionAssessment?: string;
    };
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
    artifactType?: "battlefield_trend_summary";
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
    value?: {
        source?: string;
        conflict?: string;
        period?: string;
        window?: string;
        overallTrend?: string;
        axes?: {
            keyDevelopments?: string[];
            trend?: string;
            axis?: string;
        }[];
        territorialChanges?: string;
        attritionAssessment?: string;
    };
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
    artifactType?: "battlefield_trend_summary";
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
export declare const FrontlineSnapshotValue: z.ZodObject<{
    conflict: z.ZodString;
    asOfDate: z.ZodString;
    axes: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        status: z.ZodString;
        recentChanges: z.ZodArray<z.ZodString, "many">;
    }, "strip", z.ZodTypeAny, {
        status?: string;
        name?: string;
        recentChanges?: string[];
    }, {
        status?: string;
        name?: string;
        recentChanges?: string[];
    }>, "many">;
    overallAssessment: z.ZodString;
    source: z.ZodString;
}, "strip", z.ZodTypeAny, {
    source?: string;
    conflict?: string;
    asOfDate?: string;
    axes?: {
        status?: string;
        name?: string;
        recentChanges?: string[];
    }[];
    overallAssessment?: string;
}, {
    source?: string;
    conflict?: string;
    asOfDate?: string;
    axes?: {
        status?: string;
        name?: string;
        recentChanges?: string[];
    }[];
    overallAssessment?: string;
}>;
export declare const FrontlineSnapshotArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"frontline_snapshot">;
    value: z.ZodObject<{
        conflict: z.ZodString;
        asOfDate: z.ZodString;
        axes: z.ZodArray<z.ZodObject<{
            name: z.ZodString;
            status: z.ZodString;
            recentChanges: z.ZodArray<z.ZodString, "many">;
        }, "strip", z.ZodTypeAny, {
            status?: string;
            name?: string;
            recentChanges?: string[];
        }, {
            status?: string;
            name?: string;
            recentChanges?: string[];
        }>, "many">;
        overallAssessment: z.ZodString;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        source?: string;
        conflict?: string;
        asOfDate?: string;
        axes?: {
            status?: string;
            name?: string;
            recentChanges?: string[];
        }[];
        overallAssessment?: string;
    }, {
        source?: string;
        conflict?: string;
        asOfDate?: string;
        axes?: {
            status?: string;
            name?: string;
            recentChanges?: string[];
        }[];
        overallAssessment?: string;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        source?: string;
        conflict?: string;
        asOfDate?: string;
        axes?: {
            status?: string;
            name?: string;
            recentChanges?: string[];
        }[];
        overallAssessment?: string;
    };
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
    artifactType?: "frontline_snapshot";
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
    value?: {
        source?: string;
        conflict?: string;
        asOfDate?: string;
        axes?: {
            status?: string;
            name?: string;
            recentChanges?: string[];
        }[];
        overallAssessment?: string;
    };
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
    artifactType?: "frontline_snapshot";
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
export declare const ForceGenerationSignalsValue: z.ZodObject<{
    country: z.ZodString;
    signals: z.ZodArray<z.ZodObject<{
        date: z.ZodString;
        type: z.ZodEnum<["mobilization", "recruitment", "rotation", "deployment", "training"]>;
        description: z.ZodString;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        type?: "deployment" | "mobilization" | "recruitment" | "rotation" | "training";
        date?: string;
        source?: string;
    }, {
        description?: string;
        type?: "deployment" | "mobilization" | "recruitment" | "rotation" | "training";
        date?: string;
        source?: string;
    }>, "many">;
    period: z.ZodString;
    overallAssessment: z.ZodString;
}, "strip", z.ZodTypeAny, {
    signals?: {
        description?: string;
        type?: "deployment" | "mobilization" | "recruitment" | "rotation" | "training";
        date?: string;
        source?: string;
    }[];
    country?: string;
    period?: string;
    overallAssessment?: string;
}, {
    signals?: {
        description?: string;
        type?: "deployment" | "mobilization" | "recruitment" | "rotation" | "training";
        date?: string;
        source?: string;
    }[];
    country?: string;
    period?: string;
    overallAssessment?: string;
}>;
export declare const ForceGenerationSignalsArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"force_generation_signals">;
    value: z.ZodObject<{
        country: z.ZodString;
        signals: z.ZodArray<z.ZodObject<{
            date: z.ZodString;
            type: z.ZodEnum<["mobilization", "recruitment", "rotation", "deployment", "training"]>;
            description: z.ZodString;
            source: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            description?: string;
            type?: "deployment" | "mobilization" | "recruitment" | "rotation" | "training";
            date?: string;
            source?: string;
        }, {
            description?: string;
            type?: "deployment" | "mobilization" | "recruitment" | "rotation" | "training";
            date?: string;
            source?: string;
        }>, "many">;
        period: z.ZodString;
        overallAssessment: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        signals?: {
            description?: string;
            type?: "deployment" | "mobilization" | "recruitment" | "rotation" | "training";
            date?: string;
            source?: string;
        }[];
        country?: string;
        period?: string;
        overallAssessment?: string;
    }, {
        signals?: {
            description?: string;
            type?: "deployment" | "mobilization" | "recruitment" | "rotation" | "training";
            date?: string;
            source?: string;
        }[];
        country?: string;
        period?: string;
        overallAssessment?: string;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        signals?: {
            description?: string;
            type?: "deployment" | "mobilization" | "recruitment" | "rotation" | "training";
            date?: string;
            source?: string;
        }[];
        country?: string;
        period?: string;
        overallAssessment?: string;
    };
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
    artifactType?: "force_generation_signals";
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
    value?: {
        signals?: {
            description?: string;
            type?: "deployment" | "mobilization" | "recruitment" | "rotation" | "training";
            date?: string;
            source?: string;
        }[];
        country?: string;
        period?: string;
        overallAssessment?: string;
    };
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
    artifactType?: "force_generation_signals";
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
export declare const WeaponsTransferStatusValue: z.ZodObject<{
    recipient: z.ZodString;
    transfers: z.ZodArray<z.ZodObject<{
        system: z.ZodString;
        provider: z.ZodString;
        status: z.ZodEnum<["announced", "in_transit", "delivered", "training", "operational"]>;
        date: z.ZodString;
        quantity: z.ZodOptional<z.ZodString>;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        status?: "training" | "announced" | "in_transit" | "delivered" | "operational";
        date?: string;
        source?: string;
        system?: string;
        provider?: string;
        quantity?: string;
    }, {
        status?: "training" | "announced" | "in_transit" | "delivered" | "operational";
        date?: string;
        source?: string;
        system?: string;
        provider?: string;
        quantity?: string;
    }>, "many">;
    period: z.ZodString;
}, "strip", z.ZodTypeAny, {
    period?: string;
    recipient?: string;
    transfers?: {
        status?: "training" | "announced" | "in_transit" | "delivered" | "operational";
        date?: string;
        source?: string;
        system?: string;
        provider?: string;
        quantity?: string;
    }[];
}, {
    period?: string;
    recipient?: string;
    transfers?: {
        status?: "training" | "announced" | "in_transit" | "delivered" | "operational";
        date?: string;
        source?: string;
        system?: string;
        provider?: string;
        quantity?: string;
    }[];
}>;
export declare const WeaponsTransferStatusArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"weapons_transfer_status">;
    value: z.ZodObject<{
        recipient: z.ZodString;
        transfers: z.ZodArray<z.ZodObject<{
            system: z.ZodString;
            provider: z.ZodString;
            status: z.ZodEnum<["announced", "in_transit", "delivered", "training", "operational"]>;
            date: z.ZodString;
            quantity: z.ZodOptional<z.ZodString>;
            source: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            status?: "training" | "announced" | "in_transit" | "delivered" | "operational";
            date?: string;
            source?: string;
            system?: string;
            provider?: string;
            quantity?: string;
        }, {
            status?: "training" | "announced" | "in_transit" | "delivered" | "operational";
            date?: string;
            source?: string;
            system?: string;
            provider?: string;
            quantity?: string;
        }>, "many">;
        period: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        period?: string;
        recipient?: string;
        transfers?: {
            status?: "training" | "announced" | "in_transit" | "delivered" | "operational";
            date?: string;
            source?: string;
            system?: string;
            provider?: string;
            quantity?: string;
        }[];
    }, {
        period?: string;
        recipient?: string;
        transfers?: {
            status?: "training" | "announced" | "in_transit" | "delivered" | "operational";
            date?: string;
            source?: string;
            system?: string;
            provider?: string;
            quantity?: string;
        }[];
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        period?: string;
        recipient?: string;
        transfers?: {
            status?: "training" | "announced" | "in_transit" | "delivered" | "operational";
            date?: string;
            source?: string;
            system?: string;
            provider?: string;
            quantity?: string;
        }[];
    };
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
    artifactType?: "weapons_transfer_status";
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
    value?: {
        period?: string;
        recipient?: string;
        transfers?: {
            status?: "training" | "announced" | "in_transit" | "delivered" | "operational";
            date?: string;
            source?: string;
            system?: string;
            provider?: string;
            quantity?: string;
        }[];
    };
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
    artifactType?: "weapons_transfer_status";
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
export declare const StrikeCampaignSummaryValue: z.ZodObject<{
    conflict: z.ZodString;
    period: z.ZodString;
    targetCategories: z.ZodArray<z.ZodObject<{
        category: z.ZodString;
        frequency: z.ZodString;
        examples: z.ZodArray<z.ZodString, "many">;
    }, "strip", z.ZodTypeAny, {
        frequency?: string;
        category?: string;
        examples?: string[];
    }, {
        frequency?: string;
        category?: string;
        examples?: string[];
    }>, "many">;
    overallIntensity: z.ZodEnum<["high", "moderate", "low", "sporadic"]>;
    source: z.ZodString;
}, "strip", z.ZodTypeAny, {
    source?: string;
    conflict?: string;
    period?: string;
    targetCategories?: {
        frequency?: string;
        category?: string;
        examples?: string[];
    }[];
    overallIntensity?: "high" | "low" | "moderate" | "sporadic";
}, {
    source?: string;
    conflict?: string;
    period?: string;
    targetCategories?: {
        frequency?: string;
        category?: string;
        examples?: string[];
    }[];
    overallIntensity?: "high" | "low" | "moderate" | "sporadic";
}>;
export declare const StrikeCampaignSummaryArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"strike_campaign_summary">;
    value: z.ZodObject<{
        conflict: z.ZodString;
        period: z.ZodString;
        targetCategories: z.ZodArray<z.ZodObject<{
            category: z.ZodString;
            frequency: z.ZodString;
            examples: z.ZodArray<z.ZodString, "many">;
        }, "strip", z.ZodTypeAny, {
            frequency?: string;
            category?: string;
            examples?: string[];
        }, {
            frequency?: string;
            category?: string;
            examples?: string[];
        }>, "many">;
        overallIntensity: z.ZodEnum<["high", "moderate", "low", "sporadic"]>;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        source?: string;
        conflict?: string;
        period?: string;
        targetCategories?: {
            frequency?: string;
            category?: string;
            examples?: string[];
        }[];
        overallIntensity?: "high" | "low" | "moderate" | "sporadic";
    }, {
        source?: string;
        conflict?: string;
        period?: string;
        targetCategories?: {
            frequency?: string;
            category?: string;
            examples?: string[];
        }[];
        overallIntensity?: "high" | "low" | "moderate" | "sporadic";
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        source?: string;
        conflict?: string;
        period?: string;
        targetCategories?: {
            frequency?: string;
            category?: string;
            examples?: string[];
        }[];
        overallIntensity?: "high" | "low" | "moderate" | "sporadic";
    };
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
    artifactType?: "strike_campaign_summary";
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
    value?: {
        source?: string;
        conflict?: string;
        period?: string;
        targetCategories?: {
            frequency?: string;
            category?: string;
            examples?: string[];
        }[];
        overallIntensity?: "high" | "low" | "moderate" | "sporadic";
    };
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
    artifactType?: "strike_campaign_summary";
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
export declare const DomesticUnrestSignalsValue: z.ZodObject<{
    country: z.ZodString;
    events: z.ZodArray<z.ZodObject<{
        date: z.ZodString;
        type: z.ZodEnum<["protest", "strike", "riot", "demonstration", "other"]>;
        location: z.ZodString;
        description: z.ZodString;
        scale: z.ZodOptional<z.ZodEnum<["small", "medium", "large", "unknown"]>>;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        type?: "strike" | "other" | "protest" | "riot" | "demonstration";
        date?: string;
        source?: string;
        location?: string;
        scale?: "unknown" | "small" | "medium" | "large";
    }, {
        description?: string;
        type?: "strike" | "other" | "protest" | "riot" | "demonstration";
        date?: string;
        source?: string;
        location?: string;
        scale?: "unknown" | "small" | "medium" | "large";
    }>, "many">;
    period: z.ZodString;
}, "strip", z.ZodTypeAny, {
    country?: string;
    period?: string;
    events?: {
        description?: string;
        type?: "strike" | "other" | "protest" | "riot" | "demonstration";
        date?: string;
        source?: string;
        location?: string;
        scale?: "unknown" | "small" | "medium" | "large";
    }[];
}, {
    country?: string;
    period?: string;
    events?: {
        description?: string;
        type?: "strike" | "other" | "protest" | "riot" | "demonstration";
        date?: string;
        source?: string;
        location?: string;
        scale?: "unknown" | "small" | "medium" | "large";
    }[];
}>;
export declare const DomesticUnrestSignalsArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"domestic_unrest_signals">;
    value: z.ZodObject<{
        country: z.ZodString;
        events: z.ZodArray<z.ZodObject<{
            date: z.ZodString;
            type: z.ZodEnum<["protest", "strike", "riot", "demonstration", "other"]>;
            location: z.ZodString;
            description: z.ZodString;
            scale: z.ZodOptional<z.ZodEnum<["small", "medium", "large", "unknown"]>>;
            source: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            description?: string;
            type?: "strike" | "other" | "protest" | "riot" | "demonstration";
            date?: string;
            source?: string;
            location?: string;
            scale?: "unknown" | "small" | "medium" | "large";
        }, {
            description?: string;
            type?: "strike" | "other" | "protest" | "riot" | "demonstration";
            date?: string;
            source?: string;
            location?: string;
            scale?: "unknown" | "small" | "medium" | "large";
        }>, "many">;
        period: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        country?: string;
        period?: string;
        events?: {
            description?: string;
            type?: "strike" | "other" | "protest" | "riot" | "demonstration";
            date?: string;
            source?: string;
            location?: string;
            scale?: "unknown" | "small" | "medium" | "large";
        }[];
    }, {
        country?: string;
        period?: string;
        events?: {
            description?: string;
            type?: "strike" | "other" | "protest" | "riot" | "demonstration";
            date?: string;
            source?: string;
            location?: string;
            scale?: "unknown" | "small" | "medium" | "large";
        }[];
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        country?: string;
        period?: string;
        events?: {
            description?: string;
            type?: "strike" | "other" | "protest" | "riot" | "demonstration";
            date?: string;
            source?: string;
            location?: string;
            scale?: "unknown" | "small" | "medium" | "large";
        }[];
    };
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
    artifactType?: "domestic_unrest_signals";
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
    value?: {
        country?: string;
        period?: string;
        events?: {
            description?: string;
            type?: "strike" | "other" | "protest" | "riot" | "demonstration";
            date?: string;
            source?: string;
            location?: string;
            scale?: "unknown" | "small" | "medium" | "large";
        }[];
    };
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
    artifactType?: "domestic_unrest_signals";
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
export declare const EliteFractureSignalsValue: z.ZodObject<{
    country: z.ZodString;
    signals: z.ZodArray<z.ZodObject<{
        date: z.ZodString;
        type: z.ZodString;
        actors: z.ZodArray<z.ZodString, "many">;
        description: z.ZodString;
        significance: z.ZodEnum<["high", "medium", "low"]>;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        type?: string;
        date?: string;
        source?: string;
        actors?: string[];
        significance?: "high" | "medium" | "low";
    }, {
        description?: string;
        type?: string;
        date?: string;
        source?: string;
        actors?: string[];
        significance?: "high" | "medium" | "low";
    }>, "many">;
    period: z.ZodString;
    caveat: z.ZodString;
}, "strip", z.ZodTypeAny, {
    signals?: {
        description?: string;
        type?: string;
        date?: string;
        source?: string;
        actors?: string[];
        significance?: "high" | "medium" | "low";
    }[];
    country?: string;
    period?: string;
    caveat?: string;
}, {
    signals?: {
        description?: string;
        type?: string;
        date?: string;
        source?: string;
        actors?: string[];
        significance?: "high" | "medium" | "low";
    }[];
    country?: string;
    period?: string;
    caveat?: string;
}>;
export declare const EliteFractureSignalsArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"elite_fracture_signals">;
    value: z.ZodObject<{
        country: z.ZodString;
        signals: z.ZodArray<z.ZodObject<{
            date: z.ZodString;
            type: z.ZodString;
            actors: z.ZodArray<z.ZodString, "many">;
            description: z.ZodString;
            significance: z.ZodEnum<["high", "medium", "low"]>;
            source: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            description?: string;
            type?: string;
            date?: string;
            source?: string;
            actors?: string[];
            significance?: "high" | "medium" | "low";
        }, {
            description?: string;
            type?: string;
            date?: string;
            source?: string;
            actors?: string[];
            significance?: "high" | "medium" | "low";
        }>, "many">;
        period: z.ZodString;
        caveat: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        signals?: {
            description?: string;
            type?: string;
            date?: string;
            source?: string;
            actors?: string[];
            significance?: "high" | "medium" | "low";
        }[];
        country?: string;
        period?: string;
        caveat?: string;
    }, {
        signals?: {
            description?: string;
            type?: string;
            date?: string;
            source?: string;
            actors?: string[];
            significance?: "high" | "medium" | "low";
        }[];
        country?: string;
        period?: string;
        caveat?: string;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        signals?: {
            description?: string;
            type?: string;
            date?: string;
            source?: string;
            actors?: string[];
            significance?: "high" | "medium" | "low";
        }[];
        country?: string;
        period?: string;
        caveat?: string;
    };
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
    artifactType?: "elite_fracture_signals";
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
    value?: {
        signals?: {
            description?: string;
            type?: string;
            date?: string;
            source?: string;
            actors?: string[];
            significance?: "high" | "medium" | "low";
        }[];
        country?: string;
        period?: string;
        caveat?: string;
    };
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
    artifactType?: "elite_fracture_signals";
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
export declare const ElectionCalendarValue: z.ZodObject<{
    country: z.ZodString;
    elections: z.ZodArray<z.ZodObject<{
        date: z.ZodString;
        type: z.ZodString;
        status: z.ZodEnum<["scheduled", "postponed", "completed", "cancelled"]>;
        keyMilestones: z.ZodOptional<z.ZodArray<z.ZodObject<{
            date: z.ZodString;
            milestone: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            date?: string;
            milestone?: string;
        }, {
            date?: string;
            milestone?: string;
        }>, "many">>;
    }, "strip", z.ZodTypeAny, {
        type?: string;
        status?: "scheduled" | "cancelled" | "postponed" | "completed";
        date?: string;
        keyMilestones?: {
            date?: string;
            milestone?: string;
        }[];
    }, {
        type?: string;
        status?: "scheduled" | "cancelled" | "postponed" | "completed";
        date?: string;
        keyMilestones?: {
            date?: string;
            milestone?: string;
        }[];
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    country?: string;
    elections?: {
        type?: string;
        status?: "scheduled" | "cancelled" | "postponed" | "completed";
        date?: string;
        keyMilestones?: {
            date?: string;
            milestone?: string;
        }[];
    }[];
}, {
    country?: string;
    elections?: {
        type?: string;
        status?: "scheduled" | "cancelled" | "postponed" | "completed";
        date?: string;
        keyMilestones?: {
            date?: string;
            milestone?: string;
        }[];
    }[];
}>;
export declare const ElectionCalendarArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"election_calendar">;
    value: z.ZodObject<{
        country: z.ZodString;
        elections: z.ZodArray<z.ZodObject<{
            date: z.ZodString;
            type: z.ZodString;
            status: z.ZodEnum<["scheduled", "postponed", "completed", "cancelled"]>;
            keyMilestones: z.ZodOptional<z.ZodArray<z.ZodObject<{
                date: z.ZodString;
                milestone: z.ZodString;
            }, "strip", z.ZodTypeAny, {
                date?: string;
                milestone?: string;
            }, {
                date?: string;
                milestone?: string;
            }>, "many">>;
        }, "strip", z.ZodTypeAny, {
            type?: string;
            status?: "scheduled" | "cancelled" | "postponed" | "completed";
            date?: string;
            keyMilestones?: {
                date?: string;
                milestone?: string;
            }[];
        }, {
            type?: string;
            status?: "scheduled" | "cancelled" | "postponed" | "completed";
            date?: string;
            keyMilestones?: {
                date?: string;
                milestone?: string;
            }[];
        }>, "many">;
    }, "strip", z.ZodTypeAny, {
        country?: string;
        elections?: {
            type?: string;
            status?: "scheduled" | "cancelled" | "postponed" | "completed";
            date?: string;
            keyMilestones?: {
                date?: string;
                milestone?: string;
            }[];
        }[];
    }, {
        country?: string;
        elections?: {
            type?: string;
            status?: "scheduled" | "cancelled" | "postponed" | "completed";
            date?: string;
            keyMilestones?: {
                date?: string;
                milestone?: string;
            }[];
        }[];
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        country?: string;
        elections?: {
            type?: string;
            status?: "scheduled" | "cancelled" | "postponed" | "completed";
            date?: string;
            keyMilestones?: {
                date?: string;
                milestone?: string;
            }[];
        }[];
    };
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
    artifactType?: "election_calendar";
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
    value?: {
        country?: string;
        elections?: {
            type?: string;
            status?: "scheduled" | "cancelled" | "postponed" | "completed";
            date?: string;
            keyMilestones?: {
                date?: string;
                milestone?: string;
            }[];
        }[];
    };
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
    artifactType?: "election_calendar";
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
export declare const LegislativeActionsValue: z.ZodObject<{
    country: z.ZodString;
    actions: z.ZodArray<z.ZodObject<{
        date: z.ZodString;
        type: z.ZodString;
        title: z.ZodString;
        summary: z.ZodString;
        significance: z.ZodString;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        type?: string;
        date?: string;
        source?: string;
        summary?: string;
        title?: string;
        significance?: string;
    }, {
        type?: string;
        date?: string;
        source?: string;
        summary?: string;
        title?: string;
        significance?: string;
    }>, "many">;
    period: z.ZodString;
}, "strip", z.ZodTypeAny, {
    country?: string;
    period?: string;
    actions?: {
        type?: string;
        date?: string;
        source?: string;
        summary?: string;
        title?: string;
        significance?: string;
    }[];
}, {
    country?: string;
    period?: string;
    actions?: {
        type?: string;
        date?: string;
        source?: string;
        summary?: string;
        title?: string;
        significance?: string;
    }[];
}>;
export declare const LegislativeActionsArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"legislative_actions">;
    value: z.ZodObject<{
        country: z.ZodString;
        actions: z.ZodArray<z.ZodObject<{
            date: z.ZodString;
            type: z.ZodString;
            title: z.ZodString;
            summary: z.ZodString;
            significance: z.ZodString;
            source: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            type?: string;
            date?: string;
            source?: string;
            summary?: string;
            title?: string;
            significance?: string;
        }, {
            type?: string;
            date?: string;
            source?: string;
            summary?: string;
            title?: string;
            significance?: string;
        }>, "many">;
        period: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        country?: string;
        period?: string;
        actions?: {
            type?: string;
            date?: string;
            source?: string;
            summary?: string;
            title?: string;
            significance?: string;
        }[];
    }, {
        country?: string;
        period?: string;
        actions?: {
            type?: string;
            date?: string;
            source?: string;
            summary?: string;
            title?: string;
            significance?: string;
        }[];
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        country?: string;
        period?: string;
        actions?: {
            type?: string;
            date?: string;
            source?: string;
            summary?: string;
            title?: string;
            significance?: string;
        }[];
    };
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
    artifactType?: "legislative_actions";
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
    value?: {
        country?: string;
        period?: string;
        actions?: {
            type?: string;
            date?: string;
            source?: string;
            summary?: string;
            title?: string;
            significance?: string;
        }[];
    };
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
    artifactType?: "legislative_actions";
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
export declare const RefugeeFlowSnapshotValue: z.ZodObject<{
    conflict: z.ZodString;
    asOfDate: z.ZodString;
    totalDisplaced: z.ZodString;
    breakdown: z.ZodArray<z.ZodObject<{
        destination: z.ZodString;
        count: z.ZodString;
        trend: z.ZodEnum<["increasing", "stable", "decreasing", "unknown"]>;
    }, "strip", z.ZodTypeAny, {
        count?: string;
        trend?: "unknown" | "stable" | "increasing" | "decreasing";
        destination?: string;
    }, {
        count?: string;
        trend?: "unknown" | "stable" | "increasing" | "decreasing";
        destination?: string;
    }>, "many">;
    source: z.ZodString;
}, "strip", z.ZodTypeAny, {
    source?: string;
    breakdown?: {
        count?: string;
        trend?: "unknown" | "stable" | "increasing" | "decreasing";
        destination?: string;
    }[];
    conflict?: string;
    asOfDate?: string;
    totalDisplaced?: string;
}, {
    source?: string;
    breakdown?: {
        count?: string;
        trend?: "unknown" | "stable" | "increasing" | "decreasing";
        destination?: string;
    }[];
    conflict?: string;
    asOfDate?: string;
    totalDisplaced?: string;
}>;
export declare const RefugeeFlowSnapshotArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"refugee_flow_snapshot">;
    value: z.ZodObject<{
        conflict: z.ZodString;
        asOfDate: z.ZodString;
        totalDisplaced: z.ZodString;
        breakdown: z.ZodArray<z.ZodObject<{
            destination: z.ZodString;
            count: z.ZodString;
            trend: z.ZodEnum<["increasing", "stable", "decreasing", "unknown"]>;
        }, "strip", z.ZodTypeAny, {
            count?: string;
            trend?: "unknown" | "stable" | "increasing" | "decreasing";
            destination?: string;
        }, {
            count?: string;
            trend?: "unknown" | "stable" | "increasing" | "decreasing";
            destination?: string;
        }>, "many">;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        source?: string;
        breakdown?: {
            count?: string;
            trend?: "unknown" | "stable" | "increasing" | "decreasing";
            destination?: string;
        }[];
        conflict?: string;
        asOfDate?: string;
        totalDisplaced?: string;
    }, {
        source?: string;
        breakdown?: {
            count?: string;
            trend?: "unknown" | "stable" | "increasing" | "decreasing";
            destination?: string;
        }[];
        conflict?: string;
        asOfDate?: string;
        totalDisplaced?: string;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        source?: string;
        breakdown?: {
            count?: string;
            trend?: "unknown" | "stable" | "increasing" | "decreasing";
            destination?: string;
        }[];
        conflict?: string;
        asOfDate?: string;
        totalDisplaced?: string;
    };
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
    artifactType?: "refugee_flow_snapshot";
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
    value?: {
        source?: string;
        breakdown?: {
            count?: string;
            trend?: "unknown" | "stable" | "increasing" | "decreasing";
            destination?: string;
        }[];
        conflict?: string;
        asOfDate?: string;
        totalDisplaced?: string;
    };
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
    artifactType?: "refugee_flow_snapshot";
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
export declare const HumanitarianAccessStatusValue: z.ZodObject<{
    region: z.ZodString;
    asOfDate: z.ZodString;
    overallAccess: z.ZodEnum<["full", "partial", "severely_restricted", "no_access"]>;
    corridors: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        status: z.ZodEnum<["open", "limited", "closed", "contested"]>;
        lastUpdate: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        status?: "contested" | "limited" | "open" | "closed";
        name?: string;
        lastUpdate?: string;
    }, {
        status?: "contested" | "limited" | "open" | "closed";
        name?: string;
        lastUpdate?: string;
    }>, "many">;
    keyConstraints: z.ZodArray<z.ZodString, "many">;
    source: z.ZodString;
}, "strip", z.ZodTypeAny, {
    region?: string;
    source?: string;
    asOfDate?: string;
    overallAccess?: "partial" | "full" | "severely_restricted" | "no_access";
    corridors?: {
        status?: "contested" | "limited" | "open" | "closed";
        name?: string;
        lastUpdate?: string;
    }[];
    keyConstraints?: string[];
}, {
    region?: string;
    source?: string;
    asOfDate?: string;
    overallAccess?: "partial" | "full" | "severely_restricted" | "no_access";
    corridors?: {
        status?: "contested" | "limited" | "open" | "closed";
        name?: string;
        lastUpdate?: string;
    }[];
    keyConstraints?: string[];
}>;
export declare const HumanitarianAccessStatusArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"humanitarian_access_status">;
    value: z.ZodObject<{
        region: z.ZodString;
        asOfDate: z.ZodString;
        overallAccess: z.ZodEnum<["full", "partial", "severely_restricted", "no_access"]>;
        corridors: z.ZodArray<z.ZodObject<{
            name: z.ZodString;
            status: z.ZodEnum<["open", "limited", "closed", "contested"]>;
            lastUpdate: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            status?: "contested" | "limited" | "open" | "closed";
            name?: string;
            lastUpdate?: string;
        }, {
            status?: "contested" | "limited" | "open" | "closed";
            name?: string;
            lastUpdate?: string;
        }>, "many">;
        keyConstraints: z.ZodArray<z.ZodString, "many">;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        region?: string;
        source?: string;
        asOfDate?: string;
        overallAccess?: "partial" | "full" | "severely_restricted" | "no_access";
        corridors?: {
            status?: "contested" | "limited" | "open" | "closed";
            name?: string;
            lastUpdate?: string;
        }[];
        keyConstraints?: string[];
    }, {
        region?: string;
        source?: string;
        asOfDate?: string;
        overallAccess?: "partial" | "full" | "severely_restricted" | "no_access";
        corridors?: {
            status?: "contested" | "limited" | "open" | "closed";
            name?: string;
            lastUpdate?: string;
        }[];
        keyConstraints?: string[];
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        region?: string;
        source?: string;
        asOfDate?: string;
        overallAccess?: "partial" | "full" | "severely_restricted" | "no_access";
        corridors?: {
            status?: "contested" | "limited" | "open" | "closed";
            name?: string;
            lastUpdate?: string;
        }[];
        keyConstraints?: string[];
    };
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
    artifactType?: "humanitarian_access_status";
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
    value?: {
        region?: string;
        source?: string;
        asOfDate?: string;
        overallAccess?: "partial" | "full" | "severely_restricted" | "no_access";
        corridors?: {
            status?: "contested" | "limited" | "open" | "closed";
            name?: string;
            lastUpdate?: string;
        }[];
        keyConstraints?: string[];
    };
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
    artifactType?: "humanitarian_access_status";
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
export declare const CivilianHarmReportsSummaryValue: z.ZodObject<{
    conflict: z.ZodString;
    period: z.ZodString;
    summary: z.ZodString;
    incidents: z.ZodArray<z.ZodObject<{
        date: z.ZodString;
        location: z.ZodString;
        description: z.ZodString;
        casualties: z.ZodOptional<z.ZodString>;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        date?: string;
        source?: string;
        location?: string;
        casualties?: string;
    }, {
        description?: string;
        date?: string;
        source?: string;
        location?: string;
        casualties?: string;
    }>, "many">;
    caveat: z.ZodString;
}, "strip", z.ZodTypeAny, {
    summary?: string;
    conflict?: string;
    period?: string;
    caveat?: string;
    incidents?: {
        description?: string;
        date?: string;
        source?: string;
        location?: string;
        casualties?: string;
    }[];
}, {
    summary?: string;
    conflict?: string;
    period?: string;
    caveat?: string;
    incidents?: {
        description?: string;
        date?: string;
        source?: string;
        location?: string;
        casualties?: string;
    }[];
}>;
export declare const CivilianHarmReportsSummaryArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"civilian_harm_reports_summary">;
    value: z.ZodObject<{
        conflict: z.ZodString;
        period: z.ZodString;
        summary: z.ZodString;
        incidents: z.ZodArray<z.ZodObject<{
            date: z.ZodString;
            location: z.ZodString;
            description: z.ZodString;
            casualties: z.ZodOptional<z.ZodString>;
            source: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            description?: string;
            date?: string;
            source?: string;
            location?: string;
            casualties?: string;
        }, {
            description?: string;
            date?: string;
            source?: string;
            location?: string;
            casualties?: string;
        }>, "many">;
        caveat: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        summary?: string;
        conflict?: string;
        period?: string;
        caveat?: string;
        incidents?: {
            description?: string;
            date?: string;
            source?: string;
            location?: string;
            casualties?: string;
        }[];
    }, {
        summary?: string;
        conflict?: string;
        period?: string;
        caveat?: string;
        incidents?: {
            description?: string;
            date?: string;
            source?: string;
            location?: string;
            casualties?: string;
        }[];
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        summary?: string;
        conflict?: string;
        period?: string;
        caveat?: string;
        incidents?: {
            description?: string;
            date?: string;
            source?: string;
            location?: string;
            casualties?: string;
        }[];
    };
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
    artifactType?: "civilian_harm_reports_summary";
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
    value?: {
        summary?: string;
        conflict?: string;
        period?: string;
        caveat?: string;
        incidents?: {
            description?: string;
            date?: string;
            source?: string;
            location?: string;
            casualties?: string;
        }[];
    };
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
    artifactType?: "civilian_harm_reports_summary";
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
export declare const HistoricalPrecedentSummaryValue: z.ZodObject<{
    eventType: z.ZodString;
    precedents: z.ZodArray<z.ZodObject<{
        event: z.ZodString;
        year: z.ZodString;
        context: z.ZodString;
        outcome: z.ZodString;
        duration: z.ZodOptional<z.ZodString>;
        citation: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        year?: string;
        event?: string;
        outcome?: string;
        context?: string;
        duration?: string;
        citation?: string;
    }, {
        year?: string;
        event?: string;
        outcome?: string;
        context?: string;
        duration?: string;
        citation?: string;
    }>, "many">;
    synthesis: z.ZodString;
}, "strip", z.ZodTypeAny, {
    eventType?: string;
    precedents?: {
        year?: string;
        event?: string;
        outcome?: string;
        context?: string;
        duration?: string;
        citation?: string;
    }[];
    synthesis?: string;
}, {
    eventType?: string;
    precedents?: {
        year?: string;
        event?: string;
        outcome?: string;
        context?: string;
        duration?: string;
        citation?: string;
    }[];
    synthesis?: string;
}>;
export declare const HistoricalPrecedentSummaryArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"historical_precedent_summary">;
    value: z.ZodObject<{
        eventType: z.ZodString;
        precedents: z.ZodArray<z.ZodObject<{
            event: z.ZodString;
            year: z.ZodString;
            context: z.ZodString;
            outcome: z.ZodString;
            duration: z.ZodOptional<z.ZodString>;
            citation: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            year?: string;
            event?: string;
            outcome?: string;
            context?: string;
            duration?: string;
            citation?: string;
        }, {
            year?: string;
            event?: string;
            outcome?: string;
            context?: string;
            duration?: string;
            citation?: string;
        }>, "many">;
        synthesis: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        eventType?: string;
        precedents?: {
            year?: string;
            event?: string;
            outcome?: string;
            context?: string;
            duration?: string;
            citation?: string;
        }[];
        synthesis?: string;
    }, {
        eventType?: string;
        precedents?: {
            year?: string;
            event?: string;
            outcome?: string;
            context?: string;
            duration?: string;
            citation?: string;
        }[];
        synthesis?: string;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        eventType?: string;
        precedents?: {
            year?: string;
            event?: string;
            outcome?: string;
            context?: string;
            duration?: string;
            citation?: string;
        }[];
        synthesis?: string;
    };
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
    artifactType?: "historical_precedent_summary";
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
    value?: {
        eventType?: string;
        precedents?: {
            year?: string;
            event?: string;
            outcome?: string;
            context?: string;
            duration?: string;
            citation?: string;
        }[];
        synthesis?: string;
    };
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
    artifactType?: "historical_precedent_summary";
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
export declare const AnalogTimelineStatsValue: z.ZodObject<{
    eventType: z.ZodString;
    analogs: z.ZodArray<z.ZodObject<{
        event: z.ZodString;
        startDate: z.ZodString;
        endDate: z.ZodOptional<z.ZodString>;
        durationDays: z.ZodOptional<z.ZodNumber>;
        outcome: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        endDate?: string;
        event?: string;
        outcome?: string;
        startDate?: string;
        durationDays?: number;
    }, {
        endDate?: string;
        event?: string;
        outcome?: string;
        startDate?: string;
        durationDays?: number;
    }>, "many">;
    stats: z.ZodOptional<z.ZodObject<{
        count: z.ZodNumber;
        avgDurationDays: z.ZodOptional<z.ZodNumber>;
        medianDurationDays: z.ZodOptional<z.ZodNumber>;
        outcomeDistribution: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodNumber>>;
    }, "strip", z.ZodTypeAny, {
        count?: number;
        avgDurationDays?: number;
        medianDurationDays?: number;
        outcomeDistribution?: Record<string, number>;
    }, {
        count?: number;
        avgDurationDays?: number;
        medianDurationDays?: number;
        outcomeDistribution?: Record<string, number>;
    }>>;
}, "strip", z.ZodTypeAny, {
    eventType?: string;
    stats?: {
        count?: number;
        avgDurationDays?: number;
        medianDurationDays?: number;
        outcomeDistribution?: Record<string, number>;
    };
    analogs?: {
        endDate?: string;
        event?: string;
        outcome?: string;
        startDate?: string;
        durationDays?: number;
    }[];
}, {
    eventType?: string;
    stats?: {
        count?: number;
        avgDurationDays?: number;
        medianDurationDays?: number;
        outcomeDistribution?: Record<string, number>;
    };
    analogs?: {
        endDate?: string;
        event?: string;
        outcome?: string;
        startDate?: string;
        durationDays?: number;
    }[];
}>;
export declare const AnalogTimelineStatsArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"analog_timeline_stats">;
    value: z.ZodObject<{
        eventType: z.ZodString;
        analogs: z.ZodArray<z.ZodObject<{
            event: z.ZodString;
            startDate: z.ZodString;
            endDate: z.ZodOptional<z.ZodString>;
            durationDays: z.ZodOptional<z.ZodNumber>;
            outcome: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            endDate?: string;
            event?: string;
            outcome?: string;
            startDate?: string;
            durationDays?: number;
        }, {
            endDate?: string;
            event?: string;
            outcome?: string;
            startDate?: string;
            durationDays?: number;
        }>, "many">;
        stats: z.ZodOptional<z.ZodObject<{
            count: z.ZodNumber;
            avgDurationDays: z.ZodOptional<z.ZodNumber>;
            medianDurationDays: z.ZodOptional<z.ZodNumber>;
            outcomeDistribution: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodNumber>>;
        }, "strip", z.ZodTypeAny, {
            count?: number;
            avgDurationDays?: number;
            medianDurationDays?: number;
            outcomeDistribution?: Record<string, number>;
        }, {
            count?: number;
            avgDurationDays?: number;
            medianDurationDays?: number;
            outcomeDistribution?: Record<string, number>;
        }>>;
    }, "strip", z.ZodTypeAny, {
        eventType?: string;
        stats?: {
            count?: number;
            avgDurationDays?: number;
            medianDurationDays?: number;
            outcomeDistribution?: Record<string, number>;
        };
        analogs?: {
            endDate?: string;
            event?: string;
            outcome?: string;
            startDate?: string;
            durationDays?: number;
        }[];
    }, {
        eventType?: string;
        stats?: {
            count?: number;
            avgDurationDays?: number;
            medianDurationDays?: number;
            outcomeDistribution?: Record<string, number>;
        };
        analogs?: {
            endDate?: string;
            event?: string;
            outcome?: string;
            startDate?: string;
            durationDays?: number;
        }[];
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        eventType?: string;
        stats?: {
            count?: number;
            avgDurationDays?: number;
            medianDurationDays?: number;
            outcomeDistribution?: Record<string, number>;
        };
        analogs?: {
            endDate?: string;
            event?: string;
            outcome?: string;
            startDate?: string;
            durationDays?: number;
        }[];
    };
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
    artifactType?: "analog_timeline_stats";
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
    value?: {
        eventType?: string;
        stats?: {
            count?: number;
            avgDurationDays?: number;
            medianDurationDays?: number;
            outcomeDistribution?: Record<string, number>;
        };
        analogs?: {
            endDate?: string;
            event?: string;
            outcome?: string;
            startDate?: string;
            durationDays?: number;
        }[];
    };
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
    artifactType?: "analog_timeline_stats";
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
export declare const BaseRateDataValue: z.ZodObject<{
    eventType: z.ZodString;
    observationPeriod: z.ZodString;
    populationDescription: z.ZodString;
    totalCases: z.ZodNumber;
    outcomeCount: z.ZodNumber;
    baseRate: z.ZodString;
    source: z.ZodString;
    caveat: z.ZodString;
}, "strip", z.ZodTypeAny, {
    source?: string;
    eventType?: string;
    baseRate?: string;
    caveat?: string;
    observationPeriod?: string;
    populationDescription?: string;
    totalCases?: number;
    outcomeCount?: number;
}, {
    source?: string;
    eventType?: string;
    baseRate?: string;
    caveat?: string;
    observationPeriod?: string;
    populationDescription?: string;
    totalCases?: number;
    outcomeCount?: number;
}>;
export declare const BaseRateDataArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"base_rate_data">;
    value: z.ZodObject<{
        eventType: z.ZodString;
        observationPeriod: z.ZodString;
        populationDescription: z.ZodString;
        totalCases: z.ZodNumber;
        outcomeCount: z.ZodNumber;
        baseRate: z.ZodString;
        source: z.ZodString;
        caveat: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        source?: string;
        eventType?: string;
        baseRate?: string;
        caveat?: string;
        observationPeriod?: string;
        populationDescription?: string;
        totalCases?: number;
        outcomeCount?: number;
    }, {
        source?: string;
        eventType?: string;
        baseRate?: string;
        caveat?: string;
        observationPeriod?: string;
        populationDescription?: string;
        totalCases?: number;
        outcomeCount?: number;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        source?: string;
        eventType?: string;
        baseRate?: string;
        caveat?: string;
        observationPeriod?: string;
        populationDescription?: string;
        totalCases?: number;
        outcomeCount?: number;
    };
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
    artifactType?: "base_rate_data";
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
    value?: {
        source?: string;
        eventType?: string;
        baseRate?: string;
        caveat?: string;
        observationPeriod?: string;
        populationDescription?: string;
        totalCases?: number;
        outcomeCount?: number;
    };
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
    artifactType?: "base_rate_data";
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
/**
 * General context artifact - only used when all authoritative providers fail
 * Must be clearly labeled as contextual background, NOT factual claims
 */
export declare const GeneralContextValue: z.ZodObject<{
    contentType: z.ZodLiteral<"contextual_background">;
    background: z.ZodString;
    topics: z.ZodArray<z.ZodString, "many">;
    limitations: z.ZodString;
    disclaimer: z.ZodString;
}, "strip", z.ZodTypeAny, {
    contentType?: "contextual_background";
    background?: string;
    topics?: string[];
    limitations?: string;
    disclaimer?: string;
}, {
    contentType?: "contextual_background";
    background?: string;
    topics?: string[];
    limitations?: string;
    disclaimer?: string;
}>;
export declare const GeneralContextArtifact: z.ZodObject<{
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
} & {
    artifactType: z.ZodLiteral<"general_context">;
    value: z.ZodObject<{
        contentType: z.ZodLiteral<"contextual_background">;
        background: z.ZodString;
        topics: z.ZodArray<z.ZodString, "many">;
        limitations: z.ZodString;
        disclaimer: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        contentType?: "contextual_background";
        background?: string;
        topics?: string[];
        limitations?: string;
        disclaimer?: string;
    }, {
        contentType?: "contextual_background";
        background?: string;
        topics?: string[];
        limitations?: string;
        disclaimer?: string;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        contentType?: "contextual_background";
        background?: string;
        topics?: string[];
        limitations?: string;
        disclaimer?: string;
    };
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
    artifactType?: "general_context";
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
    value?: {
        contentType?: "contextual_background";
        background?: string;
        topics?: string[];
        limitations?: string;
        disclaimer?: string;
    };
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
    artifactType?: "general_context";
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
export declare const GlobalFullSetArtifactType: z.ZodEnum<["oil_prices", "gas_prices_europe", "commodity_prices", "fx_rates", "shipping_rates", "global_risk_events_timeline", "sanctions_policy_update", "trade_flow_snapshot", "economic_pressure_indicators", "peace_process_status", "mediator_activity", "official_statements", "treaty_text_reference", "diplomatic_events_timeline", "battlefield_trend_summary", "frontline_snapshot", "force_generation_signals", "weapons_transfer_status", "strike_campaign_summary", "domestic_unrest_signals", "elite_fracture_signals", "election_calendar", "legislative_actions", "refugee_flow_snapshot", "humanitarian_access_status", "civilian_harm_reports_summary", "historical_precedent_summary", "analog_timeline_stats", "base_rate_data", "general_context"]>;
export type GlobalFullSetArtifactTypeEnum = z.infer<typeof GlobalFullSetArtifactType>;
export declare const ARTIFACT_SCHEMAS_V2: Record<GlobalFullSetArtifactTypeEnum, z.ZodSchema>;
/**
 * Validate artifact against schema
 */
export declare function validateArtifactV2(artifactType: string, data: unknown): {
    valid: boolean;
    errors?: string[];
};
/**
 * Check if artifact is stale based on TTL
 */
export declare function isArtifactStaleV2(asOf: string, ttlDays: number | null): boolean;
/**
 * Create artifact key for RTDB storage
 */
export declare function getArtifactKey(artifactType: string, scope: ArtifactScopeType, region?: string, marketId?: string, bucket?: string, date?: string): string;
/**
 * Create blank artifact envelope
 * CRITICAL: Does NOT assign region/marketId to avoid undefined values
 */
export declare function createBlankEnvelope(artifactType: string, scope: ArtifactScopeType, ttlDays: number | null, options?: {
    region?: string;
    marketId?: string;
    provider?: SourceProviderType;
    tier?: SourceTierType;
}): ArtifactEnvelopeType;
/** @deprecated Use ArtifactEnvelopeType instead */
export type BaseArtifactType = ArtifactEnvelopeType;
//# sourceMappingURL=artifact-schemas.d.ts.map