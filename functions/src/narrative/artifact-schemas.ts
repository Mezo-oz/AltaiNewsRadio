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

// ═══════════════════════════════════════════════════════════════════════════════
// ENUMS & CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════

export const ArtifactScope = z.enum(['global', 'region', 'market']);
export type ArtifactScopeType = z.infer<typeof ArtifactScope>;

export const SourceProvider = z.enum([
  'valyu',      // Valyu API (future)
  'manual',     // Hand-entered
  'rss',        // RSS feed
  'telegram',   // Telegram channel
  'isw',        // Institute for the Study of War
  'news',       // News scraping
  'eia',        // Energy Information Administration
  'imf',        // IMF data
  'worldbank',  // World Bank
  'un',         // United Nations
  'government', // Government sources
  'academic',   // Academic papers
  'exa',        // Exa search
  'direct_api', // Direct API calls
  'llm',        // LLM-based retrieval
  'llm_fallback', // LLM fallback provider
  'other'
]);
export type SourceProviderType = z.infer<typeof SourceProvider>;

export const SourceTier = z.enum(['A', 'B', 'C', 'D']);
export type SourceTierType = z.infer<typeof SourceTier>;

export const ExtractionMethod = z.enum([
  'structured_parse',  // Direct structured data (API, JSON)
  'llm_extract',       // LLM-based extraction
  'llm_generate',      // LLM-generated content (fallback)
  'direct_quote',      // Verbatim quote
  'manual_entry'       // Human entered
]);
export type ExtractionMethodType = z.infer<typeof ExtractionMethod>;

export const KnowledgeState = z.enum([
  'AVAILABLE',     // Exists locally and is fresh
  'STALE',         // Exists but violates freshness requirement
  'MISSING',       // Not present
  'UNRETRIEVABLE'  // Retrieval attempted and failed
]);
export type KnowledgeStateType = z.infer<typeof KnowledgeState>;

// ═══════════════════════════════════════════════════════════════════════════════
// UNIVERSAL ARTIFACT ENVELOPE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Source metadata - tracks where data came from
 */
export const SourceMetadata = z.object({
  provider: SourceProvider.optional(),
  tier: SourceTier.optional(),
  publisher: z.string().optional(),
  title: z.string().optional(),
  url: z.string().url().optional(),
  publishedAt: z.string().datetime().optional()
});
export type SourceMetadataType = z.infer<typeof SourceMetadata>;

/**
 * Extraction metadata - tracks how data was extracted
 */
export const ExtractionMetadata = z.object({
  method: ExtractionMethod.optional(),
  extractorModel: z.string().optional(),  // e.g., "gemini-2.0-flash"
  hash: z.string().optional(),            // Content hash for dedup
  dedupeKey: z.string().optional(),       // Key for deduplication
  notes: z.string().optional(),           // Additional notes
  warnings: z.array(z.string()).optional() // Warnings about source quality
});
export type ExtractionMetadataType = z.infer<typeof ExtractionMetadata>;

// ═══════════════════════════════════════════════════════════════════════════════
// UI BADGE (for transparency indicators)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * UI Badge for displaying transparency indicators in the client interface
 * Used when artifacts come from lower-tier sources (e.g., LLM fallback)
 */
export const UIBadge = z.object({
  show: z.boolean(),
  type: z.enum(['info', 'warning', 'error']),
  icon: z.string().optional(),
  text: z.string(),
  tooltip: z.string().optional()
});
export type UIBadgeType = z.infer<typeof UIBadge>;

// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT ENVELOPE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Universal artifact envelope - all artifacts extend this
 */
export const ArtifactEnvelope = z.object({
  // Identity
  artifactType: z.string(),
  scope: ArtifactScope,
  region: z.string().optional(),    // Required if scope !== 'global'
  marketId: z.string().optional(),  // Required if scope === 'market'
  
  // Timestamps
  asOf: z.string().datetime(),        // When the facts are from
  retrievedAt: z.string().datetime(), // When we fetched it
  ttlDays: z.number().nullable(),     // Freshness requirement (null = no expiry)
  
  // Source tracking
  source: SourceMetadata,
  extraction: ExtractionMetadata,
  
  // UI transparency badge (optional, for lower-tier sources)
  uiBadge: UIBadge.optional(),
  
  // Typed payload (extended per artifact type)
  value: z.unknown()
});
export type ArtifactEnvelopeType = z.infer<typeof ArtifactEnvelope>;

