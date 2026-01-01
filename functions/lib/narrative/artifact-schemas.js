"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.DomesticUnrestSignalsArtifact = exports.DomesticUnrestSignalsValue = exports.StrikeCampaignSummaryArtifact = exports.StrikeCampaignSummaryValue = exports.WeaponsTransferStatusArtifact = exports.WeaponsTransferStatusValue = exports.ForceGenerationSignalsArtifact = exports.ForceGenerationSignalsValue = exports.FrontlineSnapshotArtifact = exports.FrontlineSnapshotValue = exports.BattlefieldTrendSummaryArtifact = exports.BattlefieldTrendSummaryValue = exports.DiplomaticEventsTimelineArtifact = exports.DiplomaticEventsTimelineValue = exports.TreatyTextReferenceArtifact = exports.TreatyTextReferenceValue = exports.OfficialStatementsArtifact = exports.OfficialStatementsValue = exports.MediatorActivityArtifact = exports.MediatorActivityValue = exports.PeaceProcessStatusArtifact = exports.PeaceProcessStatusValue = exports.EconomicPressureIndicatorsArtifact = exports.EconomicPressureIndicatorsValue = exports.TradeFlowSnapshotArtifact = exports.TradeFlowSnapshotValue = exports.SanctionsPolicyUpdateArtifact = exports.SanctionsPolicyUpdateValue = exports.GlobalRiskEventsTimelineArtifact = exports.GlobalRiskEventsTimelineValue = exports.ShippingRatesArtifact = exports.ShippingRatesValue = exports.FxRatesArtifact = exports.FxRatesValue = exports.CommodityPricesArtifact = exports.CommodityPricesValue = exports.GasPricesEuropeArtifact = exports.GasPricesEuropeValue = exports.OilPricesArtifact = exports.OilPricesValue = exports.MissingArtifact = exports.ArtifactEnvelope = exports.UIBadge = exports.ExtractionMetadata = exports.SourceMetadata = exports.KnowledgeState = exports.ExtractionMethod = exports.SourceTier = exports.SourceProvider = exports.ArtifactScope = void 0;
exports.ARTIFACT_SCHEMAS_V2 = exports.GlobalFullSetArtifactType = exports.GeneralContextArtifact = exports.GeneralContextValue = exports.BaseRateDataArtifact = exports.BaseRateDataValue = exports.AnalogTimelineStatsArtifact = exports.AnalogTimelineStatsValue = exports.HistoricalPrecedentSummaryArtifact = exports.HistoricalPrecedentSummaryValue = exports.CivilianHarmReportsSummaryArtifact = exports.CivilianHarmReportsSummaryValue = exports.HumanitarianAccessStatusArtifact = exports.HumanitarianAccessStatusValue = exports.RefugeeFlowSnapshotArtifact = exports.RefugeeFlowSnapshotValue = exports.LegislativeActionsArtifact = exports.LegislativeActionsValue = exports.ElectionCalendarArtifact = exports.ElectionCalendarValue = exports.EliteFractureSignalsArtifact = exports.EliteFractureSignalsValue = void 0;
exports.validateArtifactV2 = validateArtifactV2;
exports.isArtifactStaleV2 = isArtifactStaleV2;
exports.getArtifactKey = getArtifactKey;
exports.createBlankEnvelope = createBlankEnvelope;
const zod_1 = require("zod");
// ═══════════════════════════════════════════════════════════════════════════════
// ENUMS & CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════
exports.ArtifactScope = zod_1.z.enum(['global', 'region', 'market']);
exports.SourceProvider = zod_1.z.enum([
    'valyu', // Valyu API (future)
    'manual', // Hand-entered
    'rss', // RSS feed
    'telegram', // Telegram channel
    'isw', // Institute for the Study of War
    'news', // News scraping
    'eia', // Energy Information Administration
    'imf', // IMF data
    'worldbank', // World Bank
    'un', // United Nations
    'government', // Government sources
    'academic', // Academic papers
    'exa', // Exa search
    'direct_api', // Direct API calls
    'llm', // LLM-based retrieval
    'llm_fallback', // LLM fallback provider
    'other'
]);
exports.SourceTier = zod_1.z.enum(['A', 'B', 'C', 'D']);
exports.ExtractionMethod = zod_1.z.enum([
    'structured_parse', // Direct structured data (API, JSON)
    'llm_extract', // LLM-based extraction
    'llm_generate', // LLM-generated content (fallback)
    'direct_quote', // Verbatim quote
    'manual_entry' // Human entered
]);
exports.KnowledgeState = zod_1.z.enum([
    'AVAILABLE', // Exists locally and is fresh
    'STALE', // Exists but violates freshness requirement
    'MISSING', // Not present
    'UNRETRIEVABLE' // Retrieval attempted and failed
]);
// ═══════════════════════════════════════════════════════════════════════════════
// UNIVERSAL ARTIFACT ENVELOPE
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Source metadata - tracks where data came from
 */
