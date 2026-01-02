/**
 * ARTIFACT SCHEMAS - DIPLOMACY
 *
 * Schemas for diplomatic artifacts:
 * - Peace process status
 * - Mediator activity
 * - Official statements
 * - Treaty text references
 * - Diplomatic events timeline
 */
import { z } from 'zod';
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
    status?: "active_talks" | "stalled" | "collapsed" | "no_process" | "preliminary";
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
    status?: "active_talks" | "stalled" | "collapsed" | "no_process" | "preliminary";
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
        status?: "active_talks" | "stalled" | "collapsed" | "no_process" | "preliminary";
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
        status?: "active_talks" | "stalled" | "collapsed" | "no_process" | "preliminary";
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
        status?: "active_talks" | "stalled" | "collapsed" | "no_process" | "preliminary";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "peace_process_status";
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
        status?: "active_talks" | "stalled" | "collapsed" | "no_process" | "preliminary";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "peace_process_status";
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
        outcome?: string;
        mediator?: string;
    }, {
        date?: string;
        source?: string;
        action?: string;
        outcome?: string;
        mediator?: string;
    }>, "many">;
    period: z.ZodString;
}, "strip", z.ZodTypeAny, {
    conflict?: string;
    period?: string;
    activities?: {
        date?: string;
        source?: string;
        action?: string;
        outcome?: string;
        mediator?: string;
    }[];
}, {
    conflict?: string;
    period?: string;
    activities?: {
        date?: string;
        source?: string;
        action?: string;
        outcome?: string;
        mediator?: string;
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
            outcome?: string;
            mediator?: string;
        }, {
            date?: string;
            source?: string;
            action?: string;
            outcome?: string;
            mediator?: string;
        }>, "many">;
        period: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        conflict?: string;
        period?: string;
        activities?: {
            date?: string;
            source?: string;
            action?: string;
            outcome?: string;
            mediator?: string;
        }[];
    }, {
        conflict?: string;
        period?: string;
        activities?: {
            date?: string;
            source?: string;
            action?: string;
            outcome?: string;
            mediator?: string;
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
            outcome?: string;
            mediator?: string;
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
    artifactType?: "mediator_activity";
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
        conflict?: string;
        period?: string;
        activities?: {
            date?: string;
            source?: string;
            action?: string;
            outcome?: string;
            mediator?: string;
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
    artifactType?: "mediator_activity";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "official_statements";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "official_statements";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "treaty_text_reference";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "treaty_text_reference";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "diplomatic_events_timeline";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "valyu" | "eia" | "imf" | "worldbank" | "un" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
        publisher?: string;
    };
    artifactType?: "diplomatic_events_timeline";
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
//# sourceMappingURL=diplomacy.d.ts.map