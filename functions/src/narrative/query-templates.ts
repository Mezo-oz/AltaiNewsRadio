/**
 * QUERY TEMPLATES — Global Full Set
 * 
 * Templates for retrieving factual artifacts. Each template specifies:
 * - Required params
 * - Recommended recency window
 * - Preferred source tier order
 * - Max sources
 * - Domain allowlist/blocklist hooks
 * 
 * Templates produce fact-seeking queries (no "predict", no probability language).
 * 
 * @version 1.0
 */

import { SourceTierType, GlobalFullSetArtifactTypeEnum } from './artifact-schemas';
import { NarrativeEventClass } from './event-classifier';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface QueryTemplateParams {
  region?: string;
  marketId?: string;
  country?: string;
  countries?: string[];
  actors?: string[];
  conflict?: string;
  eventClass?: NarrativeEventClass;
  commodity?: string;
  currencyPair?: string;
  startDate?: string;
  endDate?: string;
  [key: string]: string | string[] | undefined;
}

export interface QueryTemplate {
  id: string;
  name: string;
  description: string;
  
  // Target artifact
  artifactType: GlobalFullSetArtifactTypeEnum;
  
  // Params
  requiredParams: string[];
  optionalParams: string[];
  
  // Recency
  defaultRecencyDays: number;
  maxRecencyDays: number;
  
  // Source preferences
  preferredTiers: SourceTierType[];
  maxSources: number;
  
  // Domain filtering
  domainAllowlist?: string[];
  domainBlocklist?: string[];
  
  // Query compilation
  compileQuery: (params: QueryTemplateParams) => string;
  
  // Extraction hints for LLM
  extractionHints: string[];
}

export type QueryTemplateId = 
  // Macro
  | 'QT_OIL_PRICES_30D'
  | 'QT_GAS_PRICES_EUROPE_30D'
  | 'QT_FX_RATE_30D'
  | 'QT_COMMODITY_PRICE_30D'
  | 'QT_SHIPPING_RATES_30D'
  | 'QT_GLOBAL_RISK_EVENTS_30D'
  
  // Sanctions / Trade
  | 'QT_SANCTIONS_CHANGES_90D'
  | 'QT_TRADE_FLOW_SNAPSHOT'
  | 'QT_ECONOMIC_PRESSURE_90D'
  
  // Diplomacy
  | 'QT_PEACE_TALKS_STATUS_30D'
  | 'QT_MEDIATOR_ACTIVITY_30D'
  | 'QT_OFFICIAL_STATEMENTS_30D'
  | 'QT_TREATY_TEXT_CANONICAL'
  | 'QT_DIPLOMATIC_EVENTS_30D'
  
  // Conflict / Military
  | 'QT_BATTLEFIELD_TREND_SUMMARY_90D'
  | 'QT_FRONTLINE_SNAPSHOT_7D'
  | 'QT_FORCE_GENERATION_90D'
  | 'QT_WEAPONS_DELIVERY_STATUS_180D'
  | 'QT_STRIKE_CAMPAIGN_30D'
  
  // Domestic Stability
  | 'QT_DOMESTIC_UNREST_60D'
  | 'QT_ELITE_FRACTURE_90D'
  | 'QT_ELECTION_CALENDAR'
  | 'QT_LEGISLATIVE_ACTIONS_90D'
  
  // Humanitarian
  | 'QT_REFUGEE_FLOW_90D'
  | 'QT_HUMANITARIAN_ACCESS_90D'
  | 'QT_CIVILIAN_HARM_90D'
  
  // Precedent / Comparative
  | 'QT_PRECEDENT_EVENTCLASS'
  | 'QT_ANALOGS_EVENTCLASS';

// ═══════════════════════════════════════════════════════════════════════════════
// MACRO TEMPLATES
// ═══════════════════════════════════════════════════════════════════════════════

const QT_OIL_PRICES_30D: QueryTemplate = {
  id: 'QT_OIL_PRICES_30D',
  name: 'Oil Prices (30 days)',
  description: 'Brent and WTI crude oil prices for the past 30 days',
  artifactType: 'oil_prices',
  requiredParams: [],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 30,
  maxRecencyDays: 90,
  preferredTiers: ['A', 'B'],
  maxSources: 3,
  domainAllowlist: ['eia.gov', 'reuters.com', 'bloomberg.com', 'oilprice.com'],
  compileQuery: (params) => {
    const period = params.startDate && params.endDate 
      ? `from ${params.startDate} to ${params.endDate}`
      : 'past 30 days';
    return `Brent crude oil price WTI crude oil price ${period} average high low USD per barrel`;
  },
  extractionHints: [
    'Extract Brent and WTI prices separately',
    'Include average, high, low for the period',
    'All prices in USD per barrel',
    'Note any significant price movements or events'
  ]
};

