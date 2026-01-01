/**
 * ARTIFACT RETRIEVER V2 — Provider-Ready
 *
 * Retrieves factual artifacts using query templates and blueprints.
 * Designed with provider interface so Valyu can be plugged in later.
 *
 * ARCHITECTURE:
 * 1. Take tasks from blueprint
 * 2. Compile queries from templates
 * 3. Retrieve via provider (LLM for now, Valyu later)
 * 4. Extract structured facts into typed artifact values
 * 5. Validate with Zod
 * 6. Write to RTDB
 *
 * @version 2.0
 */
import { ArtifactEnvelopeType, MissingArtifactType, SourceTierType } from './artifact-schemas';
import { RetrievalTask, MarketContext } from './information-blueprints';
import { NarrativeEventClass } from './event-classifier';
export interface RetrievalProvider {
    name: string;
    /**
     * Execute a retrieval query
     */
    retrieve(query: string, constraints: RetrievalConstraints): Promise<RetrievalResponse>;
}
export interface RetrievalConstraints {
    maxSources: number;
    preferredTiers: SourceTierType[];
    domainAllowlist?: string[];
    domainBlocklist?: string[];
    recencyDays: number;
    extractionHints: string[];
}
export interface RetrievalResponse {
    success: boolean;
    sources: SourceDocument[];
    error?: string;
}
export interface SourceDocument {
    url?: string;
    title?: string;
    publisher?: string;
    publishedAt?: string;
    content: string;
    tier?: SourceTierType;
}
export interface TaskResult {
    task: RetrievalTask;
    success: boolean;
    artifact?: ArtifactEnvelopeType;
    missing?: MissingArtifactType;
    error?: string;
    durationMs: number;
}
export interface BatchRetrievalResultV2 {
    marketContext: MarketContext;
    eventClass: NarrativeEventClass;
    results: TaskResult[];
    summary: {
        total: number;
        successful: number;
        failed: number;
        skipped: number;
    };
    durationMs: number;
}
/**
 * LLM-based retrieval provider (default)
 * Uses Gemini to search and extract facts
 */
export declare class LLMRetrievalProvider implements RetrievalProvider {
    name: string;
    retrieve(query: string, constraints: RetrievalConstraints): Promise<RetrievalResponse>;
}
/**
 * Valyu retrieval provider (placeholder)
 * TODO: Implement when Valyu keys are available
 */
export declare class ValyuRetrievalProvider implements RetrievalProvider {
    name: string;
    retrieve(query: string, constraints: RetrievalConstraints): Promise<RetrievalResponse>;
}
/**
 * Manual data provider (for testing/seeding)
 */
export declare class ManualDataProvider implements RetrievalProvider {
    name: string;
    private data;
    setData(query: string, sources: SourceDocument[]): void;
    retrieve(query: string, constraints: RetrievalConstraints): Promise<RetrievalResponse>;
}
/**
 * Get a retrieval provider by name
 */
export declare function getProvider(name: string): RetrievalProvider;
/**
 * Execute a single retrieval task
 */
export declare function executeTask(task: RetrievalTask, context: MarketContext, providerName?: string): Promise<TaskResult>;
/**
 * Execute all retrieval tasks for an event class
 */
export declare function executeAllTasks(context: MarketContext, options?: {
    providerName?: string;
    skipCached?: boolean;
    requiredOnly?: boolean;
}): Promise<BatchRetrievalResultV2>;
/**
 * Store artifact to RTDB
 */
export declare function storeArtifactV2(artifact: ArtifactEnvelopeType, context: MarketContext): Promise<void>;
/**
 * Get cached artifact if fresh
 */
export declare function getCachedArtifact(task: RetrievalTask, context: MarketContext): Promise<ArtifactEnvelopeType | null>;
/** @deprecated Use executeAllTasks instead */
export declare const retrieveArtifacts: typeof executeAllTasks;
/** @deprecated Use MarketContext from information-blueprints */
export type RetrievalContext = import('./information-blueprints').MarketContext;
/** @deprecated Use BatchRetrievalResultV2 instead */
export type BatchRetrievalResult = BatchRetrievalResultV2;
/** @deprecated Use storeArtifactV2 instead */
export declare const storeArtifact: typeof storeArtifactV2;
/** Check if content contains forbidden language */
export declare function containsForbiddenContent(text: string): {
    forbidden: boolean;
    violations: string[];
};
//# sourceMappingURL=artifact-retriever.d.ts.map