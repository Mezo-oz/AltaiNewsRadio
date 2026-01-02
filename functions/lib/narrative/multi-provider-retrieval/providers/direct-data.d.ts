/**
 * DirectDataProvider - Tier A provider for quantitative data
 * Sources: EIA (oil), ICE (gas), ECB (FX), CME (commodities), Baltic Exchange (shipping)
 * @module narrative/multi-provider-retrieval/providers/direct-data
 */
import type { RetrievalProvider, ProviderResult, RetrievalTask, MarketContext, GlobalFullSetArtifactTypeEnum, SourceTierType } from '../types';
export declare class DirectDataProvider implements RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
    private fetchFromSource;
}
//# sourceMappingURL=direct-data.d.ts.map