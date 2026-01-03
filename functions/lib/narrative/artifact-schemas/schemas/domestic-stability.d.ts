/**
 * ARTIFACT SCHEMAS - DOMESTIC STABILITY
 *
 * Schemas for domestic stability artifacts:
 * - Domestic unrest signals
 * - Elite fracture signals
 * - Election calendar
 * - Legislative actions
 */
import { z } from 'zod';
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "domestic_unrest_signals";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "domestic_unrest_signals";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "elite_fracture_signals";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "elite_fracture_signals";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "election_calendar";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "election_calendar";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "legislative_actions";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "legislative_actions";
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
//# sourceMappingURL=domestic-stability.d.ts.map