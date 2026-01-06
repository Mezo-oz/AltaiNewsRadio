/**
 * ARTIFACT SCHEMAS - GENERAL CONTEXT (FALLBACK ONLY)
 *
 * Schema for general context artifact:
 * - Only used when all authoritative providers fail
 * - Must be clearly labeled as contextual background, NOT factual claims
 */
import { z } from 'zod';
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
//# sourceMappingURL=general-context.d.ts.map