exports.SourceMetadata = zod_1.z.object({
    provider: exports.SourceProvider.optional(),
    tier: exports.SourceTier.optional(),
    publisher: zod_1.z.string().optional(),
    title: zod_1.z.string().optional(),
    url: zod_1.z.string().url().optional(),
    publishedAt: zod_1.z.string().datetime().optional()
});
/**
 * Extraction metadata - tracks how data was extracted
 */
exports.ExtractionMetadata = zod_1.z.object({
    method: exports.ExtractionMethod.optional(),
    extractorModel: zod_1.z.string().optional(), // e.g., "gemini-2.0-flash"
    hash: zod_1.z.string().optional(), // Content hash for dedup
    dedupeKey: zod_1.z.string().optional(), // Key for deduplication
    notes: zod_1.z.string().optional(), // Additional notes
    warnings: zod_1.z.array(zod_1.z.string()).optional() // Warnings about source quality
});
// ═══════════════════════════════════════════════════════════════════════════════
// UI BADGE (for transparency indicators)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * UI Badge for displaying transparency indicators in the client interface
 * Used when artifacts come from lower-tier sources (e.g., LLM fallback)
 */
exports.UIBadge = zod_1.z.object({
    show: zod_1.z.boolean(),
    type: zod_1.z.enum(['info', 'warning', 'error']),
    icon: zod_1.z.string().optional(),
    text: zod_1.z.string(),
    tooltip: zod_1.z.string().optional()
});
// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT ENVELOPE
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Universal artifact envelope - all artifacts extend this
 */
