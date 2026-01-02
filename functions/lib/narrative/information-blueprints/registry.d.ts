/**
 * INFORMATION BLUEPRINTS - REGISTRY
 *
 * Blueprint registry and accessor functions.
 */
import { NarrativeEventClass } from '../event-classifier';
import { InformationBlueprintV2, RetrievalTask, MarketContext } from './types';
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
/** Helper to get all artifacts from blueprint */
export declare function getAllArtifacts(blueprint: InformationBlueprintV2): string[];
/** @deprecated Use getBlueprintV2 instead */
export declare const getBlueprint: typeof getBlueprintV2;
//# sourceMappingURL=registry.d.ts.map