// ═══════════════════════════════════════════════════════════════════════════════
// MISSING ARTIFACT SCHEMA
// ═══════════════════════════════════════════════════════════════════════════════

export const MissingArtifact = z.object({
  artifactType: z.string(),
  scope: ArtifactScope,
  region: z.string().optional(),
  marketId: z.string().optional(),
  status: KnowledgeState,
  required: z.boolean(),
  reason: z.string(),
  whyItMatters: z.string(),  // Human-friendly explanation
  lastAttemptedAt: z.string().datetime().optional(),
  staleData: ArtifactEnvelope.optional()  // Include stale data if available
});
export type MissingArtifactType = z.infer<typeof MissingArtifact>;

// ═══════════════════════════════════════════════════════════════════════════════
// GLOBAL MACRO / MARKETS ARTIFACTS
// ═══════════════════════════════════════════════════════════════════════════════

export const OilPricesValue = z.object({
  benchmarks: z.array(z.object({
    name: z.enum(['Brent', 'WTI']),
    avgPrice: z.number(),
    lastPrice: z.number(),
    range: z.tuple([z.number(), z.number()]),
    currency: z.literal('USD'),
    unit: z.literal('barrel')
  })),
  period: z.string(),
  notableEvents: z.array(z.string()).optional()
});

export const OilPricesArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('oil_prices'),
  scope: z.literal('global'),
  value: OilPricesValue
});

export const GasPricesEuropeValue = z.object({
  benchmark: z.string(),  // e.g., "TTF"
  avgPrice: z.number(),
  lastPrice: z.number(),
  range: z.tuple([z.number(), z.number()]),
  unit: z.string(),       // e.g., "EUR/MWh"
  period: z.string(),
  notableEvents: z.array(z.string()).optional()
});

export const GasPricesEuropeArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('gas_prices_europe'),
  scope: z.literal('global'),
  value: GasPricesEuropeValue
});

export const CommodityPricesValue = z.object({
  commodities: z.array(z.object({
    name: z.string(),       // e.g., "wheat", "corn", "fertilizer"
    avgPrice: z.number(),
    lastPrice: z.number(),
    range: z.tuple([z.number(), z.number()]),
    unit: z.string(),
    currency: z.string()
  })),
  period: z.string()
});

export const CommodityPricesArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('commodity_prices'),
  scope: z.literal('global'),
  value: CommodityPricesValue
});

export const FxRatesValue = z.object({
  pair: z.string(),         // e.g., "USD/RUB"
  baseCurrency: z.string(),
  quoteCurrency: z.string(),
  avgRate: z.number(),
  lastRate: z.number(),
  range: z.tuple([z.number(), z.number()]),
  period: z.string()
});

export const FxRatesArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('fx_rates'),
  scope: z.literal('global'),
  value: FxRatesValue
});

export const ShippingRatesValue = z.object({
  routes: z.array(z.object({
    route: z.string(),      // e.g., "Baltic Dry Index", "Shanghai-Rotterdam"
    avgRate: z.number(),
    range: z.tuple([z.number(), z.number()]),
    unit: z.string()
  })),
  period: z.string()
});

export const ShippingRatesArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('shipping_rates'),
  scope: z.literal('global'),
  value: ShippingRatesValue
});

export const GlobalRiskEventsTimelineValue = z.object({
  events: z.array(z.object({
    date: z.string(),
    event: z.string(),
    category: z.string(),    // e.g., "conflict", "economic", "political"
    region: z.string(),
    source: z.string()
  })),
  period: z.string()
});

export const GlobalRiskEventsTimelineArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('global_risk_events_timeline'),
  scope: z.literal('global'),
  value: GlobalRiskEventsTimelineValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// SANCTIONS / TRADE ARTIFACTS
// ═══════════════════════════════════════════════════════════════════════════════

export const SanctionsPolicyUpdateValue = z.object({
  entries: z.array(z.object({
    date: z.string(),
    issuer: z.string(),       // e.g., "US", "EU", "UN"
    target: z.string(),       // e.g., "Russia", "Iran"
    action: z.enum(['imposed', 'expanded', 'lifted', 'modified']),
    summary: z.string(),
    sectors: z.array(z.string()).optional()
  })),
  period: z.string()
});

export const SanctionsPolicyUpdateArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('sanctions_policy_update'),
  value: SanctionsPolicyUpdateValue
});

export const TradeFlowSnapshotValue = z.object({
  country: z.string(),
  period: z.string(),
  exports: z.object({
    total: z.number(),
    currency: z.string(),
    topPartners: z.array(z.object({
      partner: z.string(),
      value: z.number()
    })),
    topProducts: z.array(z.string()).optional()
  }),
  imports: z.object({
    total: z.number(),
    currency: z.string(),
    topPartners: z.array(z.object({
      partner: z.string(),
      value: z.number()
    })),
    topProducts: z.array(z.string()).optional()
  }),
  tradeBalance: z.number()
});

export const TradeFlowSnapshotArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('trade_flow_snapshot'),
  value: TradeFlowSnapshotValue
});

export const EconomicPressureIndicatorsValue = z.object({
  country: z.string(),
  asOfDate: z.string(),
  indicators: z.array(z.object({
    name: z.string(),           // e.g., "inflation", "budget_deficit", "forex_reserves"
    value: z.string(),          // Allow string for descriptive values
    trend: z.enum(['rising', 'falling', 'stable', 'unknown']).optional(),
    source: z.string()
  })),
  overallPressure: z.enum(['severe', 'high', 'moderate', 'low', 'unknown'])
});

export const EconomicPressureIndicatorsArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('economic_pressure_indicators'),
  value: EconomicPressureIndicatorsValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// DIPLOMACY ARTIFACTS
// ═══════════════════════════════════════════════════════════════════════════════

export const PeaceProcessStatusValue = z.object({
  conflict: z.string(),
  status: z.enum(['active_talks', 'stalled', 'collapsed', 'no_process', 'preliminary']),
  meetings: z.array(z.object({
    date: z.string(),
    location: z.string(),
    participants: z.array(z.string()),
    outcome: z.string()
  })),
  mediators: z.array(z.string()),
  keyObstacles: z.array(z.string()),
  lastUpdate: z.string()
});

export const PeaceProcessStatusArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('peace_process_status'),
  value: PeaceProcessStatusValue
});

export const MediatorActivityValue = z.object({
  conflict: z.string(),
  activities: z.array(z.object({
    date: z.string(),
    mediator: z.string(),
    action: z.string(),
    outcome: z.string().optional(),
    source: z.string()
  })),
  period: z.string()
});

export const MediatorActivityArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('mediator_activity'),
  value: MediatorActivityValue
});

export const OfficialStatementsValue = z.object({
  statements: z.array(z.object({
    date: z.string(),
    speaker: z.string(),
    role: z.string(),
    country: z.string(),
    quote: z.string(),
    context: z.string(),
    source: z.string()
  })),
  topic: z.string(),
  period: z.string()
});

export const OfficialStatementsArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('official_statements'),
  value: OfficialStatementsValue
});

export const TreatyTextReferenceValue = z.object({
  treaties: z.array(z.object({
    name: z.string(),
    date: z.string(),
    parties: z.array(z.string()),
    status: z.enum(['in_force', 'expired', 'suspended', 'withdrawn']),
    canonicalUrl: z.string().url().optional(),
    keyProvisions: z.array(z.string())
  }))
});

export const TreatyTextReferenceArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('treaty_text_reference'),
  value: TreatyTextReferenceValue
});

export const DiplomaticEventsTimelineValue = z.object({
  events: z.array(z.object({
    date: z.string(),
    event: z.string(),
    participants: z.array(z.string()),
    outcome: z.string().optional(),
    source: z.string()
  })),
  topic: z.string(),
  period: z.string()
});

export const DiplomaticEventsTimelineArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('diplomatic_events_timeline'),
  value: DiplomaticEventsTimelineValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// CONFLICT / MILITARY ARTIFACTS
// ═══════════════════════════════════════════════════════════════════════════════