exports.ArtifactEnvelope = zod_1.z.object({
    // Identity
    artifactType: zod_1.z.string(),
    scope: exports.ArtifactScope,
    region: zod_1.z.string().optional(), // Required if scope !== 'global'
    marketId: zod_1.z.string().optional(), // Required if scope === 'market'
    // Timestamps
    asOf: zod_1.z.string().datetime(), // When the facts are from
    retrievedAt: zod_1.z.string().datetime(), // When we fetched it
    ttlDays: zod_1.z.number().nullable(), // Freshness requirement (null = no expiry)
    // Source tracking
    source: exports.SourceMetadata,
    extraction: exports.ExtractionMetadata,
    // UI transparency badge (optional, for lower-tier sources)
    uiBadge: exports.UIBadge.optional(),
    // Typed payload (extended per artifact type)
    value: zod_1.z.unknown()
});
// ═══════════════════════════════════════════════════════════════════════════════
// MISSING ARTIFACT SCHEMA
// ═══════════════════════════════════════════════════════════════════════════════
exports.MissingArtifact = zod_1.z.object({
    artifactType: zod_1.z.string(),
    scope: exports.ArtifactScope,
    region: zod_1.z.string().optional(),
    marketId: zod_1.z.string().optional(),
    status: exports.KnowledgeState,
    required: zod_1.z.boolean(),
    reason: zod_1.z.string(),
    whyItMatters: zod_1.z.string(), // Human-friendly explanation
    lastAttemptedAt: zod_1.z.string().datetime().optional(),
    staleData: exports.ArtifactEnvelope.optional() // Include stale data if available
});
// ═══════════════════════════════════════════════════════════════════════════════
// GLOBAL MACRO / MARKETS ARTIFACTS
// ═══════════════════════════════════════════════════════════════════════════════
exports.OilPricesValue = zod_1.z.object({
    benchmarks: zod_1.z.array(zod_1.z.object({
        name: zod_1.z.enum(['Brent', 'WTI']),
        avgPrice: zod_1.z.number(),
        lastPrice: zod_1.z.number(),
        range: zod_1.z.tuple([zod_1.z.number(), zod_1.z.number()]),
        currency: zod_1.z.literal('USD'),
        unit: zod_1.z.literal('barrel')
    })),
    period: zod_1.z.string(),
    notableEvents: zod_1.z.array(zod_1.z.string()).optional()
});
exports.OilPricesArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('oil_prices'),
    scope: zod_1.z.literal('global'),
    value: exports.OilPricesValue
});
exports.GasPricesEuropeValue = zod_1.z.object({
    benchmark: zod_1.z.string(), // e.g., "TTF"
    avgPrice: zod_1.z.number(),
    lastPrice: zod_1.z.number(),
    range: zod_1.z.tuple([zod_1.z.number(), zod_1.z.number()]),
    unit: zod_1.z.string(), // e.g., "EUR/MWh"
    period: zod_1.z.string(),
    notableEvents: zod_1.z.array(zod_1.z.string()).optional()
});
exports.GasPricesEuropeArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('gas_prices_europe'),
    scope: zod_1.z.literal('global'),
    value: exports.GasPricesEuropeValue
});
exports.CommodityPricesValue = zod_1.z.object({
    commodities: zod_1.z.array(zod_1.z.object({
        name: zod_1.z.string(), // e.g., "wheat", "corn", "fertilizer"
        avgPrice: zod_1.z.number(),
        lastPrice: zod_1.z.number(),
        range: zod_1.z.tuple([zod_1.z.number(), zod_1.z.number()]),
        unit: zod_1.z.string(),
        currency: zod_1.z.string()
    })),
    period: zod_1.z.string()
});
exports.CommodityPricesArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('commodity_prices'),
    scope: zod_1.z.literal('global'),
    value: exports.CommodityPricesValue
});
exports.FxRatesValue = zod_1.z.object({
    pair: zod_1.z.string(), // e.g., "USD/RUB"
    baseCurrency: zod_1.z.string(),
    quoteCurrency: zod_1.z.string(),
    avgRate: zod_1.z.number(),
    lastRate: zod_1.z.number(),
    range: zod_1.z.tuple([zod_1.z.number(), zod_1.z.number()]),
    period: zod_1.z.string()
});
exports.FxRatesArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('fx_rates'),
    scope: zod_1.z.literal('global'),
    value: exports.FxRatesValue
});
exports.ShippingRatesValue = zod_1.z.object({
    routes: zod_1.z.array(zod_1.z.object({
        route: zod_1.z.string(), // e.g., "Baltic Dry Index", "Shanghai-Rotterdam"
        avgRate: zod_1.z.number(),
        range: zod_1.z.tuple([zod_1.z.number(), zod_1.z.number()]),
        unit: zod_1.z.string()
    })),
    period: zod_1.z.string()
});
exports.ShippingRatesArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('shipping_rates'),
    scope: zod_1.z.literal('global'),
    value: exports.ShippingRatesValue
});
exports.GlobalRiskEventsTimelineValue = zod_1.z.object({
    events: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        event: zod_1.z.string(),
        category: zod_1.z.string(), // e.g., "conflict", "economic", "political"
        region: zod_1.z.string(),
        source: zod_1.z.string()
    })),
    period: zod_1.z.string()
});
exports.GlobalRiskEventsTimelineArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('global_risk_events_timeline'),
    scope: zod_1.z.literal('global'),
    value: exports.GlobalRiskEventsTimelineValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// SANCTIONS / TRADE ARTIFACTS
