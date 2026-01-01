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
    artifactType: GlobalFullSetArtifactTypeEnum;
    requiredParams: string[];
    optionalParams: string[];
    defaultRecencyDays: number;
    maxRecencyDays: number;
    preferredTiers: SourceTierType[];
    maxSources: number;
    domainAllowlist?: string[];
    domainBlocklist?: string[];
    compileQuery: (params: QueryTemplateParams) => string;
    extractionHints: string[];
}
export type QueryTemplateId = 'QT_OIL_PRICES_30D' | 'QT_GAS_PRICES_EUROPE_30D' | 'QT_FX_RATE_30D' | 'QT_COMMODITY_PRICE_30D' | 'QT_SHIPPING_RATES_30D' | 'QT_GLOBAL_RISK_EVENTS_30D' | 'QT_SANCTIONS_CHANGES_90D' | 'QT_TRADE_FLOW_SNAPSHOT' | 'QT_ECONOMIC_PRESSURE_90D' | 'QT_PEACE_TALKS_STATUS_30D' | 'QT_MEDIATOR_ACTIVITY_30D' | 'QT_OFFICIAL_STATEMENTS_30D' | 'QT_TREATY_TEXT_CANONICAL' | 'QT_DIPLOMATIC_EVENTS_30D' | 'QT_BATTLEFIELD_TREND_SUMMARY_90D' | 'QT_FRONTLINE_SNAPSHOT_7D' | 'QT_FORCE_GENERATION_90D' | 'QT_WEAPONS_DELIVERY_STATUS_180D' | 'QT_STRIKE_CAMPAIGN_30D' | 'QT_DOMESTIC_UNREST_60D' | 'QT_ELITE_FRACTURE_90D' | 'QT_ELECTION_CALENDAR' | 'QT_LEGISLATIVE_ACTIONS_90D' | 'QT_REFUGEE_FLOW_90D' | 'QT_HUMANITARIAN_ACCESS_90D' | 'QT_CIVILIAN_HARM_90D' | 'QT_PRECEDENT_EVENTCLASS' | 'QT_ANALOGS_EVENTCLASS';
export declare const QUERY_TEMPLATES: Record<QueryTemplateId, QueryTemplate>;
/**
 * Get a query template by ID
 */
export declare function getQueryTemplate(id: QueryTemplateId): QueryTemplate;
/**
 * Compile a query from a template
 */
export declare function compileQuery(templateId: QueryTemplateId, params: QueryTemplateParams): {
    query: string;
    template: QueryTemplate;
};
/**
 * Get all templates for an artifact type
 */
export declare function getTemplatesForArtifact(artifactType: GlobalFullSetArtifactTypeEnum): QueryTemplate[];
/**
 * Get recommended templates for an event class
 */
export declare function getRecommendedTemplatesForEventClass(eventClass: NarrativeEventClass): QueryTemplateId[];
//# sourceMappingURL=query-templates.d.ts.map