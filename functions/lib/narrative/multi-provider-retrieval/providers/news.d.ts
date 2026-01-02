/**
 * NewsProvider - Tier B provider for news-based artifacts
 * Sources: Reuters, AP, FT
 * NEVER overrides Tier A sources
 * @module narrative/multi-provider-retrieval/providers/news
 */
import type { RetrievalProvider, ProviderResult, RetrievalTask, MarketContext, GlobalFullSetArtifactTypeEnum, SourceTierType } from '../types';
export declare class NewsProvider implements RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
}
//# sourceMappingURL=news.d.ts.map