export const BattlefieldTrendSummaryValue = z.object({
  conflict: z.string(),
  period: z.string(),
  window: z.string(),  // e.g., "30 days", "90 days"
  overallTrend: z.string(),
  axes: z.array(z.object({
    axis: z.string(),
    trend: z.string(),
    keyDevelopments: z.array(z.string())
  })).optional(),
  territorialChanges: z.string(),
  attritionAssessment: z.string(),
  source: z.string()
});

export const BattlefieldTrendSummaryArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('battlefield_trend_summary'),
  value: BattlefieldTrendSummaryValue
});

export const FrontlineSnapshotValue = z.object({
  conflict: z.string(),
  asOfDate: z.string(),
  axes: z.array(z.object({
    name: z.string(),
    status: z.string(),
    recentChanges: z.array(z.string())
  })),
  overallAssessment: z.string(),
  source: z.string()
});

export const FrontlineSnapshotArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('frontline_snapshot'),
  value: FrontlineSnapshotValue
});

export const ForceGenerationSignalsValue = z.object({
  country: z.string(),
  signals: z.array(z.object({
    date: z.string(),
    type: z.enum(['mobilization', 'recruitment', 'rotation', 'deployment', 'training']),
    description: z.string(),
    source: z.string()
  })),
  period: z.string(),
  overallAssessment: z.string()
});

export const ForceGenerationSignalsArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('force_generation_signals'),
  value: ForceGenerationSignalsValue
});

export const WeaponsTransferStatusValue = z.object({
  recipient: z.string(),
  transfers: z.array(z.object({
    system: z.string(),
    provider: z.string(),
    status: z.enum(['announced', 'in_transit', 'delivered', 'training', 'operational']),
    date: z.string(),
    quantity: z.string().optional(),
    source: z.string()
  })),
  period: z.string()
});

export const WeaponsTransferStatusArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('weapons_transfer_status'),
  value: WeaponsTransferStatusValue
});

export const StrikeCampaignSummaryValue = z.object({
  conflict: z.string(),
  period: z.string(),
  targetCategories: z.array(z.object({
    category: z.string(),
    frequency: z.string(),
    examples: z.array(z.string())
  })),
  overallIntensity: z.enum(['high', 'moderate', 'low', 'sporadic']),
  source: z.string()
});

export const StrikeCampaignSummaryArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('strike_campaign_summary'),
  value: StrikeCampaignSummaryValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// DOMESTIC STABILITY ARTIFACTS
// ═══════════════════════════════════════════════════════════════════════════════

export const DomesticUnrestSignalsValue = z.object({
  country: z.string(),
  events: z.array(z.object({
    date: z.string(),
    type: z.enum(['protest', 'strike', 'riot', 'demonstration', 'other']),
    location: z.string(),
    description: z.string(),
    scale: z.enum(['small', 'medium', 'large', 'unknown']).optional(),
    source: z.string()
  })),
  period: z.string()
});

export const DomesticUnrestSignalsArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('domestic_unrest_signals'),
  value: DomesticUnrestSignalsValue
});

export const EliteFractureSignalsValue = z.object({
  country: z.string(),
  signals: z.array(z.object({
    date: z.string(),
    type: z.string(),       // e.g., "resignation", "public disagreement", "arrest"
    actors: z.array(z.string()),
    description: z.string(),
    significance: z.enum(['high', 'medium', 'low']),
    source: z.string()
  })),
  period: z.string(),
  caveat: z.string()        // Required: elite dynamics are hard to observe
});

export const EliteFractureSignalsArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('elite_fracture_signals'),
  value: EliteFractureSignalsValue
});

export const ElectionCalendarValue = z.object({
  country: z.string(),
  elections: z.array(z.object({
    date: z.string(),
    type: z.string(),         // e.g., "presidential", "parliamentary"
    status: z.enum(['scheduled', 'postponed', 'completed', 'cancelled']),
    keyMilestones: z.array(z.object({
      date: z.string(),
      milestone: z.string()
    })).optional()
  }))
});

export const ElectionCalendarArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('election_calendar'),
  value: ElectionCalendarValue
});

export const LegislativeActionsValue = z.object({
  country: z.string(),
  actions: z.array(z.object({
    date: z.string(),
    type: z.string(),         // e.g., "law passed", "decree", "constitutional amendment"
    title: z.string(),
    summary: z.string(),
    significance: z.string(),
    source: z.string()
  })),
  period: z.string()
});

