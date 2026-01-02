/**
 * ValyuProvider - Tier C provider for optional context
 * NEVER used for quantitative or authoritative facts
 * @module narrative/multi-provider-retrieval/providers/valyu
 */
import type { RetrievalProvider, ProviderResult, RetrievalTask, MarketContext, GlobalFullSetArtifactTypeEnum, SourceTierType } from '../types';
export declare function isValyuEnabled(): boolean;
export declare function logValyuUsage(context: MarketContext, artifactType: string, success: boolean, durationMs: number): Promise<void>;
export declare class ValyuProvider implements RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
}
//# sourceMappingURL=valyu.d.ts.map