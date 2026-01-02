/**
 * INFORMATION BLUEPRINTS - REGISTRY
 * 
 * Blueprint registry and accessor functions.
 */

import { NarrativeEventClass } from '../event-classifier';
import { InformationBlueprintV2, RetrievalTask, MarketContext } from './types';
import { inferConflict, inferCountry, inferActors } from './context-utils';
import {
  CEASEFIRE_BLUEPRINT,
  MILITARY_OFFENSIVE_BLUEPRINT,
  TERRITORIAL_CAPTURE_BLUEPRINT,
  SANCTIONS_POLICY_BLUEPRINT,
  COUP_ATTEMPT_BLUEPRINT,
  COMMODITY_PRICE_BLUEPRINT,
  REGIME_CHANGE_BLUEPRINT,
  HUMANITARIAN_CRISIS_BLUEPRINT,
  GENERAL_GEOPOLITICS_BLUEPRINT
} from './blueprints';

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
// ACCESSOR FUNCTIONS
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

/** Helper to get all artifacts from blueprint */
export function getAllArtifacts(blueprint: InformationBlueprintV2): string[] {
  return blueprint.retrievalTasks.map(t => t.artifactType);
}

// ═══════════════════════════════════════════════════════════════════════════════
// BACKWARD-COMPATIBLE ALIASES
// ═══════════════════════════════════════════════════════════════════════════════

/** @deprecated Use getBlueprintV2 instead */
export const getBlueprint = getBlueprintV2;
