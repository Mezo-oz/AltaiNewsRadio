"use strict";
/**
 * ARTIFACT SCHEMAS - REGISTRY
 *
 * Artifact type union and schema registry for validation.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ARTIFACT_SCHEMAS_V2 = exports.GlobalFullSetArtifactType = void 0;
const zod_1 = require("zod");
// Import all artifact schemas
const global_macro_1 = require("./schemas/global-macro");
const sanctions_trade_1 = require("./schemas/sanctions-trade");
const diplomacy_1 = require("./schemas/diplomacy");
const conflict_military_1 = require("./schemas/conflict-military");
const domestic_stability_1 = require("./schemas/domestic-stability");
const humanitarian_1 = require("./schemas/humanitarian");
const comparative_1 = require("./schemas/comparative");
const general_context_1 = require("./schemas/general-context");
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
    oil_prices: global_macro_1.OilPricesArtifact,
    gas_prices_europe: global_macro_1.GasPricesEuropeArtifact,
    commodity_prices: global_macro_1.CommodityPricesArtifact,
    fx_rates: global_macro_1.FxRatesArtifact,
    shipping_rates: global_macro_1.ShippingRatesArtifact,
    global_risk_events_timeline: global_macro_1.GlobalRiskEventsTimelineArtifact,
    // Sanctions / trade
    sanctions_policy_update: sanctions_trade_1.SanctionsPolicyUpdateArtifact,
    trade_flow_snapshot: sanctions_trade_1.TradeFlowSnapshotArtifact,
    economic_pressure_indicators: sanctions_trade_1.EconomicPressureIndicatorsArtifact,
    // Diplomacy
    peace_process_status: diplomacy_1.PeaceProcessStatusArtifact,
    mediator_activity: diplomacy_1.MediatorActivityArtifact,
    official_statements: diplomacy_1.OfficialStatementsArtifact,
    treaty_text_reference: diplomacy_1.TreatyTextReferenceArtifact,
    diplomatic_events_timeline: diplomacy_1.DiplomaticEventsTimelineArtifact,
    // Conflict / military
    battlefield_trend_summary: conflict_military_1.BattlefieldTrendSummaryArtifact,
    frontline_snapshot: conflict_military_1.FrontlineSnapshotArtifact,
    force_generation_signals: conflict_military_1.ForceGenerationSignalsArtifact,
    weapons_transfer_status: conflict_military_1.WeaponsTransferStatusArtifact,
    strike_campaign_summary: conflict_military_1.StrikeCampaignSummaryArtifact,
    // Domestic stability
    domestic_unrest_signals: domestic_stability_1.DomesticUnrestSignalsArtifact,
    elite_fracture_signals: domestic_stability_1.EliteFractureSignalsArtifact,
    election_calendar: domestic_stability_1.ElectionCalendarArtifact,
    legislative_actions: domestic_stability_1.LegislativeActionsArtifact,
    // Humanitarian
    refugee_flow_snapshot: humanitarian_1.RefugeeFlowSnapshotArtifact,
    humanitarian_access_status: humanitarian_1.HumanitarianAccessStatusArtifact,
    civilian_harm_reports_summary: humanitarian_1.CivilianHarmReportsSummaryArtifact,
    // Comparative / precedent
    historical_precedent_summary: comparative_1.HistoricalPrecedentSummaryArtifact,
    analog_timeline_stats: comparative_1.AnalogTimelineStatsArtifact,
    base_rate_data: comparative_1.BaseRateDataArtifact,
    // General context (fallback only)
    general_context: general_context_1.GeneralContextArtifact
};
//# sourceMappingURL=registry.js.map