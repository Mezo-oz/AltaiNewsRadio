/**
 * ARTIFACT SCHEMAS - SANCTIONS / TRADE
 *
 * Schemas for sanctions and trade-related artifacts:
 * - Sanctions policy updates
 * - Trade flow snapshots
 * - Economic pressure indicators
 */
import { z } from 'zod';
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "sanctions_policy_update";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "sanctions_policy_update";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "trade_flow_snapshot";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "trade_flow_snapshot";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "economic_pressure_indicators";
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
        provider?: "llm" | "telegram" | "news" | "government" | "other" | "rss" | "isw" | "manual" | "un" | "valyu" | "eia" | "imf" | "worldbank" | "academic" | "exa" | "direct_api" | "llm_fallback";
        tier?: "A" | "B" | "C" | "D";
    };
    artifactType?: "economic_pressure_indicators";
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
//# sourceMappingURL=sanctions-trade.d.ts.map