const QT_GAS_PRICES_EUROPE_30D: QueryTemplate = {
  id: 'QT_GAS_PRICES_EUROPE_30D',
  name: 'European Gas Prices (30 days)',
  description: 'TTF natural gas prices for Europe',
  artifactType: 'gas_prices_europe',
  requiredParams: [],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 30,
  maxRecencyDays: 90,
  preferredTiers: ['A', 'B'],
  maxSources: 3,
  domainAllowlist: ['theice.com', 'reuters.com', 'bloomberg.com'],
  compileQuery: (params) => {
    const period = params.startDate && params.endDate 
      ? `from ${params.startDate} to ${params.endDate}`
      : 'past 30 days';
    return `TTF natural gas price Europe ${period} EUR MWh average`;
  },
  extractionHints: [
    'Extract TTF benchmark price',
    'Include average, high, low for the period',
    'Price in EUR per MWh',
    'Note supply disruptions or notable events'
  ]
};

const QT_FX_RATE_30D: QueryTemplate = {
  id: 'QT_FX_RATE_30D',
  name: 'FX Rate (30 days)',
  description: 'Foreign exchange rate for specified currency pair',
  artifactType: 'fx_rates',
  requiredParams: ['currencyPair'],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 30,
  maxRecencyDays: 90,
  preferredTiers: ['A', 'B'],
  maxSources: 3,
  compileQuery: (params) => {
    const pair = params.currencyPair || 'USD/EUR';
    const period = params.startDate && params.endDate 
      ? `from ${params.startDate} to ${params.endDate}`
      : 'past 30 days';
    return `${pair} exchange rate ${period} average high low`;
  },
  extractionHints: [
    'Extract the specific currency pair requested',
    'Include average, high, low for the period',
    'Note any central bank interventions'
  ]
};

const QT_COMMODITY_PRICE_30D: QueryTemplate = {
  id: 'QT_COMMODITY_PRICE_30D',
  name: 'Commodity Price (30 days)',
  description: 'Price data for specified commodity',
  artifactType: 'commodity_prices',
  requiredParams: ['commodity'],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 30,
  maxRecencyDays: 90,
  preferredTiers: ['A', 'B'],
  maxSources: 3,
  compileQuery: (params) => {
    const commodity = params.commodity || 'wheat';
    const period = params.startDate && params.endDate 
      ? `from ${params.startDate} to ${params.endDate}`
      : 'past 30 days';
    return `${commodity} price ${period} average futures spot`;
  },
  extractionHints: [
    'Extract the specific commodity requested',
    'Include average, high, low for the period',
    'Note unit and currency'
  ]
};

const QT_SHIPPING_RATES_30D: QueryTemplate = {
  id: 'QT_SHIPPING_RATES_30D',
  name: 'Shipping Rates (30 days)',
  description: 'Baltic Dry Index and key shipping routes',
  artifactType: 'shipping_rates',
  requiredParams: [],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 30,
  maxRecencyDays: 90,
  preferredTiers: ['A', 'B'],
  maxSources: 3,
  compileQuery: (params) => {
    const period = params.startDate && params.endDate 
      ? `from ${params.startDate} to ${params.endDate}`
      : 'past 30 days';
    return `Baltic Dry Index shipping rates ${period} container freight`;
  },
  extractionHints: [
    'Extract Baltic Dry Index if available',
    'Note any route disruptions (Red Sea, etc.)',
    'Include container shipping rates if notable'
  ]
};