// ═══════════════════════════════════════════════════════════════════════════════
exports.SanctionsPolicyUpdateValue = zod_1.z.object({
    entries: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        issuer: zod_1.z.string(), // e.g., "US", "EU", "UN"
        target: zod_1.z.string(), // e.g., "Russia", "Iran"
        action: zod_1.z.enum(['imposed', 'expanded', 'lifted', 'modified']),
        summary: zod_1.z.string(),
        sectors: zod_1.z.array(zod_1.z.string()).optional()
    })),
    period: zod_1.z.string()
});
exports.SanctionsPolicyUpdateArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('sanctions_policy_update'),
    value: exports.SanctionsPolicyUpdateValue
});
exports.TradeFlowSnapshotValue = zod_1.z.object({
    country: zod_1.z.string(),
    period: zod_1.z.string(),
    exports: zod_1.z.object({
        total: zod_1.z.number(),
        currency: zod_1.z.string(),
        topPartners: zod_1.z.array(zod_1.z.object({
            partner: zod_1.z.string(),
            value: zod_1.z.number()
        })),
        topProducts: zod_1.z.array(zod_1.z.string()).optional()
    }),
    imports: zod_1.z.object({
        total: zod_1.z.number(),
        currency: zod_1.z.string(),
        topPartners: zod_1.z.array(zod_1.z.object({
            partner: zod_1.z.string(),
            value: zod_1.z.number()
        })),
        topProducts: zod_1.z.array(zod_1.z.string()).optional()
    }),
    tradeBalance: zod_1.z.number()
});
exports.TradeFlowSnapshotArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('trade_flow_snapshot'),
    value: exports.TradeFlowSnapshotValue
});
exports.EconomicPressureIndicatorsValue = zod_1.z.object({
    country: zod_1.z.string(),
    asOfDate: zod_1.z.string(),
    indicators: zod_1.z.array(zod_1.z.object({
        name: zod_1.z.string(), // e.g., "inflation", "budget_deficit", "forex_reserves"
        value: zod_1.z.string(), // Allow string for descriptive values
        trend: zod_1.z.enum(['rising', 'falling', 'stable', 'unknown']).optional(),
        source: zod_1.z.string()
    })),
    overallPressure: zod_1.z.enum(['severe', 'high', 'moderate', 'low', 'unknown'])
});
exports.EconomicPressureIndicatorsArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('economic_pressure_indicators'),
    value: exports.EconomicPressureIndicatorsValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// DIPLOMACY ARTIFACTS
// ═══════════════════════════════════════════════════════════════════════════════
exports.PeaceProcessStatusValue = zod_1.z.object({
    conflict: zod_1.z.string(),
    status: zod_1.z.enum(['active_talks', 'stalled', 'collapsed', 'no_process', 'preliminary']),
    meetings: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        location: zod_1.z.string(),
        participants: zod_1.z.array(zod_1.z.string()),
        outcome: zod_1.z.string()
    })),
    mediators: zod_1.z.array(zod_1.z.string()),
    keyObstacles: zod_1.z.array(zod_1.z.string()),
    lastUpdate: zod_1.z.string()
});
exports.PeaceProcessStatusArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('peace_process_status'),
    value: exports.PeaceProcessStatusValue
});
exports.MediatorActivityValue = zod_1.z.object({
    conflict: zod_1.z.string(),
    activities: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        mediator: zod_1.z.string(),
        action: zod_1.z.string(),
        outcome: zod_1.z.string().optional(),
        source: zod_1.z.string()
    })),
    period: zod_1.z.string()
});
exports.MediatorActivityArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('mediator_activity'),
    value: exports.MediatorActivityValue
});
exports.OfficialStatementsValue = zod_1.z.object({
    statements: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        speaker: zod_1.z.string(),
        role: zod_1.z.string(),
        country: zod_1.z.string(),
        quote: zod_1.z.string(),
        context: zod_1.z.string(),
        source: zod_1.z.string()
    })),
    topic: zod_1.z.string(),
    period: zod_1.z.string()
});
exports.OfficialStatementsArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('official_statements'),
    value: exports.OfficialStatementsValue
});
exports.TreatyTextReferenceValue = zod_1.z.object({
    treaties: zod_1.z.array(zod_1.z.object({
        name: zod_1.z.string(),
        date: zod_1.z.string(),
        parties: zod_1.z.array(zod_1.z.string()),
        status: zod_1.z.enum(['in_force', 'expired', 'suspended', 'withdrawn']),
        canonicalUrl: zod_1.z.string().url().optional(),
        keyProvisions: zod_1.z.array(zod_1.z.string())
    }))
});
exports.TreatyTextReferenceArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('treaty_text_reference'),
    value: exports.TreatyTextReferenceValue
});
exports.DiplomaticEventsTimelineValue = zod_1.z.object({
    events: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        event: zod_1.z.string(),
        participants: zod_1.z.array(zod_1.z.string()),
        outcome: zod_1.z.string().optional(),
        source: zod_1.z.string()
    })),
    topic: zod_1.z.string(),
    period: zod_1.z.string()
});
exports.DiplomaticEventsTimelineArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('diplomatic_events_timeline'),
    value: exports.DiplomaticEventsTimelineValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// CONFLICT / MILITARY ARTIFACTS
