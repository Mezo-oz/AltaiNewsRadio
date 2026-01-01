/**
 * INFORMATION BLUEPRINTS V2 — Global Full Set Integration
 * 
 * Maps each NarrativeEventClass to a set of retrieval tasks with:
 * - artifactType
 * - scope
 * - ttlDays
 * - required boolean
 * - whyItMatters (human-friendly)
 * - queryTemplateId
 * - params function based on market + region + actors
 * - tier preferences
 * 
 * @version 2.0
 */

import { NarrativeEventClass } from './event-classifier';
import { 
  ArtifactScopeType, 
  SourceTierType,
  GlobalFullSetArtifactTypeEnum 
} from './artifact-schemas';
import { QueryTemplateId, QueryTemplateParams } from './query-templates';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface RetrievalTask {
  artifactType: GlobalFullSetArtifactTypeEnum;
  scope: ArtifactScopeType;
  ttlDays: number | null;
  required: boolean;
  whyItMatters: string;
  queryTemplateId: QueryTemplateId;
  
  /**
   * Function to generate query params from market context
   */
  getParams: (context: MarketContext) => QueryTemplateParams;
  
  /**
   * Preferred source tiers in order
   */
  tierPreferences: SourceTierType[];
  
  /**
   * Optional: specific sources to prioritize
   */
  preferredSources?: string[];
}

export interface MarketContext {
  marketId: string;
  marketQuestion: string;
  region: string;
  
  // Derived context (populated by classifier or upstream)
  country?: string;
  countries?: string[];
  actors?: string[];
  conflict?: string;
  eventClass: NarrativeEventClass;
}

export interface InformationBlueprintV2 {
  eventClass: NarrativeEventClass;
  description: string;
  
  /**
   * Contextual framing guidance for the narrator
   */
  contextualFraming?: string;
  
  /**
   * Core domains for narrative context
   */
  informationDomains: string[];
  
  /**
   * Retrieval tasks in priority order
   */
  retrievalTasks: RetrievalTask[];
}

// ═══════════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Infer conflict name from region
 */
function inferConflict(region: string): string {
  const conflictMap: Record<string, string> = {
    'ukraine': 'Ukraine Russia',
    'russia': 'Ukraine Russia',
    'gaza': 'Israel Gaza',
    'israel': 'Israel Gaza',
    'taiwan': 'Taiwan China',
    'china': 'Taiwan China',
    'iran': 'Iran',
    'yemen': 'Yemen Houthis',
    'venezuela': 'Venezuela',
    'indiapak': 'India Pakistan'
  };
  return conflictMap[region.toLowerCase()] || region;
}

/**
 * Infer primary country from region
 */
function inferCountry(region: string): string {
  const countryMap: Record<string, string> = {
    'ukraine': 'Ukraine',
    'russia': 'Russia',
    'gaza': 'Israel',
    'israel': 'Israel',
    'taiwan': 'Taiwan',
    'china': 'China',
    'iran': 'Iran',
    'yemen': 'Yemen',
    'venezuela': 'Venezuela',
    'indiapak': 'India'
  };
  return countryMap[region.toLowerCase()] || region;
}

/**
 * Infer key actors from region
 */
function inferActors(region: string): string[] {
  const actorMap: Record<string, string[]> = {
    'ukraine': ['Zelensky', 'Putin', 'Biden'],
    'russia': ['Putin', 'Zelensky', 'Biden'],
    'gaza': ['Netanyahu', 'Hamas', 'Biden'],
    'israel': ['Netanyahu', 'Hamas', 'Biden'],
    'taiwan': ['Xi Jinping', 'Taiwan', 'Biden'],
    'china': ['Xi Jinping', 'Taiwan', 'Biden'],
    'iran': ['Khamenei', 'Raisi', 'Biden'],
    'yemen': ['Houthis', 'Saudi Arabia'],
    'venezuela': ['Maduro', 'Guaido']
  };
  return actorMap[region.toLowerCase()] || [];
}