export const LegislativeActionsArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('legislative_actions'),
  value: LegislativeActionsValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// HUMANITARIAN ARTIFACTS
// ═══════════════════════════════════════════════════════════════════════════════

export const RefugeeFlowSnapshotValue = z.object({
  conflict: z.string(),
  asOfDate: z.string(),
  totalDisplaced: z.string(),
  breakdown: z.array(z.object({
    destination: z.string(),
    count: z.string(),
    trend: z.enum(['increasing', 'stable', 'decreasing', 'unknown'])
  })),
  source: z.string()
});

export const RefugeeFlowSnapshotArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('refugee_flow_snapshot'),
  value: RefugeeFlowSnapshotValue
});

export const HumanitarianAccessStatusValue = z.object({
  region: z.string(),
  asOfDate: z.string(),
  overallAccess: z.enum(['full', 'partial', 'severely_restricted', 'no_access']),
  corridors: z.array(z.object({
    name: z.string(),
    status: z.enum(['open', 'limited', 'closed', 'contested']),
    lastUpdate: z.string()
  })),
  keyConstraints: z.array(z.string()),
  source: z.string()
});

export const HumanitarianAccessStatusArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('humanitarian_access_status'),
  value: HumanitarianAccessStatusValue
});

export const CivilianHarmReportsSummaryValue = z.object({
  conflict: z.string(),
  period: z.string(),
  summary: z.string(),
  incidents: z.array(z.object({
    date: z.string(),
    location: z.string(),
    description: z.string(),
    casualties: z.string().optional(),
    source: z.string()
  })),
  caveat: z.string()        // Required: civilian harm data is sensitive
});

export const CivilianHarmReportsSummaryArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('civilian_harm_reports_summary'),
  value: CivilianHarmReportsSummaryValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// COMPARATIVE / PRECEDENT ARTIFACTS
// ═══════════════════════════════════════════════════════════════════════════════

export const HistoricalPrecedentSummaryValue = z.object({
  eventType: z.string(),
  precedents: z.array(z.object({
    event: z.string(),
    year: z.string(),
    context: z.string(),
    outcome: z.string(),
    duration: z.string().optional(),
    citation: z.string()
  })),
  synthesis: z.string()
});

export const HistoricalPrecedentSummaryArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('historical_precedent_summary'),
  value: HistoricalPrecedentSummaryValue
});

export const AnalogTimelineStatsValue = z.object({
  eventType: z.string(),
  analogs: z.array(z.object({
    event: z.string(),
    startDate: z.string(),
    endDate: z.string().optional(),
    durationDays: z.number().optional(),
    outcome: z.string()
  })),
  stats: z.object({
    count: z.number(),
    avgDurationDays: z.number().optional(),
    medianDurationDays: z.number().optional(),
    outcomeDistribution: z.record(z.string(), z.number()).optional()
  }).optional()
});

export const AnalogTimelineStatsArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('analog_timeline_stats'),
  value: AnalogTimelineStatsValue
});

export const BaseRateDataValue = z.object({
  eventType: z.string(),
  observationPeriod: z.string(),
  populationDescription: z.string(),
  totalCases: z.number(),
  outcomeCount: z.number(),
  baseRate: z.string(),
  source: z.string(),
  caveat: z.string()
});

export const BaseRateDataArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('base_rate_data'),
  value: BaseRateDataValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// GENERAL CONTEXT (FALLBACK ONLY)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * General context artifact - only used when all authoritative providers fail
 * Must be clearly labeled as contextual background, NOT factual claims
 */
export const GeneralContextValue = z.object({
  contentType: z.literal('contextual_background'),
  background: z.string().describe('General background information'),
  topics: z.array(z.string()).describe('Topics covered'),
  limitations: z.string().describe('What this context does NOT cover'),
  disclaimer: z.string().describe('Warning about non-authoritative source')
});

export const GeneralContextArtifact = ArtifactEnvelope.extend({
  artifactType: z.literal('general_context'),
  value: GeneralContextValue
});

// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT TYPE UNION
// ═══════════════════════════════════════════════════════════════════════════════