// ═══════════════════════════════════════════════════════════════════════════════
exports.BattlefieldTrendSummaryValue = zod_1.z.object({
    conflict: zod_1.z.string(),
    period: zod_1.z.string(),
    window: zod_1.z.string(), // e.g., "30 days", "90 days"
    overallTrend: zod_1.z.string(),
    axes: zod_1.z.array(zod_1.z.object({
        axis: zod_1.z.string(),
        trend: zod_1.z.string(),
        keyDevelopments: zod_1.z.array(zod_1.z.string())
    })).optional(),
    territorialChanges: zod_1.z.string(),
    attritionAssessment: zod_1.z.string(),
    source: zod_1.z.string()
});
exports.BattlefieldTrendSummaryArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('battlefield_trend_summary'),
    value: exports.BattlefieldTrendSummaryValue
});
exports.FrontlineSnapshotValue = zod_1.z.object({
    conflict: zod_1.z.string(),
    asOfDate: zod_1.z.string(),
    axes: zod_1.z.array(zod_1.z.object({
        name: zod_1.z.string(),
        status: zod_1.z.string(),
        recentChanges: zod_1.z.array(zod_1.z.string())
    })),
    overallAssessment: zod_1.z.string(),
    source: zod_1.z.string()
});
exports.FrontlineSnapshotArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('frontline_snapshot'),
    value: exports.FrontlineSnapshotValue
});
exports.ForceGenerationSignalsValue = zod_1.z.object({
    country: zod_1.z.string(),
    signals: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        type: zod_1.z.enum(['mobilization', 'recruitment', 'rotation', 'deployment', 'training']),
        description: zod_1.z.string(),
        source: zod_1.z.string()
    })),
    period: zod_1.z.string(),
    overallAssessment: zod_1.z.string()
});
exports.ForceGenerationSignalsArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('force_generation_signals'),
    value: exports.ForceGenerationSignalsValue
});
exports.WeaponsTransferStatusValue = zod_1.z.object({
    recipient: zod_1.z.string(),
    transfers: zod_1.z.array(zod_1.z.object({
        system: zod_1.z.string(),
        provider: zod_1.z.string(),
        status: zod_1.z.enum(['announced', 'in_transit', 'delivered', 'training', 'operational']),
        date: zod_1.z.string(),
        quantity: zod_1.z.string().optional(),
        source: zod_1.z.string()
    })),
    period: zod_1.z.string()
});
exports.WeaponsTransferStatusArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('weapons_transfer_status'),
    value: exports.WeaponsTransferStatusValue
});
exports.StrikeCampaignSummaryValue = zod_1.z.object({
    conflict: zod_1.z.string(),
    period: zod_1.z.string(),
    targetCategories: zod_1.z.array(zod_1.z.object({
        category: zod_1.z.string(),
        frequency: zod_1.z.string(),
        examples: zod_1.z.array(zod_1.z.string())
    })),
    overallIntensity: zod_1.z.enum(['high', 'moderate', 'low', 'sporadic']),
    source: zod_1.z.string()
});
exports.StrikeCampaignSummaryArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('strike_campaign_summary'),
    value: exports.StrikeCampaignSummaryValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// DOMESTIC STABILITY ARTIFACTS
