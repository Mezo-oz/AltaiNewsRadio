/**
 * ISWProvider - Tier A provider for authoritative battlefield analysis
 * @module narrative/multi-provider-retrieval/providers/isw
 */
import type { RetrievalProvider, ProviderResult, RetrievalTask, MarketContext, GlobalFullSetArtifactTypeEnum, SourceTierType } from '../types';
export declare class ISWProvider implements RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
}
//# sourceMappingURL=isw.d.ts.map