const QT_GLOBAL_RISK_EVENTS_30D: QueryTemplate = {
  id: 'QT_GLOBAL_RISK_EVENTS_30D',
  name: 'Global Risk Events (30 days)',
  description: 'Timeline of major global risk events',
  artifactType: 'global_risk_events_timeline',
  requiredParams: [],
  optionalParams: ['startDate', 'endDate', 'region'],
  defaultRecencyDays: 30,
  maxRecencyDays: 90,
  preferredTiers: ['A', 'B', 'C'],
  maxSources: 5,
  compileQuery: (params) => {
    const period = params.startDate && params.endDate 
      ? `from ${params.startDate} to ${params.endDate}`
      : 'past 30 days';
    const regionFilter = params.region ? `${params.region} ` : '';
    return `${regionFilter}major geopolitical events ${period} conflict economic crisis`;
  },
  extractionHints: [
    'List events chronologically with dates',
    'Categorize: conflict, economic, political, humanitarian',
    'Include region for each event',
    'Only factual events, no predictions'
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// SANCTIONS / TRADE TEMPLATES
// ═══════════════════════════════════════════════════════════════════════════════

const QT_SANCTIONS_CHANGES_90D: QueryTemplate = {
  id: 'QT_SANCTIONS_CHANGES_90D',
  name: 'Sanctions Changes (90 days)',
  description: 'Recent sanctions policy changes',
  artifactType: 'sanctions_policy_update',
  requiredParams: ['country'],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 90,
  maxRecencyDays: 180,
  preferredTiers: ['A', 'B'],
  maxSources: 5,
  domainAllowlist: ['treasury.gov', 'state.gov', 'europa.eu', 'un.org', 'reuters.com'],
  compileQuery: (params) => {
    const country = params.country || 'Russia';
    const period = params.startDate && params.endDate 
      ? `from ${params.startDate} to ${params.endDate}`
      : 'past 90 days';
    return `${country} sanctions ${period} new imposed lifted expanded US EU UN`;
  },
  extractionHints: [
    'List each sanctions action with date',
    'Include issuer (US, EU, UN, etc.)',
    'Note sectors targeted',
    'Include brief summary of each action'
  ]
};

const QT_TRADE_FLOW_SNAPSHOT: QueryTemplate = {
  id: 'QT_TRADE_FLOW_SNAPSHOT',
  name: 'Trade Flow Snapshot',
  description: 'Export/import data for a country',
  artifactType: 'trade_flow_snapshot',
  requiredParams: ['country'],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 90,
  maxRecencyDays: 365,
  preferredTiers: ['A', 'B'],
  maxSources: 3,
  domainAllowlist: ['trademap.org', 'wto.org', 'imf.org', 'worldbank.org'],
  compileQuery: (params) => {
    const country = params.country || 'Russia';
    return `${country} trade statistics exports imports top partners volume`;
  },
  extractionHints: [
    'Extract total export/import values',
    'List top 5 trading partners',
    'Note trade balance',
    'Include time period of data'
  ]
};

const QT_ECONOMIC_PRESSURE_90D: QueryTemplate = {
  id: 'QT_ECONOMIC_PRESSURE_90D',
  name: 'Economic Pressure Indicators (90 days)',
  description: 'Economic stress indicators for a country',
  artifactType: 'economic_pressure_indicators',
  requiredParams: ['country'],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 90,
  maxRecencyDays: 180,
  preferredTiers: ['A', 'B'],
  maxSources: 5,
  compileQuery: (params) => {
    const country = params.country || 'Russia';
    return `${country} economic indicators inflation forex reserves budget deficit`;
  },
  extractionHints: [
    'Extract key indicators: inflation, reserves, budget',
    'Note trends (rising, falling, stable)',
    'Include sources for each indicator',
    'Assess overall economic pressure level'
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// DIPLOMACY TEMPLATES
// ═══════════════════════════════════════════════════════════════════════════════

const QT_PEACE_TALKS_STATUS_30D: QueryTemplate = {
  id: 'QT_PEACE_TALKS_STATUS_30D',
  name: 'Peace Talks Status (30 days)',
  description: 'Current status of peace negotiations',
  artifactType: 'peace_process_status',
  requiredParams: ['conflict'],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 30,
  maxRecencyDays: 90,
  preferredTiers: ['A', 'B'],
  maxSources: 5,
  compileQuery: (params) => {
    const conflict = params.conflict || 'Ukraine Russia';
    return `${conflict} peace talks negotiations status meetings mediators`;
  },
  extractionHints: [
    'Determine overall status: active, stalled, collapsed, no process',
    'List recent meetings with dates and participants',
    'Identify active mediators',
    'Note key obstacles mentioned'
  ]
};

const QT_MEDIATOR_ACTIVITY_30D: QueryTemplate = {
  id: 'QT_MEDIATOR_ACTIVITY_30D',
  name: 'Mediator Activity (30 days)',
  description: 'Recent mediator actions and initiatives',
  artifactType: 'mediator_activity',
  requiredParams: ['conflict'],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 30,
  maxRecencyDays: 90,
  preferredTiers: ['A', 'B'],
  maxSources: 5,
  compileQuery: (params) => {
    const conflict = params.conflict || 'Ukraine Russia';
    return `${conflict} mediation Turkey China UN Vatican Saudi Arabia peace initiative`;
  },
  extractionHints: [
    'List each mediator action with date',
    'Include mediator name and action type',
    'Note any stated outcomes',
    'Source each action'
  ]
};

const QT_OFFICIAL_STATEMENTS_30D: QueryTemplate = {
  id: 'QT_OFFICIAL_STATEMENTS_30D',
  name: 'Official Statements (30 days)',
  description: 'Recent official statements by leaders',
  artifactType: 'official_statements',
  requiredParams: ['actors'],
  optionalParams: ['topic', 'startDate', 'endDate'],
  defaultRecencyDays: 30,
  maxRecencyDays: 60,
  preferredTiers: ['A', 'B'],
  maxSources: 10,
  compileQuery: (params) => {
    const actors = params.actors?.join(' ') || 'Putin Zelensky';
    const topic = params.topic || '';
    return `${actors} official statement ${topic} speech remarks`;
  },
  extractionHints: [
    'Extract direct quotes with attribution',
    'Include speaker role and country',
    'Note context of statement',
    'Date each statement'
  ]
};

const QT_TREATY_TEXT_CANONICAL: QueryTemplate = {
  id: 'QT_TREATY_TEXT_CANONICAL',
  name: 'Treaty Text Reference',
  description: 'Canonical treaty text and key provisions',
  artifactType: 'treaty_text_reference',
  requiredParams: ['conflict'],
  optionalParams: [],
  defaultRecencyDays: 365,
  maxRecencyDays: 365 * 10,
  preferredTiers: ['A'],
  maxSources: 3,
  domainAllowlist: ['un.org', 'osce.org', 'state.gov', 'europa.eu'],
  compileQuery: (params) => {
    const conflict = params.conflict || 'Ukraine';
    return `${conflict} treaty agreement ceasefire text Minsk Budapest memorandum`;
  },
  extractionHints: [
    'Extract treaty name and date',
    'List parties to the treaty',
    'Summarize key provisions',
    'Note current status (in force, expired, etc.)'
  ]
};

const QT_DIPLOMATIC_EVENTS_30D: QueryTemplate = {
  id: 'QT_DIPLOMATIC_EVENTS_30D',
  name: 'Diplomatic Events Timeline (30 days)',
  description: 'Timeline of diplomatic meetings and events',
  artifactType: 'diplomatic_events_timeline',
  requiredParams: ['conflict'],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 30,
  maxRecencyDays: 90,
  preferredTiers: ['A', 'B'],
  maxSources: 5,
  compileQuery: (params) => {
    const conflict = params.conflict || 'Ukraine Russia';
    return `${conflict} diplomatic meeting summit visit foreign minister`;
  },
  extractionHints: [
    'List events chronologically with dates',
    'Include participants for each event',
    'Note outcomes if stated',
    'Source each event'
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// CONFLICT / MILITARY TEMPLATES
// ═══════════════════════════════════════════════════════════════════════════════

const QT_BATTLEFIELD_TREND_SUMMARY_90D: QueryTemplate = {
  id: 'QT_BATTLEFIELD_TREND_SUMMARY_90D',
  name: 'Battlefield Trend Summary (90 days)',
  description: 'Summary of battlefield developments',
  artifactType: 'battlefield_trend_summary',
  requiredParams: ['conflict'],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 90,
  maxRecencyDays: 180,
  preferredTiers: ['A', 'B'],
  maxSources: 5,
  domainAllowlist: ['understandingwar.org', 'iswresearch.org', 'janes.com'],
  compileQuery: (params) => {
    const conflict = params.conflict || 'Ukraine';
    return `${conflict} battlefield front line territorial changes offensive defensive operations`;
  },
  extractionHints: [
    'Summarize overall trend',
    'Note territorial changes',
    'Assess attrition indicators',
    'List notable developments by axis if applicable'
  ]
};

const QT_FRONTLINE_SNAPSHOT_7D: QueryTemplate = {
  id: 'QT_FRONTLINE_SNAPSHOT_7D',
  name: 'Frontline Snapshot (7 days)',
  description: 'Current frontline status',
  artifactType: 'frontline_snapshot',
  requiredParams: ['conflict'],
  optionalParams: [],
  defaultRecencyDays: 7,
  maxRecencyDays: 14,
  preferredTiers: ['A', 'B'],
  maxSources: 3,
  domainAllowlist: ['understandingwar.org', 'iswresearch.org'],
  compileQuery: (params) => {
    const conflict = params.conflict || 'Ukraine';
    return `${conflict} front line current status Bakhmut Avdiivka Kherson`;
  },
  extractionHints: [
    'Describe current status of each major axis',
    'Note recent changes',
    'Provide overall assessment',
    'Date the snapshot clearly'
  ]
};

const QT_FORCE_GENERATION_90D: QueryTemplate = {
  id: 'QT_FORCE_GENERATION_90D',
  name: 'Force Generation Signals (90 days)',
  description: 'Mobilization and recruitment indicators',
  artifactType: 'force_generation_signals',
  requiredParams: ['country'],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 90,
  maxRecencyDays: 180,
  preferredTiers: ['A', 'B'],
  maxSources: 5,
  compileQuery: (params) => {
    const country = params.country || 'Russia';
    return `${country} mobilization recruitment conscription military training rotation`;
  },
  extractionHints: [
    'List mobilization/recruitment events with dates',
    'Categorize: mobilization, recruitment, rotation, training',
    'Note scale if mentioned',
    'Assess overall force generation trend'
  ]
};

const QT_WEAPONS_DELIVERY_STATUS_180D: QueryTemplate = {
  id: 'QT_WEAPONS_DELIVERY_STATUS_180D',
  name: 'Weapons Delivery Status (180 days)',
  description: 'Status of weapons transfers',
  artifactType: 'weapons_transfer_status',
  requiredParams: ['recipient'],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 180,
  maxRecencyDays: 365,
  preferredTiers: ['A', 'B'],
  maxSources: 5,
  compileQuery: (params) => {
    const recipient = params.recipient || 'Ukraine';
    return `${recipient} weapons delivery military aid HIMARS tanks F-16 ammunition`;
  },
  extractionHints: [
    'List each weapon system',
    'Include provider country',
    'Note status: announced, in transit, delivered, operational',
    'Date each item'
  ]
};

const QT_STRIKE_CAMPAIGN_30D: QueryTemplate = {
  id: 'QT_STRIKE_CAMPAIGN_30D',
  name: 'Strike Campaign Summary (30 days)',
  description: 'Summary of strike activity',
  artifactType: 'strike_campaign_summary',
  requiredParams: ['conflict'],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 30,
  maxRecencyDays: 90,
  preferredTiers: ['A', 'B'],
  maxSources: 5,
  compileQuery: (params) => {
    const conflict = params.conflict || 'Ukraine Russia';
    return `${conflict} missile drone strike attack infrastructure energy`;
  },
  extractionHints: [
    'Categorize targets: infrastructure, military, civilian',
    'Note frequency indicators',
    'Assess overall campaign intensity',
    'Include examples of strikes'
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// DOMESTIC STABILITY TEMPLATES
// ═══════════════════════════════════════════════════════════════════════════════

const QT_DOMESTIC_UNREST_60D: QueryTemplate = {
  id: 'QT_DOMESTIC_UNREST_60D',
  name: 'Domestic Unrest Signals (60 days)',
  description: 'Protests and domestic unrest events',
  artifactType: 'domestic_unrest_signals',
  requiredParams: ['country'],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 60,
  maxRecencyDays: 180,
  preferredTiers: ['A', 'B', 'C'],
  maxSources: 5,
  compileQuery: (params) => {
    const country = params.country || 'Russia';
    return `${country} protest demonstration unrest strike riot`;
  },
  extractionHints: [
    'List events with dates and locations',
    'Categorize: protest, strike, riot, demonstration',
    'Note scale if mentioned',
    'Source each event'
  ]
};

const QT_ELITE_FRACTURE_90D: QueryTemplate = {
  id: 'QT_ELITE_FRACTURE_90D',
  name: 'Elite Fracture Signals (90 days)',
  description: 'Signs of elite disagreement or fracture',
  artifactType: 'elite_fracture_signals',
  requiredParams: ['country'],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 90,
  maxRecencyDays: 180,
  preferredTiers: ['A', 'B'],
  maxSources: 5,
  compileQuery: (params) => {
    const country = params.country || 'Russia';
    return `${country} elite resignation arrest dismissal disagreement oligarch`;
  },
  extractionHints: [
    'List signals with dates',
    'Note actors involved',
    'Assess significance (high/medium/low)',
    'CAVEAT: Elite dynamics are hard to observe externally'
  ]
};

const QT_ELECTION_CALENDAR: QueryTemplate = {
  id: 'QT_ELECTION_CALENDAR',
  name: 'Election Calendar',
  description: 'Upcoming and recent elections',
  artifactType: 'election_calendar',
  requiredParams: ['country'],
  optionalParams: [],
  defaultRecencyDays: 365,
  maxRecencyDays: 365 * 2,
  preferredTiers: ['A', 'B'],
  maxSources: 3,
  compileQuery: (params) => {
    const country = params.country || 'Russia';
    return `${country} election presidential parliamentary scheduled date`;
  },
  extractionHints: [
    'List elections with dates',
    'Note type: presidential, parliamentary, local',
    'Include status: scheduled, postponed, completed',
    'Note key milestones if applicable'
  ]
};

const QT_LEGISLATIVE_ACTIONS_90D: QueryTemplate = {
  id: 'QT_LEGISLATIVE_ACTIONS_90D',
  name: 'Legislative Actions (90 days)',
  description: 'Major legislative and policy actions',
  artifactType: 'legislative_actions',
  requiredParams: ['country'],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 90,
  maxRecencyDays: 180,
  preferredTiers: ['A', 'B'],
  maxSources: 5,
  compileQuery: (params) => {
    const country = params.country || 'Russia';
    return `${country} law passed decree legislation policy martial law`;
  },
  extractionHints: [
    'List actions with dates',
    'Include type: law, decree, amendment',
    'Summarize significance',
    'Source each action'
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// HUMANITARIAN TEMPLATES
// ═══════════════════════════════════════════════════════════════════════════════

const QT_REFUGEE_FLOW_90D: QueryTemplate = {
  id: 'QT_REFUGEE_FLOW_90D',
  name: 'Refugee Flow (90 days)',
  description: 'Refugee and displacement statistics',
  artifactType: 'refugee_flow_snapshot',
  requiredParams: ['conflict'],
  optionalParams: [],
  defaultRecencyDays: 90,
  maxRecencyDays: 180,
  preferredTiers: ['A'],
  maxSources: 3,
  domainAllowlist: ['unhcr.org', 'iom.int', 'un.org'],
  compileQuery: (params) => {
    const conflict = params.conflict || 'Ukraine';
    return `${conflict} refugees displaced persons UNHCR IOM statistics`;
  },
  extractionHints: [
    'Extract total displaced figure',
    'Break down by destination country',
    'Note trends (increasing, stable, decreasing)',
    'Date the statistics'
  ]
};

const QT_HUMANITARIAN_ACCESS_90D: QueryTemplate = {
  id: 'QT_HUMANITARIAN_ACCESS_90D',
  name: 'Humanitarian Access (90 days)',
  description: 'Humanitarian corridor and access status',
  artifactType: 'humanitarian_access_status',
  requiredParams: ['region'],
  optionalParams: [],
  defaultRecencyDays: 90,
  maxRecencyDays: 180,
  preferredTiers: ['A'],
  maxSources: 3,
  domainAllowlist: ['un.org', 'icrc.org', 'reliefweb.int'],
  compileQuery: (params) => {
    const region = params.region || 'Ukraine';
    return `${region} humanitarian access corridor aid delivery UN ICRC`;
  },
  extractionHints: [
    'Assess overall access: full, partial, restricted, no access',
    'List specific corridors with status',
    'Note key constraints',
    'Date the assessment'
  ]
};

const QT_CIVILIAN_HARM_90D: QueryTemplate = {
  id: 'QT_CIVILIAN_HARM_90D',
  name: 'Civilian Harm Reports (90 days)',
  description: 'Summary of civilian harm reports',
  artifactType: 'civilian_harm_reports_summary',
  requiredParams: ['conflict'],
  optionalParams: ['startDate', 'endDate'],
  defaultRecencyDays: 90,
  maxRecencyDays: 180,
  preferredTiers: ['A'],
  maxSources: 3,
  domainAllowlist: ['un.org', 'ohchr.org', 'hrw.org', 'amnesty.org'],
  compileQuery: (params) => {
    const conflict = params.conflict || 'Ukraine';
    return `${conflict} civilian casualties harm UN OHCHR reports`;
  },
  extractionHints: [
    'Summarize overall findings',
    'List specific incidents with dates and locations',
    'Note casualty figures if available',
    'CAVEAT: This is sensitive data - use high-quality sources only'
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// PRECEDENT / COMPARATIVE TEMPLATES
// ═══════════════════════════════════════════════════════════════════════════════

const QT_PRECEDENT_EVENTCLASS: QueryTemplate = {
  id: 'QT_PRECEDENT_EVENTCLASS',
  name: 'Historical Precedent Summary',
  description: 'Historical precedents for the event class',
  artifactType: 'historical_precedent_summary',
  requiredParams: ['eventClass'],
  optionalParams: [],
  defaultRecencyDays: 365 * 50, // Historical data
  maxRecencyDays: 365 * 100,
  preferredTiers: ['A', 'B'],
  maxSources: 5,
  compileQuery: (params) => {
    const eventClass = params.eventClass || 'ceasefire';
    const queryMap: Record<string, string> = {
      'CEASEFIRE_OR_TRUCE_PROCESS': 'historical ceasefire agreements negotiations outcomes examples',
      'MILITARY_OFFENSIVE': 'historical military offensive campaigns outcomes examples',
      'TERRITORIAL_CAPTURE': 'historical territorial conquest capture city siege outcomes',
      'REGIME_CHANGE': 'historical regime change coups transitions outcomes',
      'COUP_ATTEMPT': 'historical coup attempts success failure outcomes examples',
      'SANCTIONS_POLICY': 'historical sanctions effectiveness outcomes examples',
      'NUCLEAR_ESCALATION': 'historical nuclear crises near misses outcomes',
      'default': `historical ${eventClass} precedents outcomes examples`
    };
    return queryMap[eventClass as string] || queryMap['default'];
  },
  extractionHints: [
    'List 3-8 relevant precedents',
    'Include year and brief context',
    'State outcome clearly',
    'Include academic or authoritative citations'
  ]
};

const QT_ANALOGS_EVENTCLASS: QueryTemplate = {
  id: 'QT_ANALOGS_EVENTCLASS',
  name: 'Analog Timeline Statistics',
  description: 'Statistical analysis of similar events',
  artifactType: 'analog_timeline_stats',
  requiredParams: ['eventClass'],
  optionalParams: [],
  defaultRecencyDays: 365 * 50,
  maxRecencyDays: 365 * 100,
  preferredTiers: ['A', 'B'],
  maxSources: 5,
  compileQuery: (params) => {
    const eventClass = params.eventClass || 'ceasefire';
    return `${eventClass} duration statistics historical data outcomes timeline`;
  },
  extractionHints: [
    'List analog events with start/end dates',
    'Calculate duration if possible',
    'Note outcomes',
    'Compute basic stats if data allows (avg, median)'
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// TEMPLATE REGISTRY
// ═══════════════════════════════════════════════════════════════════════════════

export const QUERY_TEMPLATES: Record<QueryTemplateId, QueryTemplate> = {
  // Macro
  QT_OIL_PRICES_30D,
  QT_GAS_PRICES_EUROPE_30D,
  QT_FX_RATE_30D,
  QT_COMMODITY_PRICE_30D,
  QT_SHIPPING_RATES_30D,
  QT_GLOBAL_RISK_EVENTS_30D,
  
  // Sanctions / Trade
  QT_SANCTIONS_CHANGES_90D,
  QT_TRADE_FLOW_SNAPSHOT,
  QT_ECONOMIC_PRESSURE_90D,
  
  // Diplomacy
  QT_PEACE_TALKS_STATUS_30D,
  QT_MEDIATOR_ACTIVITY_30D,
  QT_OFFICIAL_STATEMENTS_30D,
  QT_TREATY_TEXT_CANONICAL,
  QT_DIPLOMATIC_EVENTS_30D,
  
  // Conflict / Military
  QT_BATTLEFIELD_TREND_SUMMARY_90D,
  QT_FRONTLINE_SNAPSHOT_7D,
  QT_FORCE_GENERATION_90D,
  QT_WEAPONS_DELIVERY_STATUS_180D,
  QT_STRIKE_CAMPAIGN_30D,
  
  // Domestic Stability
  QT_DOMESTIC_UNREST_60D,
  QT_ELITE_FRACTURE_90D,
  QT_ELECTION_CALENDAR,
  QT_LEGISLATIVE_ACTIONS_90D,
  
  // Humanitarian
  QT_REFUGEE_FLOW_90D,
  QT_HUMANITARIAN_ACCESS_90D,
  QT_CIVILIAN_HARM_90D,
  
  // Precedent / Comparative
  QT_PRECEDENT_EVENTCLASS,
  QT_ANALOGS_EVENTCLASS
};

// ═══════════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Get a query template by ID
 */
export function getQueryTemplate(id: QueryTemplateId): QueryTemplate {
  const template = QUERY_TEMPLATES[id];
  if (!template) {
    throw new Error(`Unknown query template: ${id}`);
  }
  return template;
}

/**
 * Compile a query from a template
 */
export function compileQuery(
  templateId: QueryTemplateId,
  params: QueryTemplateParams
): { query: string; template: QueryTemplate } {
  const template = getQueryTemplate(templateId);
  
  // Validate required params
  for (const required of template.requiredParams) {
    if (!params[required]) {
      throw new Error(`Missing required param '${required}' for template ${templateId}`);
    }
  }
  
  const query = template.compileQuery(params);
  return { query, template };
}

/**
 * Get all templates for an artifact type
 */
export function getTemplatesForArtifact(
  artifactType: GlobalFullSetArtifactTypeEnum
): QueryTemplate[] {
  return Object.values(QUERY_TEMPLATES).filter(t => t.artifactType === artifactType);
}

/**
 * Get recommended templates for an event class
 */
export function getRecommendedTemplatesForEventClass(
  eventClass: NarrativeEventClass
): QueryTemplateId[] {
  // Base templates for all event classes
  const base: QueryTemplateId[] = [
    'QT_PRECEDENT_EVENTCLASS'
  ];
  
  // Event class specific templates
  const specific: Partial<Record<NarrativeEventClass, QueryTemplateId[]>> = {
    'CEASEFIRE_OR_TRUCE_PROCESS': [
      'QT_PEACE_TALKS_STATUS_30D',
      'QT_MEDIATOR_ACTIVITY_30D',
      'QT_OFFICIAL_STATEMENTS_30D',
      'QT_BATTLEFIELD_TREND_SUMMARY_90D',
      'QT_DIPLOMATIC_EVENTS_30D'
    ],
    'MILITARY_OFFENSIVE': [
      'QT_BATTLEFIELD_TREND_SUMMARY_90D',
      'QT_FRONTLINE_SNAPSHOT_7D',
      'QT_FORCE_GENERATION_90D',
      'QT_WEAPONS_DELIVERY_STATUS_180D',
      'QT_STRIKE_CAMPAIGN_30D'
    ],
    'TERRITORIAL_CAPTURE': [
      'QT_BATTLEFIELD_TREND_SUMMARY_90D',
      'QT_FRONTLINE_SNAPSHOT_7D',
      'QT_FORCE_GENERATION_90D'
    ],
    'SANCTIONS_POLICY': [
      'QT_SANCTIONS_CHANGES_90D',
      'QT_ECONOMIC_PRESSURE_90D',
      'QT_TRADE_FLOW_SNAPSHOT',
      'QT_OIL_PRICES_30D'
    ],
    'COUP_ATTEMPT': [
      'QT_ELITE_FRACTURE_90D',
      'QT_DOMESTIC_UNREST_60D',
      'QT_LEGISLATIVE_ACTIONS_90D',
      'QT_FORCE_GENERATION_90D'
    ],
    'COMMODITY_PRICE_MOVEMENT': [
      'QT_OIL_PRICES_30D',
      'QT_GAS_PRICES_EUROPE_30D',
      'QT_COMMODITY_PRICE_30D',
      'QT_SANCTIONS_CHANGES_90D',
      'QT_SHIPPING_RATES_30D'
    ],
    'REGIME_CHANGE': [
      'QT_ELITE_FRACTURE_90D',
      'QT_DOMESTIC_UNREST_60D',
      'QT_LEGISLATIVE_ACTIONS_90D',
      'QT_ELECTION_CALENDAR'
    ],
    'LEADERSHIP_SURVIVAL_AUTOCRAT': [
      'QT_ELITE_FRACTURE_90D',
      'QT_DOMESTIC_UNREST_60D',
      'QT_ECONOMIC_PRESSURE_90D'
    ],
    'HUMANITARIAN_CRISIS': [
      'QT_REFUGEE_FLOW_90D',
      'QT_HUMANITARIAN_ACCESS_90D',
      'QT_CIVILIAN_HARM_90D'
    ]
  };
  
  return [...base, ...(specific[eventClass] || [])];
}
