/**
 * ARTIFACT SCHEMAS - REGISTRY
 * 
 * Artifact type union and schema registry for validation.
 */

import { z } from 'zod';

// Import all artifact schemas
import {
  OilPricesArtifact,
  GasPricesEuropeArtifact,
  CommodityPricesArtifact,
  FxRatesArtifact,
  ShippingRatesArtifact,
  GlobalRiskEventsTimelineArtifact
} from './schemas/global-macro';

import {
  SanctionsPolicyUpdateArtifact,
  TradeFlowSnapshotArtifact,
  EconomicPressureIndicatorsArtifact
} from './schemas/sanctions-trade';

import {
  PeaceProcessStatusArtifact,
  MediatorActivityArtifact,
  OfficialStatementsArtifact,
  TreatyTextReferenceArtifact,
  DiplomaticEventsTimelineArtifact
} from './schemas/diplomacy';

import {
  BattlefieldTrendSummaryArtifact,
  FrontlineSnapshotArtifact,
  ForceGenerationSignalsArtifact,
  WeaponsTransferStatusArtifact,
  StrikeCampaignSummaryArtifact
} from './schemas/conflict-military';

import {
  DomesticUnrestSignalsArtifact,
  EliteFractureSignalsArtifact,
  ElectionCalendarArtifact,
  LegislativeActionsArtifact
} from './schemas/domestic-stability';

import {
  RefugeeFlowSnapshotArtifact,
  HumanitarianAccessStatusArtifact,
  CivilianHarmReportsSummaryArtifact
} from './schemas/humanitarian';

import {
  HistoricalPrecedentSummaryArtifact,
  AnalogTimelineStatsArtifact,
  BaseRateDataArtifact
} from './schemas/comparative';

import { GeneralContextArtifact } from './schemas/general-context';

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
