/**
 * ARTIFACT SCHEMAS - HUMANITARIAN
 *
 * Schemas for humanitarian artifacts:
 * - Refugee flow snapshot
 * - Humanitarian access status
 * - Civilian harm reports summary
 */
import { z } from 'zod';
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
    conflict?: string;
    asOfDate?: string;
    totalDisplaced?: string;
    breakdown?: {
        count?: string;
        trend?: "unknown" | "stable" | "increasing" | "decreasing";
        destination?: string;
    }[];
}, {
    source?: string;
    conflict?: string;
    asOfDate?: string;
    totalDisplaced?: string;
    breakdown?: {
        count?: string;
        trend?: "unknown" | "stable" | "increasing" | "decreasing";
        destination?: string;
    }[];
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
        conflict?: string;
        asOfDate?: string;
        totalDisplaced?: string;
        breakdown?: {
            count?: string;
            trend?: "unknown" | "stable" | "increasing" | "decreasing";
            destination?: string;
        }[];
    }, {
        source?: string;
        conflict?: string;
        asOfDate?: string;
        totalDisplaced?: string;
        breakdown?: {
            count?: string;
            trend?: "unknown" | "stable" | "increasing" | "decreasing";
            destination?: string;
        }[];
    }>;
}, "strip", z.ZodTypeAny, {
    value?: {
        source?: string;
        conflict?: string;
        asOfDate?: string;
        totalDisplaced?: string;
        breakdown?: {
            count?: string;
            trend?: "unknown" | "stable" | "increasing" | "decreasing";
            destination?: string;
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
    artifactType?: "refugee_flow_snapshot";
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
        totalDisplaced?: string;
        breakdown?: {
            count?: string;
            trend?: "unknown" | "stable" | "increasing" | "decreasing";
            destination?: string;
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
    artifactType?: "refugee_flow_snapshot";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "humanitarian_access_status";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "humanitarian_access_status";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "civilian_harm_reports_summary";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "civilian_harm_reports_summary";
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
//# sourceMappingURL=humanitarian.d.ts.map