export const GlobalFullSetArtifactType = z.enum([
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

export type GlobalFullSetArtifactTypeEnum = z.infer<typeof GlobalFullSetArtifactType>;

// ═══════════════════════════════════════════════════════════════════════════════
// SCHEMA REGISTRY
// ═══════════════════════════════════════════════════════════════════════════════

export const ARTIFACT_SCHEMAS_V2: Record<GlobalFullSetArtifactTypeEnum, z.ZodSchema> = {
  // Global macro
  oil_prices: OilPricesArtifact,
  gas_prices_europe: GasPricesEuropeArtifact,
  commodity_prices: CommodityPricesArtifact,
  fx_rates: FxRatesArtifact,
  shipping_rates: ShippingRatesArtifact,
  global_risk_events_timeline: GlobalRiskEventsTimelineArtifact,
  
  // Sanctions / trade
  sanctions_policy_update: SanctionsPolicyUpdateArtifact,
  trade_flow_snapshot: TradeFlowSnapshotArtifact,
  economic_pressure_indicators: EconomicPressureIndicatorsArtifact,
  
  // Diplomacy
  peace_process_status: PeaceProcessStatusArtifact,
  mediator_activity: MediatorActivityArtifact,
  official_statements: OfficialStatementsArtifact,
  treaty_text_reference: TreatyTextReferenceArtifact,
  diplomatic_events_timeline: DiplomaticEventsTimelineArtifact,
  
  // Conflict / military
  battlefield_trend_summary: BattlefieldTrendSummaryArtifact,
  frontline_snapshot: FrontlineSnapshotArtifact,
  force_generation_signals: ForceGenerationSignalsArtifact,
  weapons_transfer_status: WeaponsTransferStatusArtifact,
  strike_campaign_summary: StrikeCampaignSummaryArtifact,
  
  // Domestic stability
  domestic_unrest_signals: DomesticUnrestSignalsArtifact,
  elite_fracture_signals: EliteFractureSignalsArtifact,
  election_calendar: ElectionCalendarArtifact,
  legislative_actions: LegislativeActionsArtifact,
  
  // Humanitarian
  refugee_flow_snapshot: RefugeeFlowSnapshotArtifact,
  humanitarian_access_status: HumanitarianAccessStatusArtifact,
  civilian_harm_reports_summary: CivilianHarmReportsSummaryArtifact,
  
  // Comparative / precedent
  historical_precedent_summary: HistoricalPrecedentSummaryArtifact,
  analog_timeline_stats: AnalogTimelineStatsArtifact,
  base_rate_data: BaseRateDataArtifact,
  
  // General context (fallback only)
  general_context: GeneralContextArtifact
};

// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Validate artifact against schema
 */
export function validateArtifactV2(
  artifactType: string,
  data: unknown
): { valid: boolean; errors?: string[] } {
  const schema = ARTIFACT_SCHEMAS_V2[artifactType as GlobalFullSetArtifactTypeEnum];
  
  if (!schema) {
    // Fall back to envelope validation
    const result = ArtifactEnvelope.safeParse(data);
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
export function isArtifactStaleV2(
  asOf: string,
  ttlDays: number | null
): boolean {
  if (ttlDays === null) return false;
  
  const asOfDate = new Date(asOf);
  const now = new Date();
  const daysDiff = (now.getTime() - asOfDate.getTime()) / (1000 * 60 * 60 * 24);
  
  return daysDiff > ttlDays;
}

/**
 * Create artifact key for RTDB storage
 */
export function getArtifactKey(
  artifactType: string,
  scope: ArtifactScopeType,
  region?: string,
  marketId?: string,
  bucket?: string,
  date?: string
): string {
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
export function createBlankEnvelope(
  artifactType: string,
  scope: ArtifactScopeType,
  ttlDays: number | null,
  options: {
    region?: string;
    marketId?: string;
    provider?: SourceProviderType;
    tier?: SourceTierType;
  } = {}
): ArtifactEnvelopeType {
  const now = new Date().toISOString();
  
  // Build envelope WITHOUT undefined values
  const envelope: Record<string, unknown> = {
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
  
  return envelope as ArtifactEnvelopeType;
}

// ═══════════════════════════════════════════════════════════════════════════════
// BACKWARD-COMPATIBLE ALIASES
// ═══════════════════════════════════════════════════════════════════════════════

/** @deprecated Use ArtifactEnvelopeType instead */
export type BaseArtifactType = ArtifactEnvelopeType;
