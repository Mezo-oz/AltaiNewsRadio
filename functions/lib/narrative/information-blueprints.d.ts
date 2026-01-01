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
import { ArtifactScopeType, SourceTierType, GlobalFullSetArtifactTypeEnum } from './artifact-schemas';
import { QueryTemplateId, QueryTemplateParams } from './query-templates';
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
export declare const INFORMATION_BLUEPRINTS_V2: Partial<Record<NarrativeEventClass, InformationBlueprintV2>>;
/**
 * Get blueprint for event class
 */
export declare function getBlueprintV2(eventClass: NarrativeEventClass): InformationBlueprintV2;
/**
 * Get required retrieval tasks for event class
 */
export declare function getRequiredTasks(eventClass: NarrativeEventClass): RetrievalTask[];
/**
 * Get all retrieval tasks for event class
 */
export declare function getAllTasks(eventClass: NarrativeEventClass): RetrievalTask[];
/**
 * Create market context from basic inputs
 */
export declare function createMarketContext(marketId: string, marketQuestion: string, region: string, eventClass: NarrativeEventClass): MarketContext;
/** @deprecated Use InformationBlueprintV2 instead */
export type InformationBlueprint = InformationBlueprintV2;
/** @deprecated Use getBlueprintV2 instead */
export declare const getBlueprint: typeof getBlueprintV2;
/** @deprecated Use RetrievalTask instead */
export type GatedRetrievalQuestion = RetrievalTask;
/** Helper to get all artifacts from blueprint */
export declare function getAllArtifacts(blueprint: InformationBlueprintV2): string[];
//# sourceMappingURL=information-blueprints.d.ts.map