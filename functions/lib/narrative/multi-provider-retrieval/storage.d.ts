/**
 * Artifact storage and logging utilities
 * @module narrative/multi-provider-retrieval/storage
 */
import type { ArtifactEnvelopeType, RetrievalTask, MarketContext, ProviderResult } from './types';
export declare function storeArtifact(artifact: ArtifactEnvelopeType, context: MarketContext): Promise<void>;
export declare function getCachedArtifact(task: RetrievalTask, context: MarketContext): Promise<ArtifactEnvelopeType | null>;
export declare function logProviderAttempt(context: MarketContext, task: RetrievalTask, providerName: string, result: ProviderResult): Promise<void>;
//# sourceMappingURL=storage.d.ts.map