// ═══════════════════════════════════════════════════════════════════════════════
exports.DomesticUnrestSignalsValue = zod_1.z.object({
    country: zod_1.z.string(),
    events: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        type: zod_1.z.enum(['protest', 'strike', 'riot', 'demonstration', 'other']),
        location: zod_1.z.string(),
        description: zod_1.z.string(),
        scale: zod_1.z.enum(['small', 'medium', 'large', 'unknown']).optional(),
        source: zod_1.z.string()
    })),
    period: zod_1.z.string()
});
exports.DomesticUnrestSignalsArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('domestic_unrest_signals'),
    value: exports.DomesticUnrestSignalsValue
});
exports.EliteFractureSignalsValue = zod_1.z.object({
    country: zod_1.z.string(),
    signals: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        type: zod_1.z.string(), // e.g., "resignation", "public disagreement", "arrest"
        actors: zod_1.z.array(zod_1.z.string()),
        description: zod_1.z.string(),
        significance: zod_1.z.enum(['high', 'medium', 'low']),
        source: zod_1.z.string()
    })),
    period: zod_1.z.string(),
    caveat: zod_1.z.string() // Required: elite dynamics are hard to observe
});
exports.EliteFractureSignalsArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('elite_fracture_signals'),
    value: exports.EliteFractureSignalsValue
});
exports.ElectionCalendarValue = zod_1.z.object({
    country: zod_1.z.string(),
    elections: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        type: zod_1.z.string(), // e.g., "presidential", "parliamentary"
        status: zod_1.z.enum(['scheduled', 'postponed', 'completed', 'cancelled']),
        keyMilestones: zod_1.z.array(zod_1.z.object({
            date: zod_1.z.string(),
            milestone: zod_1.z.string()
        })).optional()
    }))
});
exports.ElectionCalendarArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('election_calendar'),
    value: exports.ElectionCalendarValue
});
exports.LegislativeActionsValue = zod_1.z.object({
    country: zod_1.z.string(),
    actions: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        type: zod_1.z.string(), // e.g., "law passed", "decree", "constitutional amendment"
        title: zod_1.z.string(),
        summary: zod_1.z.string(),
        significance: zod_1.z.string(),
        source: zod_1.z.string()
    })),
    period: zod_1.z.string()
});
exports.LegislativeActionsArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('legislative_actions'),
    value: exports.LegislativeActionsValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// HUMANITARIAN ARTIFACTS
// ═══════════════════════════════════════════════════════════════════════════════
exports.RefugeeFlowSnapshotValue = zod_1.z.object({
    conflict: zod_1.z.string(),
    asOfDate: zod_1.z.string(),
    totalDisplaced: zod_1.z.string(),
    breakdown: zod_1.z.array(zod_1.z.object({
        destination: zod_1.z.string(),
        count: zod_1.z.string(),
        trend: zod_1.z.enum(['increasing', 'stable', 'decreasing', 'unknown'])
    })),
    source: zod_1.z.string()
});
exports.RefugeeFlowSnapshotArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('refugee_flow_snapshot'),
    value: exports.RefugeeFlowSnapshotValue
});
exports.HumanitarianAccessStatusValue = zod_1.z.object({
    region: zod_1.z.string(),
    asOfDate: zod_1.z.string(),
    overallAccess: zod_1.z.enum(['full', 'partial', 'severely_restricted', 'no_access']),
    corridors: zod_1.z.array(zod_1.z.object({
        name: zod_1.z.string(),
        status: zod_1.z.enum(['open', 'limited', 'closed', 'contested']),
        lastUpdate: zod_1.z.string()
    })),
    keyConstraints: zod_1.z.array(zod_1.z.string()),
    source: zod_1.z.string()
});
exports.HumanitarianAccessStatusArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('humanitarian_access_status'),
    value: exports.HumanitarianAccessStatusValue
});
exports.CivilianHarmReportsSummaryValue = zod_1.z.object({
    conflict: zod_1.z.string(),
    period: zod_1.z.string(),
    summary: zod_1.z.string(),
    incidents: zod_1.z.array(zod_1.z.object({
        date: zod_1.z.string(),
        location: zod_1.z.string(),
        description: zod_1.z.string(),
        casualties: zod_1.z.string().optional(),
        source: zod_1.z.string()
    })),
    caveat: zod_1.z.string() // Required: civilian harm data is sensitive
});
exports.CivilianHarmReportsSummaryArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('civilian_harm_reports_summary'),
    value: exports.CivilianHarmReportsSummaryValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// COMPARATIVE / PRECEDENT ARTIFACTS
