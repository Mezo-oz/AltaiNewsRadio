/**
 * LLMFallbackProvider - Tier D provider, last resort, guarded
 * Only used if ALL other providers fail
 * ONLY for general_context - nothing else
 * @module narrative/multi-provider-retrieval/providers/llm-fallback
 */
import type { RetrievalProvider, ProviderResult, RetrievalTask, MarketContext, GlobalFullSetArtifactTypeEnum, SourceTierType } from '../types';
export declare class LLMFallbackProvider implements RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
}
//# sourceMappingURL=llm-fallback.d.ts.map