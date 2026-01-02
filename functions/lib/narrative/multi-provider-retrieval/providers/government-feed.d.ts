/**
 * GovernmentFeedProvider - Tier A provider for government/authoritative data
 * @module narrative/multi-provider-retrieval/providers/government-feed
 */
import type { RetrievalProvider, ProviderResult, RetrievalTask, MarketContext, GlobalFullSetArtifactTypeEnum, SourceTierType } from '../types';
export declare class GovernmentFeedProvider implements RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
}
//# sourceMappingURL=government-feed.d.ts.map