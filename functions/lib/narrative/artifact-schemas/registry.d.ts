/**
 * ARTIFACT SCHEMAS - REGISTRY
 *
 * Artifact type union and schema registry for validation.
 */
import { z } from 'zod';
export declare const GlobalFullSetArtifactType: z.ZodEnum<["oil_prices", "gas_prices_europe", "commodity_prices", "fx_rates", "shipping_rates", "global_risk_events_timeline", "sanctions_policy_update", "trade_flow_snapshot", "economic_pressure_indicators", "peace_process_status", "mediator_activity", "official_statements", "treaty_text_reference", "diplomatic_events_timeline", "battlefield_trend_summary", "frontline_snapshot", "force_generation_signals", "weapons_transfer_status", "strike_campaign_summary", "domestic_unrest_signals", "elite_fracture_signals", "election_calendar", "legislative_actions", "refugee_flow_snapshot", "humanitarian_access_status", "civilian_harm_reports_summary", "historical_precedent_summary", "analog_timeline_stats", "base_rate_data", "general_context"]>;
export type GlobalFullSetArtifactTypeEnum = z.infer<typeof GlobalFullSetArtifactType>;
export declare const ARTIFACT_SCHEMAS_V2: Record<GlobalFullSetArtifactTypeEnum, z.ZodSchema>;
//# sourceMappingURL=registry.d.ts.map