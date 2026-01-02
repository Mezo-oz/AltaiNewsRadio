/**
 * HumanitarianProvider - Tier A provider for UN humanitarian data
 * Sources: UNHCR, IOM, OCHA
 * @module narrative/multi-provider-retrieval/providers/humanitarian
 */
import type { RetrievalProvider, ProviderResult, RetrievalTask, MarketContext, GlobalFullSetArtifactTypeEnum, SourceTierType } from '../types';
export declare class HumanitarianProvider implements RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
}
//# sourceMappingURL=humanitarian.d.ts.map