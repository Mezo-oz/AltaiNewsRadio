/**
 * ARTIFACT SCHEMAS - CONFLICT / MILITARY
 *
 * Schemas for conflict and military artifacts:
 * - Battlefield trend summary
 * - Frontline snapshot
 * - Force generation signals
 * - Weapons transfer status
 * - Strike campaign summary
 */
import { z } from 'zod';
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "battlefield_trend_summary";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "battlefield_trend_summary";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "frontline_snapshot";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "frontline_snapshot";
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
export declare const ForceGenerationSignalsValue: z.ZodObject<{
    country: z.ZodString;
    signals: z.ZodArray<z.ZodObject<{
        date: z.ZodString;
        type: z.ZodEnum<["mobilization", "recruitment", "rotation", "deployment", "training"]>;
        description: z.ZodString;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        description?: string;
        type?: "mobilization" | "recruitment" | "rotation" | "deployment" | "training";
        date?: string;
        source?: string;
    }, {
        description?: string;
        type?: "mobilization" | "recruitment" | "rotation" | "deployment" | "training";
        date?: string;
        source?: string;
    }>, "many">;
    period: z.ZodString;
    overallAssessment: z.ZodString;
}, "strip", z.ZodTypeAny, {
    country?: string;
    period?: string;
    overallAssessment?: string;
    signals?: {
        description?: string;
        type?: "mobilization" | "recruitment" | "rotation" | "deployment" | "training";
        date?: string;
        source?: string;
    }[];
}, {
    country?: string;
    period?: string;
    overallAssessment?: string;
    signals?: {
        description?: string;
        type?: "mobilization" | "recruitment" | "rotation" | "deployment" | "training";
        date?: string;
        source?: string;
    }[];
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
            type?: "mobilization" | "recruitment" | "rotation" | "deployment" | "training";
            date?: string;
            source?: string;
        }, {
            description?: string;
            type?: "mobilization" | "recruitment" | "rotation" | "deployment" | "training";
            date?: string;
            source?: string;
        }>, "many">;
        period: z.ZodString;
        overallAssessment: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        country?: string;
        period?: string;
        overallAssessment?: string;
        signals?: {
            description?: string;
            type?: "mobilization" | "recruitment" | "rotation" | "deployment" | "training";
            date?: string;
            source?: string;
        }[];
    }, {
        country?: string;
        period?: string;
        overallAssessment?: string;
        signals?: {
            description?: string;
            type?: "mobilization" | "recruitment" | "rotation" | "deployment" | "training";
            date?: string;
            source?: string;
        }[];
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        country?: string;
        period?: string;
        overallAssessment?: string;
        signals?: {
            description?: string;
            type?: "mobilization" | "recruitment" | "rotation" | "deployment" | "training";
            date?: string;
            source?: string;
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
    artifactType?: "force_generation_signals";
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
        country?: string;
        period?: string;
        overallAssessment?: string;
        signals?: {
            description?: string;
            type?: "mobilization" | "recruitment" | "rotation" | "deployment" | "training";
            date?: string;
            source?: string;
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
    artifactType?: "force_generation_signals";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "weapons_transfer_status";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "weapons_transfer_status";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "strike_campaign_summary";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "strike_campaign_summary";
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
//# sourceMappingURL=conflict-military.d.ts.map