// ═══════════════════════════════════════════════════════════════════════════════
exports.HistoricalPrecedentSummaryValue = zod_1.z.object({
    eventType: zod_1.z.string(),
    precedents: zod_1.z.array(zod_1.z.object({
        event: zod_1.z.string(),
        year: zod_1.z.string(),
        context: zod_1.z.string(),
        outcome: zod_1.z.string(),
        duration: zod_1.z.string().optional(),
        citation: zod_1.z.string()
    })),
    synthesis: zod_1.z.string()
});
exports.HistoricalPrecedentSummaryArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('historical_precedent_summary'),
    value: exports.HistoricalPrecedentSummaryValue
});
exports.AnalogTimelineStatsValue = zod_1.z.object({
    eventType: zod_1.z.string(),
    analogs: zod_1.z.array(zod_1.z.object({
        event: zod_1.z.string(),
        startDate: zod_1.z.string(),
        endDate: zod_1.z.string().optional(),
        durationDays: zod_1.z.number().optional(),
        outcome: zod_1.z.string()
    })),
    stats: zod_1.z.object({
        count: zod_1.z.number(),
        avgDurationDays: zod_1.z.number().optional(),
        medianDurationDays: zod_1.z.number().optional(),
        outcomeDistribution: zod_1.z.record(zod_1.z.string(), zod_1.z.number()).optional()
    }).optional()
});
exports.AnalogTimelineStatsArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('analog_timeline_stats'),
    value: exports.AnalogTimelineStatsValue
});
exports.BaseRateDataValue = zod_1.z.object({
    eventType: zod_1.z.string(),
    observationPeriod: zod_1.z.string(),
    populationDescription: zod_1.z.string(),
    totalCases: zod_1.z.number(),
    outcomeCount: zod_1.z.number(),
    baseRate: zod_1.z.string(),
    source: zod_1.z.string(),
    caveat: zod_1.z.string()
});
exports.BaseRateDataArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('base_rate_data'),
    value: exports.BaseRateDataValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// GENERAL CONTEXT (FALLBACK ONLY)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * General context artifact - only used when all authoritative providers fail
 * Must be clearly labeled as contextual background, NOT factual claims
 */
exports.GeneralContextValue = zod_1.z.object({
    contentType: zod_1.z.literal('contextual_background'),
    background: zod_1.z.string().describe('General background information'),
    topics: zod_1.z.array(zod_1.z.string()).describe('Topics covered'),
    limitations: zod_1.z.string().describe('What this context does NOT cover'),
    disclaimer: zod_1.z.string().describe('Warning about non-authoritative source')
});
exports.GeneralContextArtifact = exports.ArtifactEnvelope.extend({
    artifactType: zod_1.z.literal('general_context'),
    value: exports.GeneralContextValue
});
// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT TYPE UNION
// ═══════════════════════════════════════════════════════════════════════════════
exports.GlobalFullSetArtifactType = zod_1.z.enum([
    // Global macro
    'oil_prices',
    'gas_prices_europe',
    'commodity_prices',
    'fx_rates',
    'shipping_rates',
    'global_risk_events_timeline',
    // Sanctions / trade
    'sanctions_policy_update',
    'trade_flow_snapshot',
    'economic_pressure_indicators',
    // Diplomacy
    'peace_process_status',
    'mediator_activity',
    'official_statements',
    'treaty_text_reference',
    'diplomatic_events_timeline',
    // Conflict / military
    'battlefield_trend_summary',
    'frontline_snapshot',
    'force_generation_signals',
    'weapons_transfer_status',
    'strike_campaign_summary',
    // Domestic stability
    'domestic_unrest_signals',
    'elite_fracture_signals',
    'election_calendar',
    'legislative_actions',
    // Humanitarian
    'refugee_flow_snapshot',
    'humanitarian_access_status',
    'civilian_harm_reports_summary',
    // Comparative / precedent
    'historical_precedent_summary',
    'analog_timeline_stats',
    'base_rate_data',
    // General context (fallback only)
    'general_context'
]);
// ═══════════════════════════════════════════════════════════════════════════════
// SCHEMA REGISTRY
// ═══════════════════════════════════════════════════════════════════════════════
exports.ARTIFACT_SCHEMAS_V2 = {
    // Global macro
    oil_prices: exports.OilPricesArtifact,
    gas_prices_europe: exports.GasPricesEuropeArtifact,
    commodity_prices: exports.CommodityPricesArtifact,
    fx_rates: exports.FxRatesArtifact,
    shipping_rates: exports.ShippingRatesArtifact,
    global_risk_events_timeline: exports.GlobalRiskEventsTimelineArtifact,
    // Sanctions / trade
    sanctions_policy_update: exports.SanctionsPolicyUpdateArtifact,
    trade_flow_snapshot: exports.TradeFlowSnapshotArtifact,
    economic_pressure_indicators: exports.EconomicPressureIndicatorsArtifact,
    // Diplomacy
    peace_process_status: exports.PeaceProcessStatusArtifact,
    mediator_activity: exports.MediatorActivityArtifact,
    official_statements: exports.OfficialStatementsArtifact,
    treaty_text_reference: exports.TreatyTextReferenceArtifact,
    diplomatic_events_timeline: exports.DiplomaticEventsTimelineArtifact,
    // Conflict / military
    battlefield_trend_summary: exports.BattlefieldTrendSummaryArtifact,
    frontline_snapshot: exports.FrontlineSnapshotArtifact,
    force_generation_signals: exports.ForceGenerationSignalsArtifact,
    weapons_transfer_status: exports.WeaponsTransferStatusArtifact,
    strike_campaign_summary: exports.StrikeCampaignSummaryArtifact,
    // Domestic stability
    domestic_unrest_signals: exports.DomesticUnrestSignalsArtifact,
    elite_fracture_signals: exports.EliteFractureSignalsArtifact,
    election_calendar: exports.ElectionCalendarArtifact,
    legislative_actions: exports.LegislativeActionsArtifact,
    // Humanitarian
    refugee_flow_snapshot: exports.RefugeeFlowSnapshotArtifact,
    humanitarian_access_status: exports.HumanitarianAccessStatusArtifact,
    civilian_harm_reports_summary: exports.CivilianHarmReportsSummaryArtifact,
    // Comparative / precedent
    historical_precedent_summary: exports.HistoricalPrecedentSummaryArtifact,
    analog_timeline_stats: exports.AnalogTimelineStatsArtifact,
    base_rate_data: exports.BaseRateDataArtifact,
    // General context (fallback only)
    general_context: exports.GeneralContextArtifact
};
// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION HELPERS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Validate artifact against schema
 */
