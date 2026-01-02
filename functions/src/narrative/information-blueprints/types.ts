/**
 * INFORMATION BLUEPRINTS - TYPES
 * 
 * Core type definitions for information blueprints.
 */

import { NarrativeEventClass } from '../event-classifier';
import { 
  ArtifactScopeType, 
  SourceTierType,
  GlobalFullSetArtifactTypeEnum 
} from '../artifact-schemas';
import { QueryTemplateId, QueryTemplateParams } from '../query-templates';

// ═══════════════════════════════════════════════════════════════════════════════
// RETRIEVAL TASK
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

// ═══════════════════════════════════════════════════════════════════════════════
// MARKET CONTEXT
// ═══════════════════════════════════════════════════════════════════════════════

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

// ═══════════════════════════════════════════════════════════════════════════════
// INFORMATION BLUEPRINT
// ═══════════════════════════════════════════════════════════════════════════════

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
// BACKWARD-COMPATIBLE ALIASES
// ═══════════════════════════════════════════════════════════════════════════════

/** @deprecated Use InformationBlueprintV2 instead */
export type InformationBlueprint = InformationBlueprintV2;

/** @deprecated Use RetrievalTask instead */
export type GatedRetrievalQuestion = RetrievalTask;
