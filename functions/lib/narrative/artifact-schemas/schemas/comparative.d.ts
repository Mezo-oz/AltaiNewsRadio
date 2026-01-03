/**
 * ARTIFACT SCHEMAS - COMPARATIVE / PRECEDENT
 *
 * Schemas for comparative and precedent artifacts:
 * - Historical precedent summary
 * - Analog timeline stats
 * - Base rate data
 */
import { z } from 'zod';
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
        event?: string;
        outcome?: string;
        context?: string;
        year?: string;
        duration?: string;
        citation?: string;
    }, {
        event?: string;
        outcome?: string;
        context?: string;
        year?: string;
        duration?: string;
        citation?: string;
    }>, "many">;
    synthesis: z.ZodString;
}, "strip", z.ZodTypeAny, {
    eventType?: string;
    precedents?: {
        event?: string;
        outcome?: string;
        context?: string;
        year?: string;
        duration?: string;
        citation?: string;
    }[];
    synthesis?: string;
}, {
    eventType?: string;
    precedents?: {
        event?: string;
        outcome?: string;
        context?: string;
        year?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    }, {
        title?: string;
        url?: string;
        publishedAt?: string;
        publisher?: string;
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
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
            event?: string;
            outcome?: string;
            context?: string;
            year?: string;
            duration?: string;
            citation?: string;
        }, {
            event?: string;
            outcome?: string;
            context?: string;
            year?: string;
            duration?: string;
            citation?: string;
        }>, "many">;
        synthesis: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        eventType?: string;
        precedents?: {
            event?: string;
            outcome?: string;
            context?: string;
            year?: string;
            duration?: string;
            citation?: string;
        }[];
        synthesis?: string;
    }, {
        eventType?: string;
        precedents?: {
            event?: string;
            outcome?: string;
            context?: string;
            year?: string;
            duration?: string;
            citation?: string;
        }[];
        synthesis?: string;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        eventType?: string;
        precedents?: {
            event?: string;
            outcome?: string;
            context?: string;
            year?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "historical_precedent_summary";
    scope?: "region" | "global" | "market";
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
        eventType?: string;
        precedents?: {
            event?: string;
            outcome?: string;
            context?: string;
            year?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "historical_precedent_summary";
    scope?: "region" | "global" | "market";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    }, {
        title?: string;
        url?: string;
        publishedAt?: string;
        publisher?: string;
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "analog_timeline_stats";
    scope?: "region" | "global" | "market";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "analog_timeline_stats";
    scope?: "region" | "global" | "market";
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
    caveat?: string;
    observationPeriod?: string;
    populationDescription?: string;
    totalCases?: number;
    outcomeCount?: number;
    baseRate?: string;
}, {
    source?: string;
    eventType?: string;
    caveat?: string;
    observationPeriod?: string;
    populationDescription?: string;
    totalCases?: number;
    outcomeCount?: number;
    baseRate?: string;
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    }, {
        title?: string;
        url?: string;
        publishedAt?: string;
        publisher?: string;
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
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
        caveat?: string;
        observationPeriod?: string;
        populationDescription?: string;
        totalCases?: number;
        outcomeCount?: number;
        baseRate?: string;
    }, {
        source?: string;
        eventType?: string;
        caveat?: string;
        observationPeriod?: string;
        populationDescription?: string;
        totalCases?: number;
        outcomeCount?: number;
        baseRate?: string;
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        source?: string;
        eventType?: string;
        caveat?: string;
        observationPeriod?: string;
        populationDescription?: string;
        totalCases?: number;
        outcomeCount?: number;
        baseRate?: string;
    };
    region?: string;
    marketId?: string;
    source?: {
        title?: string;
        url?: string;
        publishedAt?: string;
        publisher?: string;
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "base_rate_data";
    scope?: "region" | "global" | "market";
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
        source?: string;
        eventType?: string;
        caveat?: string;
        observationPeriod?: string;
        populationDescription?: string;
        totalCases?: number;
        outcomeCount?: number;
        baseRate?: string;
    };
    region?: string;
    marketId?: string;
    source?: {
        title?: string;
        url?: string;
        publishedAt?: string;
        publisher?: string;
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "base_rate_data";
    scope?: "region" | "global" | "market";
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
//# sourceMappingURL=comparative.d.ts.map