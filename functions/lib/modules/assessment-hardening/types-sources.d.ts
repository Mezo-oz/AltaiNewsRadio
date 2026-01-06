/**
 * ASSESSMENT HARDENING - SOURCE ATTRIBUTION TYPES
 *
 * Types for relevant sources and reproducibility.
 *
 * @version 1.0.0
 */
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
export declare const RELEVANT_SOURCES_BOUNDS: {
    readonly MAX_SOURCES_DISPLAYED: 8;
    readonly MIN_SOURCES_DISPLAYED: 2;
    readonly MUST_BE_FROM_USED_PACKETS: true;
    readonly LLM_ANNOTATION_ONLY: true;
    readonly SELECTION_ORDER: "TIER_ASC_RECENCY_DESC";
};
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
export interface UncertaintyDisclosure {
    contradictionsDetected: boolean;
    contradictionPacketIds: string[];
    uncertaintyNotes?: string;
    uncertaintyAreas?: string[];
    tierDisagreement?: boolean;
}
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
//# sourceMappingURL=types-sources.d.ts.map