// ═══════════════════════════════════════════════════════════════════════════════
// CEASEFIRE / PEACE PROCESS BLUEPRINT
// ═══════════════════════════════════════════════════════════════════════════════

const CEASEFIRE_BLUEPRINT: InformationBlueprintV2 = {
  eventClass: 'CEASEFIRE_OR_TRUCE_PROCESS',
  description: 'Ceasefire negotiations, peace talks, and truce processes',
  informationDomains: [
    'diplomatic_signals',
    'battlefield_dynamics',
    'economic_pressure',
    'historical_precedent'
  ],
  retrievalTasks: [
    {
      artifactType: 'peace_process_status',
      scope: 'region',
      ttlDays: 2,
      required: true,
      whyItMatters: 'Current status of peace talks determines baseline context',
      queryTemplateId: 'QT_PEACE_TALKS_STATUS_30D',
      getParams: (ctx) => ({
        conflict: ctx.conflict || inferConflict(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'official_statements',
      scope: 'region',
      ttlDays: 3,
      required: true,
      whyItMatters: 'Leader rhetoric signals willingness or reluctance to negotiate',
      queryTemplateId: 'QT_OFFICIAL_STATEMENTS_30D',
      getParams: (ctx) => ({
        actors: ctx.actors || inferActors(ctx.region),
        topic: 'ceasefire peace negotiations'
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'battlefield_trend_summary',
      scope: 'region',
      ttlDays: 3,
      required: true,
      whyItMatters: 'Battlefield dynamics affect negotiating positions',
      queryTemplateId: 'QT_BATTLEFIELD_TREND_SUMMARY_90D',
      getParams: (ctx) => ({
        conflict: ctx.conflict || inferConflict(ctx.region)
      }),
      tierPreferences: ['A', 'B'],
      preferredSources: ['iswresearch.org', 'understandingwar.org']
    },
    {
      artifactType: 'mediator_activity',
      scope: 'region',
      ttlDays: 7,
      required: false,
      whyItMatters: 'Third-party mediation efforts can create diplomatic openings',
      queryTemplateId: 'QT_MEDIATOR_ACTIVITY_30D',
      getParams: (ctx) => ({
        conflict: ctx.conflict || inferConflict(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'oil_prices',
      scope: 'global',
      ttlDays: 1,
      required: false,
      whyItMatters: 'Oil prices affect economic calculus of conflict parties',
      queryTemplateId: 'QT_OIL_PRICES_30D',
      getParams: () => ({}),
      tierPreferences: ['A']
    },
    {
      artifactType: 'sanctions_policy_update',
      scope: 'region',
      ttlDays: 7,
      required: false,
      whyItMatters: 'Sanctions changes affect economic pressure on parties',
      queryTemplateId: 'QT_SANCTIONS_CHANGES_90D',
      getParams: (ctx) => ({
        country: ctx.country || inferCountry(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'historical_precedent_summary',
      scope: 'global',
      ttlDays: 30,
      required: false,
      whyItMatters: 'Historical precedents inform expectations for process duration and outcomes',
      queryTemplateId: 'QT_PRECEDENT_EVENTCLASS',
      getParams: (ctx) => ({
        eventClass: ctx.eventClass
      }),
      tierPreferences: ['A', 'B']
    }
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// MILITARY OFFENSIVE BLUEPRINT
// ═══════════════════════════════════════════════════════════════════════════════

const MILITARY_OFFENSIVE_BLUEPRINT: InformationBlueprintV2 = {
  eventClass: 'MILITARY_OFFENSIVE',
  description: 'Major military offensive operations',
  informationDomains: [
    'battlefield_dynamics',
    'force_generation',
    'weapons_transfers',
    'historical_precedent'
  ],
  retrievalTasks: [
    {
      artifactType: 'battlefield_trend_summary',
      scope: 'region',
      ttlDays: 3,
      required: true,
      whyItMatters: 'Current battlefield trends set context for offensive potential',
      queryTemplateId: 'QT_BATTLEFIELD_TREND_SUMMARY_90D',
      getParams: (ctx) => ({
        conflict: ctx.conflict || inferConflict(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'frontline_snapshot',
      scope: 'region',
      ttlDays: 3,
      required: true,
      whyItMatters: 'Current frontline status indicates areas of activity',
      queryTemplateId: 'QT_FRONTLINE_SNAPSHOT_7D',
      getParams: (ctx) => ({
        conflict: ctx.conflict || inferConflict(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'force_generation_signals',
      scope: 'region',
      ttlDays: 7,
      required: true,
      whyItMatters: 'Mobilization and recruitment indicate offensive capacity',
      queryTemplateId: 'QT_FORCE_GENERATION_90D',
      getParams: (ctx) => ({
        country: ctx.country || inferCountry(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'weapons_transfer_status',
      scope: 'region',
      ttlDays: 14,
      required: false,
      whyItMatters: 'Weapons deliveries affect offensive and defensive capabilities',
      queryTemplateId: 'QT_WEAPONS_DELIVERY_STATUS_180D',
      getParams: (ctx) => ({
        recipient: ctx.country || inferCountry(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'strike_campaign_summary',
      scope: 'region',
      ttlDays: 7,
      required: false,
      whyItMatters: 'Strike patterns can precede or accompany offensive operations',
      queryTemplateId: 'QT_STRIKE_CAMPAIGN_30D',
      getParams: (ctx) => ({
        conflict: ctx.conflict || inferConflict(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'historical_precedent_summary',
      scope: 'global',
      ttlDays: 30,
      required: false,
      whyItMatters: 'Historical offensive operations inform expectations',
      queryTemplateId: 'QT_PRECEDENT_EVENTCLASS',
      getParams: (ctx) => ({
        eventClass: ctx.eventClass
      }),
      tierPreferences: ['A', 'B']
    }
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// TERRITORIAL CAPTURE BLUEPRINT
// ═══════════════════════════════════════════════════════════════════════════════

const TERRITORIAL_CAPTURE_BLUEPRINT: InformationBlueprintV2 = {
  eventClass: 'TERRITORIAL_CAPTURE',
  description: 'Capture of specific territory or cities',
  informationDomains: [
    'battlefield_dynamics',
    'force_generation',
    'historical_precedent'
  ],
  retrievalTasks: [
    {
      artifactType: 'frontline_snapshot',
      scope: 'region',
      ttlDays: 2,
      required: true,
      whyItMatters: 'Current frontline status shows territorial control',
      queryTemplateId: 'QT_FRONTLINE_SNAPSHOT_7D',
      getParams: (ctx) => ({
        conflict: ctx.conflict || inferConflict(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'battlefield_trend_summary',
      scope: 'region',
      ttlDays: 3,
      required: true,
      whyItMatters: 'Battlefield trends indicate offensive momentum',
      queryTemplateId: 'QT_BATTLEFIELD_TREND_SUMMARY_90D',
      getParams: (ctx) => ({
        conflict: ctx.conflict || inferConflict(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'force_generation_signals',
      scope: 'region',
      ttlDays: 7,
      required: false,
      whyItMatters: 'Force generation affects capacity for territorial gains',
      queryTemplateId: 'QT_FORCE_GENERATION_90D',
      getParams: (ctx) => ({
        country: ctx.country || inferCountry(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'historical_precedent_summary',
      scope: 'global',
      ttlDays: 30,
      required: false,
      whyItMatters: 'Historical siege and capture precedents inform timelines',
      queryTemplateId: 'QT_PRECEDENT_EVENTCLASS',
      getParams: (ctx) => ({
        eventClass: ctx.eventClass
      }),
      tierPreferences: ['A', 'B']
    }
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// SANCTIONS POLICY BLUEPRINT
// ═══════════════════════════════════════════════════════════════════════════════

const SANCTIONS_POLICY_BLUEPRINT: InformationBlueprintV2 = {
  eventClass: 'SANCTIONS_POLICY',
  description: 'Sanctions imposition, expansion, or lifting',
  informationDomains: [
    'economic_pressure',
    'diplomatic_signals',
    'trade_flows'
  ],
  retrievalTasks: [
    {
      artifactType: 'sanctions_policy_update',
      scope: 'region',
      ttlDays: 3,
      required: true,
      whyItMatters: 'Recent sanctions changes are core context',
      queryTemplateId: 'QT_SANCTIONS_CHANGES_90D',
      getParams: (ctx) => ({
        country: ctx.country || inferCountry(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'economic_pressure_indicators',
      scope: 'region',
      ttlDays: 7,
      required: true,
      whyItMatters: 'Economic indicators show sanctions impact',
      queryTemplateId: 'QT_ECONOMIC_PRESSURE_90D',
      getParams: (ctx) => ({
        country: ctx.country || inferCountry(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'trade_flow_snapshot',
      scope: 'region',
      ttlDays: 30,
      required: false,
      whyItMatters: 'Trade flows show sanctions effectiveness',
      queryTemplateId: 'QT_TRADE_FLOW_SNAPSHOT',
      getParams: (ctx) => ({
        country: ctx.country || inferCountry(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'oil_prices',
      scope: 'global',
      ttlDays: 1,
      required: false,
      whyItMatters: 'Energy sanctions affect global oil prices',
      queryTemplateId: 'QT_OIL_PRICES_30D',
      getParams: () => ({}),
      tierPreferences: ['A']
    },
    {
      artifactType: 'official_statements',
      scope: 'region',
      ttlDays: 7,
      required: false,
      whyItMatters: 'Official statements signal sanctions policy direction',
      queryTemplateId: 'QT_OFFICIAL_STATEMENTS_30D',
      getParams: (ctx) => ({
        actors: ['Biden', 'EU', 'G7'],
        topic: 'sanctions'
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'historical_precedent_summary',
      scope: 'global',
      ttlDays: 30,
      required: false,
      whyItMatters: 'Historical sanctions effectiveness informs expectations',
      queryTemplateId: 'QT_PRECEDENT_EVENTCLASS',
      getParams: (ctx) => ({
        eventClass: ctx.eventClass
      }),
      tierPreferences: ['A', 'B']
    }
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// COUP ATTEMPT BLUEPRINT
// ═══════════════════════════════════════════════════════════════════════════════

const COUP_ATTEMPT_BLUEPRINT: InformationBlueprintV2 = {
  eventClass: 'COUP_ATTEMPT',
  description: 'Coup attempts and power seizures',
  informationDomains: [
    'domestic_stability',
    'elite_dynamics',
    'military_signals',
    'historical_precedent'
  ],
  retrievalTasks: [
    {
      artifactType: 'elite_fracture_signals',
      scope: 'region',
      ttlDays: 7,
      required: true,
      whyItMatters: 'Elite fractures precede coup attempts',
      queryTemplateId: 'QT_ELITE_FRACTURE_90D',
      getParams: (ctx) => ({
        country: ctx.country || inferCountry(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'domestic_unrest_signals',
      scope: 'region',
      ttlDays: 7,
      required: true,
      whyItMatters: 'Domestic unrest can trigger or accompany coups',
      queryTemplateId: 'QT_DOMESTIC_UNREST_60D',
      getParams: (ctx) => ({
        country: ctx.country || inferCountry(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'force_generation_signals',
      scope: 'region',
      ttlDays: 7,
      required: false,
      whyItMatters: 'Military movements may signal coup preparation',
      queryTemplateId: 'QT_FORCE_GENERATION_90D',
      getParams: (ctx) => ({
        country: ctx.country || inferCountry(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'legislative_actions',
      scope: 'region',
      ttlDays: 14,
      required: false,
      whyItMatters: 'Legal changes may indicate power consolidation',
      queryTemplateId: 'QT_LEGISLATIVE_ACTIONS_90D',
      getParams: (ctx) => ({
        country: ctx.country || inferCountry(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'historical_precedent_summary',
      scope: 'global',
      ttlDays: 30,
      required: false,
      whyItMatters: 'Historical coup patterns inform expectations',
      queryTemplateId: 'QT_PRECEDENT_EVENTCLASS',
      getParams: (ctx) => ({
        eventClass: ctx.eventClass
      }),
      tierPreferences: ['A', 'B']
    }
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// COMMODITY PRICE MOVEMENT BLUEPRINT
// ═══════════════════════════════════════════════════════════════════════════════

const COMMODITY_PRICE_BLUEPRINT: InformationBlueprintV2 = {
  eventClass: 'COMMODITY_PRICE_MOVEMENT',
  description: 'Significant commodity price changes',
  informationDomains: [
    'global_markets',
    'sanctions_trade',
    'supply_disruptions'
  ],
  retrievalTasks: [
    {
      artifactType: 'oil_prices',
      scope: 'global',
      ttlDays: 1,
      required: true,
      whyItMatters: 'Oil is the primary commodity price indicator',
      queryTemplateId: 'QT_OIL_PRICES_30D',
      getParams: () => ({}),
      tierPreferences: ['A']
    },
    {
      artifactType: 'gas_prices_europe',
      scope: 'global',
      ttlDays: 1,
      required: false,
      whyItMatters: 'European gas prices affect energy markets',
      queryTemplateId: 'QT_GAS_PRICES_EUROPE_30D',
      getParams: () => ({}),
      tierPreferences: ['A']
    },
    {
      artifactType: 'commodity_prices',
      scope: 'global',
      ttlDays: 3,
      required: true,
      whyItMatters: 'Broader commodity prices show market stress',
      queryTemplateId: 'QT_COMMODITY_PRICE_30D',
      getParams: () => ({
        commodity: 'wheat corn fertilizer'
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'shipping_rates',
      scope: 'global',
      ttlDays: 7,
      required: false,
      whyItMatters: 'Shipping disruptions affect commodity prices',
      queryTemplateId: 'QT_SHIPPING_RATES_30D',
      getParams: () => ({}),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'sanctions_policy_update',
      scope: 'global',
      ttlDays: 7,
      required: false,
      whyItMatters: 'Sanctions affect commodity supply chains',
      queryTemplateId: 'QT_SANCTIONS_CHANGES_90D',
      getParams: (ctx) => ({
        country: ctx.country || 'Russia'
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'global_risk_events_timeline',
      scope: 'global',
      ttlDays: 7,
      required: false,
      whyItMatters: 'Risk events drive commodity price volatility',
      queryTemplateId: 'QT_GLOBAL_RISK_EVENTS_30D',
      getParams: () => ({}),
      tierPreferences: ['A', 'B']
    }
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// REGIME CHANGE BLUEPRINT
// ═══════════════════════════════════════════════════════════════════════════════

const REGIME_CHANGE_BLUEPRINT: InformationBlueprintV2 = {
  eventClass: 'REGIME_CHANGE',
  description: 'Regime transitions and leadership changes',
  informationDomains: [
    'domestic_stability',
    'elite_dynamics',
    'historical_precedent'
  ],
  retrievalTasks: [
    {
      artifactType: 'elite_fracture_signals',
      scope: 'region',
      ttlDays: 7,
      required: true,
      whyItMatters: 'Elite dynamics are central to regime stability',
      queryTemplateId: 'QT_ELITE_FRACTURE_90D',
      getParams: (ctx) => ({
        country: ctx.country || inferCountry(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'domestic_unrest_signals',
      scope: 'region',
      ttlDays: 7,
      required: true,
      whyItMatters: 'Popular unrest can drive regime change',
      queryTemplateId: 'QT_DOMESTIC_UNREST_60D',
      getParams: (ctx) => ({
        country: ctx.country || inferCountry(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'election_calendar',
      scope: 'region',
      ttlDays: 30,
      required: false,
      whyItMatters: 'Elections can be vehicles for regime change',
      queryTemplateId: 'QT_ELECTION_CALENDAR',
      getParams: (ctx) => ({
        country: ctx.country || inferCountry(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'economic_pressure_indicators',
      scope: 'region',
      ttlDays: 14,
      required: false,
      whyItMatters: 'Economic stress can destabilize regimes',
      queryTemplateId: 'QT_ECONOMIC_PRESSURE_90D',
      getParams: (ctx) => ({
        country: ctx.country || inferCountry(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'historical_precedent_summary',
      scope: 'global',
      ttlDays: 30,
      required: false,
      whyItMatters: 'Historical regime changes inform expectations',
      queryTemplateId: 'QT_PRECEDENT_EVENTCLASS',
      getParams: (ctx) => ({
        eventClass: ctx.eventClass
      }),
      tierPreferences: ['A', 'B']
    }
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// HUMANITARIAN CRISIS BLUEPRINT
// ═══════════════════════════════════════════════════════════════════════════════

const HUMANITARIAN_CRISIS_BLUEPRINT: InformationBlueprintV2 = {
  eventClass: 'HUMANITARIAN_CRISIS',
  description: 'Humanitarian emergencies and crises',
  informationDomains: [
    'humanitarian',
    'conflict',
    'displacement'
  ],
  retrievalTasks: [
    {
      artifactType: 'refugee_flow_snapshot',
      scope: 'region',
      ttlDays: 7,
      required: true,
      whyItMatters: 'Displacement is a key humanitarian indicator',
      queryTemplateId: 'QT_REFUGEE_FLOW_90D',
      getParams: (ctx) => ({
        conflict: ctx.conflict || inferConflict(ctx.region)
      }),
      tierPreferences: ['A']
    },
    {
      artifactType: 'humanitarian_access_status',
      scope: 'region',
      ttlDays: 7,
      required: true,
      whyItMatters: 'Aid access determines humanitarian response capacity',
      queryTemplateId: 'QT_HUMANITARIAN_ACCESS_90D',
      getParams: (ctx) => ({
        region: ctx.region
      }),
      tierPreferences: ['A']
    },
    {
      artifactType: 'civilian_harm_reports_summary',
      scope: 'region',
      ttlDays: 14,
      required: false,
      whyItMatters: 'Civilian harm reports document crisis severity',
      queryTemplateId: 'QT_CIVILIAN_HARM_90D',
      getParams: (ctx) => ({
        conflict: ctx.conflict || inferConflict(ctx.region)
      }),
      tierPreferences: ['A']
    },
    {
      artifactType: 'battlefield_trend_summary',
      scope: 'region',
      ttlDays: 7,
      required: false,
      whyItMatters: 'Conflict dynamics drive humanitarian conditions',
      queryTemplateId: 'QT_BATTLEFIELD_TREND_SUMMARY_90D',
      getParams: (ctx) => ({
        conflict: ctx.conflict || inferConflict(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    }
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// DEFAULT BLUEPRINT (GENERAL_GEOPOLITICS)
// ═══════════════════════════════════════════════════════════════════════════════

const GENERAL_GEOPOLITICS_BLUEPRINT: InformationBlueprintV2 = {
  eventClass: 'GENERAL_GEOPOLITICS',
  description: 'General geopolitical events not fitting other categories',
  informationDomains: [
    'diplomatic_signals',
    'economic_indicators',
    'historical_precedent'
  ],
  retrievalTasks: [
    {
      artifactType: 'official_statements',
      scope: 'region',
      ttlDays: 7,
      required: false,
      whyItMatters: 'Official statements provide context',
      queryTemplateId: 'QT_OFFICIAL_STATEMENTS_30D',
      getParams: (ctx) => ({
        actors: ctx.actors || inferActors(ctx.region)
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'global_risk_events_timeline',
      scope: 'global',
      ttlDays: 7,
      required: false,
      whyItMatters: 'Recent events provide context',
      queryTemplateId: 'QT_GLOBAL_RISK_EVENTS_30D',
      getParams: (ctx) => ({
        region: ctx.region
      }),
      tierPreferences: ['A', 'B']
    },
    {
      artifactType: 'historical_precedent_summary',
      scope: 'global',
      ttlDays: 30,
      required: false,
      whyItMatters: 'Historical context informs expectations',
      queryTemplateId: 'QT_PRECEDENT_EVENTCLASS',
      getParams: (ctx) => ({
        eventClass: ctx.eventClass
      }),
      tierPreferences: ['A', 'B']
    }
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// BLUEPRINT REGISTRY
// ═══════════════════════════════════════════════════════════════════════════════

export const INFORMATION_BLUEPRINTS_V2: Partial<Record<NarrativeEventClass, InformationBlueprintV2>> = {
  'CEASEFIRE_OR_TRUCE_PROCESS': CEASEFIRE_BLUEPRINT,
  'MILITARY_OFFENSIVE': MILITARY_OFFENSIVE_BLUEPRINT,
  'TERRITORIAL_CAPTURE': TERRITORIAL_CAPTURE_BLUEPRINT,
  'SANCTIONS_POLICY': SANCTIONS_POLICY_BLUEPRINT,
  'COUP_ATTEMPT': COUP_ATTEMPT_BLUEPRINT,
  'COMMODITY_PRICE_MOVEMENT': COMMODITY_PRICE_BLUEPRINT,
  'REGIME_CHANGE': REGIME_CHANGE_BLUEPRINT,
  'HUMANITARIAN_CRISIS': HUMANITARIAN_CRISIS_BLUEPRINT,
  'GENERAL_GEOPOLITICS': GENERAL_GEOPOLITICS_BLUEPRINT
};

// ═══════════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Get blueprint for event class
 */
export function getBlueprintV2(eventClass: NarrativeEventClass): InformationBlueprintV2 {
  return INFORMATION_BLUEPRINTS_V2[eventClass] || GENERAL_GEOPOLITICS_BLUEPRINT;
}

/**
 * Get required retrieval tasks for event class
 */
export function getRequiredTasks(eventClass: NarrativeEventClass): RetrievalTask[] {
  const blueprint = getBlueprintV2(eventClass);
  return blueprint.retrievalTasks.filter(t => t.required);
}

/**
 * Get all retrieval tasks for event class
 */
export function getAllTasks(eventClass: NarrativeEventClass): RetrievalTask[] {
  const blueprint = getBlueprintV2(eventClass);
  return blueprint.retrievalTasks;
}

/**
 * Create market context from basic inputs
 */
export function createMarketContext(
  marketId: string,
  marketQuestion: string,
  region: string,
  eventClass: NarrativeEventClass
): MarketContext {
  return {
    marketId,
    marketQuestion,
    region,
    eventClass,
    country: inferCountry(region),
    conflict: inferConflict(region),
    actors: inferActors(region)
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// BACKWARD-COMPATIBLE ALIASES
// ═══════════════════════════════════════════════════════════════════════════════

/** @deprecated Use InformationBlueprintV2 instead */
export type InformationBlueprint = InformationBlueprintV2;

/** @deprecated Use getBlueprintV2 instead */
export const getBlueprint = getBlueprintV2;

/** @deprecated Use RetrievalTask instead */
export type GatedRetrievalQuestion = RetrievalTask;

/** Helper to get all artifacts from blueprint */
export function getAllArtifacts(blueprint: InformationBlueprintV2): string[] {
  return blueprint.retrievalTasks.map(t => t.artifactType);
}
