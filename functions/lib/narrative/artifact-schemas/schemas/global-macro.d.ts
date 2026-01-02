/**
 * ARTIFACT SCHEMAS - GLOBAL MACRO / MARKETS
 *
 * Schemas for global economic and market artifacts:
 * - Oil prices
 * - Gas prices (Europe)
 * - Commodity prices
 * - FX rates
 * - Shipping rates
 * - Global risk events timeline
 */
import { z } from 'zod';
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    }, {
        title?: string;
        url?: string;
        publishedAt?: string;
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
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
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    }, {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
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
        show?: boolean;
        icon?: string;
        text?: string;
        tooltip?: string;
    }, {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "oil_prices";
    scope?: "global";
    asOf?: string;
    retrievedAt?: string;
    ttlDays?: number;
    extraction?: {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    };
    uiBadge?: {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "oil_prices";
    scope?: "global";
    asOf?: string;
    retrievedAt?: string;
    ttlDays?: number;
    extraction?: {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    };
    uiBadge?: {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    }, {
        title?: string;
        url?: string;
        publishedAt?: string;
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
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
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    }, {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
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
        show?: boolean;
        icon?: string;
        text?: string;
        tooltip?: string;
    }, {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "gas_prices_europe";
    scope?: "global";
    asOf?: string;
    retrievedAt?: string;
    ttlDays?: number;
    extraction?: {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    };
    uiBadge?: {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "gas_prices_europe";
    scope?: "global";
    asOf?: string;
    retrievedAt?: string;
    ttlDays?: number;
    extraction?: {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    };
    uiBadge?: {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    }, {
        title?: string;
        url?: string;
        publishedAt?: string;
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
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
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    }, {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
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
        show?: boolean;
        icon?: string;
        text?: string;
        tooltip?: string;
    }, {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "commodity_prices";
    scope?: "global";
    asOf?: string;
    retrievedAt?: string;
    ttlDays?: number;
    extraction?: {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    };
    uiBadge?: {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "commodity_prices";
    scope?: "global";
    asOf?: string;
    retrievedAt?: string;
    ttlDays?: number;
    extraction?: {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    };
    uiBadge?: {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    }, {
        title?: string;
        url?: string;
        publishedAt?: string;
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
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
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    }, {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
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
        show?: boolean;
        icon?: string;
        text?: string;
        tooltip?: string;
    }, {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "fx_rates";
    scope?: "global";
    asOf?: string;
    retrievedAt?: string;
    ttlDays?: number;
    extraction?: {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    };
    uiBadge?: {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "fx_rates";
    scope?: "global";
    asOf?: string;
    retrievedAt?: string;
    ttlDays?: number;
    extraction?: {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    };
    uiBadge?: {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    }, {
        title?: string;
        url?: string;
        publishedAt?: string;
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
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
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    }, {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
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
        show?: boolean;
        icon?: string;
        text?: string;
        tooltip?: string;
    }, {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "shipping_rates";
    scope?: "global";
    asOf?: string;
    retrievedAt?: string;
    ttlDays?: number;
    extraction?: {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    };
    uiBadge?: {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "shipping_rates";
    scope?: "global";
    asOf?: string;
    retrievedAt?: string;
    ttlDays?: number;
    extraction?: {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    };
    uiBadge?: {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    }, {
        title?: string;
        url?: string;
        publishedAt?: string;
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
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
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    }, {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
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
        show?: boolean;
        icon?: string;
        text?: string;
        tooltip?: string;
    }, {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "global_risk_events_timeline";
    scope?: "global";
    asOf?: string;
    retrievedAt?: string;
    ttlDays?: number;
    extraction?: {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    };
    uiBadge?: {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "global_risk_events_timeline";
    scope?: "global";
    asOf?: string;
    retrievedAt?: string;
    ttlDays?: number;
    extraction?: {
        method?: "structured_parse" | "llm_extract" | "llm_generate" | "direct_quote" | "manual_entry";
        extractorModel?: string;
        hash?: string;
        dedupeKey?: string;
        notes?: string;
        warnings?: string[];
    };
    uiBadge?: {
        type?: "error" | "warning" | "info";
        show?: boolean;
        icon?: string;
        text?: string;
        tooltip?: string;
    };
}>;
//# sourceMappingURL=global-macro.d.ts.map