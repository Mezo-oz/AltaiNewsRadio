/**
 * Types for multi-provider artifact retrieval
 * @module narrative/multi-provider-retrieval/types
 */
import type { ArtifactEnvelopeType, MissingArtifactType, SourceTierType, GlobalFullSetArtifactTypeEnum } from '../artifact-schemas';
import type { RetrievalTask, MarketContext } from '../information-blueprints';
export interface RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
}
export interface ProviderResult {
    success: boolean;
    artifact?: ArtifactEnvelopeType;
    error?: string;
    providerName: string;
    durationMs: number;
}
export interface ProviderPriority {
    providerName: string;
    required: boolean;
}
export type ProviderRoutingMap = Record<GlobalFullSetArtifactTypeEnum, ProviderPriority[]>;
export interface RouterResult {
    success: boolean;
    artifact?: ArtifactEnvelopeType;
    missing?: MissingArtifactType;
    providersAttempted: string[];
    providerUsed?: string;
    errors: string[];
    durationMs: number;
}
export interface BatchRouterResult {
    marketContext: MarketContext;
    results: RouterResult[];
    artifacts: Record<string, ArtifactEnvelopeType>;
    missingArtifacts: MissingArtifactType[];
    summary: {
        total: number;
        successful: number;
        failed: number;
        providersUsed: string[];
        providerCounts: Record<string, number>;
    };
    durationMs: number;
}
export type { ArtifactEnvelopeType, MissingArtifactType, SourceTierType, GlobalFullSetArtifactTypeEnum };
export type { RetrievalTask, MarketContext };
//# sourceMappingURL=types.d.ts.map