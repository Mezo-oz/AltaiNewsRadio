/**
 * ExaProvider - Tier B provider for semantic search (precedents, treaties)
 * @module narrative/multi-provider-retrieval/providers/exa
 */
import type { RetrievalProvider, ProviderResult, RetrievalTask, MarketContext, GlobalFullSetArtifactTypeEnum, SourceTierType } from '../types';
export declare class ExaProvider implements RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
    private extractArtifact;
}
//# sourceMappingURL=exa.d.ts.map