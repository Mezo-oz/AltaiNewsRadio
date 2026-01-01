/**
 * MULTI-PROVIDER ARTIFACT RETRIEVAL (CORRECTED)
 *
 * Routes retrieval tasks to the correct provider per artifact type.
 * Provider selection is DETERMINISTIC and CODE-DEFINED — never LLM-driven.
 *
 * PROVIDER CLASSES (6 total):
 * - DirectDataProvider (Tier A): Oil, gas, FX, commodities, shipping
 * - GovernmentFeedProvider (Tier A): Sanctions, trade data, economic indicators
 * - ISWProvider (Tier A): Authoritative battlefield analysis
 * - HumanitarianProvider (Tier A): UNHCR, IOM, OCHA data
 * - ExaProvider (Tier B): Semantic search for precedents, treaties
 * - NewsProvider (Tier B): Reuters, AP, FT for rhetoric, events
 * - ValyuProvider (Tier C): Optional, context-only, never quantitative
 *
 * NO GENERIC WEB SEARCH FALLBACK (NO BING).
 * If all providers fail → artifact = UNRETRIEVABLE → surfaced in missingData.
 *
 * @version 2.0
 */
import { ArtifactEnvelopeType, MissingArtifactType, SourceTierType, GlobalFullSetArtifactTypeEnum } from './artifact-schemas';
import { RetrievalTask, MarketContext } from './information-blueprints';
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
/**
 * HARD RULES:
 * 1. No generic web search fallback (NO BING)
 * 2. Valyu only for context artifacts, never quantitative
 * 3. NewsProvider never overrides Tier A sources
 * 4. If all providers fail → UNRETRIEVABLE, surfaced in missingData
 * 5. Tier A success → stop (never try Tier B)
 */
export declare const PROVIDER_MAP: ProviderRoutingMap;
/**
 * Valyu may ONLY be used for narrative-supporting context artifacts.
 * It may NEVER be used for quantitative or authoritative facts.
 */
export declare const VALYU_ALLOWED_ARTIFACTS: GlobalFullSetArtifactTypeEnum[];
export declare const VALYU_FORBIDDEN_ARTIFACTS: GlobalFullSetArtifactTypeEnum[];
export declare class DirectDataProvider implements RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    private readonly DATA_SOURCES;
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
    private fetchFromSource;
}
export declare class GovernmentFeedProvider implements RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
}
export declare class ISWProvider implements RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
}
export declare class HumanitarianProvider implements RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
}
export declare class ExaProvider implements RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
    private extractArtifact;
}
export declare class NewsProvider implements RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
}
/**
 * Check if Valyu is enabled - single resolver function
 * Checks in order:
 * 1. Firebase config flag (if set)
 * 2. Environment variable
 * 3. API key presence
 * Defaults to false if ambiguous
 */
export declare function isValyuEnabled(): boolean;
/**
 * Log Valyu usage separately for cost tracking
 */
export declare function logValyuUsage(context: MarketContext, artifactType: string, success: boolean, durationMs: number): Promise<void>;
export declare class ValyuProvider implements RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
}
/**
 * LLMFallbackProvider - Only used if ALL other providers fail
 *
 * HARD RULES:
 * 1. Never for quantitative data (prices, FX, etc.)
 * 2. Never for authoritative data (sanctions, battlefield)
 * 3. Only for general_context as absolute last resort
 * 4. Must be clearly marked as LLM-sourced
 * 5. Output must be labeled "contextual background"
 * 6. Cannot contain event-specific factual claims unless sourced by URL
 */
export declare class LLMFallbackProvider implements RetrievalProvider {
    name: string;
    tier: SourceTierType;
    supports: GlobalFullSetArtifactTypeEnum[];
    isAvailable(): boolean;
    retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult>;
}
export declare const PROVIDERS: Record<string, RetrievalProvider>;
export interface RouterResult {
    success: boolean;
    artifact?: ArtifactEnvelopeType;
    missing?: MissingArtifactType;
    providersAttempted: string[];
    providerUsed?: string;
    errors: string[];
    durationMs: number;
}
export declare function routeToProvider(task: RetrievalTask, context: MarketContext): Promise<RouterResult>;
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
export declare function executeAllTasksWithRouting(context: MarketContext, options?: {
    skipCached?: boolean;
    requiredOnly?: boolean;
}): Promise<BatchRouterResult>;
export declare function storeArtifact(artifact: ArtifactEnvelopeType, context: MarketContext): Promise<void>;
export declare function getCachedArtifact(task: RetrievalTask, context: MarketContext): Promise<ArtifactEnvelopeType | null>;
//# sourceMappingURL=multi-provider-retrieval.d.ts.map