function validateArtifactV2(artifactType, data) {
    const schema = exports.ARTIFACT_SCHEMAS_V2[artifactType];
    if (!schema) {
        // Fall back to envelope validation
        const result = exports.ArtifactEnvelope.safeParse(data);
        return result.success
            ? { valid: true }
            : { valid: false, errors: result.error.issues.map(e => `${e.path.join('.')}: ${e.message}`) };
    }
    const result = schema.safeParse(data);
    return result.success
        ? { valid: true }
        : { valid: false, errors: result.error.issues.map(e => `${e.path.join('.')}: ${e.message}`) };
}
/**
 * Check if artifact is stale based on TTL
 */
function isArtifactStaleV2(asOf, ttlDays) {
    if (ttlDays === null)
        return false;
    const asOfDate = new Date(asOf);
    const now = new Date();
    const daysDiff = (now.getTime() - asOfDate.getTime()) / (1000 * 60 * 60 * 24);
    return daysDiff > ttlDays;
}
/**
 * Create artifact key for RTDB storage
 */
function getArtifactKey(artifactType, scope, region, marketId, bucket, date) {
    if (scope === 'global') {
        if (bucket && date) {
            return `narratives/artifacts/global/${artifactType}/${bucket}/${date}`;
        }
        return `narratives/artifacts/global/${artifactType}`;
    }
    if (scope === 'region' && region) {
        return `narratives/artifacts/${region}/${artifactType}`;
    }
    if (scope === 'market' && region && marketId) {
        return `narratives/artifacts/${region}/${marketId}/${artifactType}`;
    }
    throw new Error(`Invalid artifact key params: scope=${scope}, region=${region}, marketId=${marketId}`);
}
/**
 * Create blank artifact envelope
 * CRITICAL: Does NOT assign region/marketId to avoid undefined values
 */
function createBlankEnvelope(artifactType, scope, ttlDays, options = {}) {
    const now = new Date().toISOString();
    // Build envelope WITHOUT undefined values
    const envelope = {
        artifactType,
        scope,
        asOf: now,
        retrievedAt: now,
        ttlDays,
        source: {
            provider: options.provider || 'other',
            tier: options.tier || 'C'
        },
        extraction: {
            method: 'llm_extract'
        },
        value: {}
    };
    // CRITICAL: Only add region/marketId if they have values AND scope requires it
    if (scope !== 'global' && options.region) {
        envelope.region = options.region;
    }
    if (scope === 'market' && options.marketId) {
        envelope.marketId = options.marketId;
    }
    return envelope;
}
//# sourceMappingURL=artifact-schemas.js.map