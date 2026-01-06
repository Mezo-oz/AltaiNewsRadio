/**
 * ASSESSMENT HARDENING - SOURCE ATTRIBUTION TYPES
 * 
 * Types for relevant sources and reproducibility.
 * 
 * @version 1.0.0
 */

// ═══════════════════════════════════════════════════════════════════════════════
// RELEVANT SOURCES
// ═══════════════════════════════════════════════════════════════════════════════

export interface RelevantSource {
  sourceId: string;
  sourceName?: string;
  title: string;
  publishedAt: string;
  packetId: string;
  relevanceNote: string;
  url?: string;
  sourceTier?: number;
  isPrimaryDriver?: boolean;
}

export const RELEVANT_SOURCES_BOUNDS = {
  MAX_SOURCES_DISPLAYED: 8,
  MIN_SOURCES_DISPLAYED: 2,
  MUST_BE_FROM_USED_PACKETS: true,
  LLM_ANNOTATION_ONLY: true,
  SELECTION_ORDER: 'TIER_ASC_RECENCY_DESC'
} as const;

export interface AssessmentSourceAttribution {
  relevantSources: RelevantSource[];
  excludedSources?: {
    packetId: string;
    exclusionReason: string;
  }[];
  coverage: {
    totalPacketsAvailable: number;
    packetsUsed: number;
    packetsExcluded: number;
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// UNCERTAINTY DISCLOSURE
// ═══════════════════════════════════════════════════════════════════════════════

export interface UncertaintyDisclosure {
  contradictionsDetected: boolean;
  contradictionPacketIds: string[];
  uncertaintyNotes?: string;
  uncertaintyAreas?: string[];
  tierDisagreement?: boolean;
}

// ═══════════════════════════════════════════════════════════════════════════════
// REPRODUCIBILITY BUNDLE
// ═══════════════════════════════════════════════════════════════════════════════

export interface ReproducibilityBundle {
  assessmentInputs: {
    osintPacketIds: string[];
    articleIds: string[];
    contextCutoffTime: string;
    worldModelVersionHash: string;
    proposalIdsReferenced: string[];
    actorDataVersion?: string;
    indicatorDataVersion?: string;
  };
  modelConfig: {
    model: string;
    promptVersion: string;
    temperature: number;
    maxTokens?: number;
    additionalParams?: Record<string, any>;
  };
  timing: {
    startedAt: string;
    completedAt: string;
    durationMs: number;
  };
  contextHash: string;
}
