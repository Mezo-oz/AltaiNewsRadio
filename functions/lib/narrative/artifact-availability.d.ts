/**
 * ARTIFACT AVAILABILITY V2 — TTL and Global Bucket Support
 *
 * Checks artifact availability with:
 * - TTL-based freshness checking
 * - Global bucket support (daily/weekly/monthly)
 * - MissingArtifact record generation with whyItMatters
 *
 * @version 2.0
 */
import { ArtifactEnvelopeType, MissingArtifactType, KnowledgeStateType, ArtifactScopeType } from './artifact-schemas';
import { RetrievalTask, MarketContext } from './information-blueprints';
import { NarrativeEventClass } from './event-classifier';
export interface ArtifactAvailabilityResultV2 {
    artifactType: string;
    scope: ArtifactScopeType;
    status: KnowledgeStateType;
    artifact?: ArtifactEnvelopeType;
    missing?: MissingArtifactType;
    retrievedAt?: string;
    asOf?: string;
    ttlDays: number | null;
    daysOld?: number;
    requiresRetrieval: boolean;
}
export interface AvailabilityCheckResultV2 {
    marketContext: MarketContext;
    eventClass: NarrativeEventClass;
    available: ArtifactAvailabilityResultV2[];
    stale: ArtifactAvailabilityResultV2[];
    missing: ArtifactAvailabilityResultV2[];
    summary: {
        total: number;
        available: number;
        stale: number;
        missing: number;
        requiresRetrieval: number;
    };
    artifacts: Record<string, ArtifactEnvelopeType>;
    missingArtifacts: MissingArtifactType[];
}
/**
 * Check availability of a single artifact
 */
export declare function checkArtifactAvailabilityV2(task: RetrievalTask, context: MarketContext): Promise<ArtifactAvailabilityResultV2>;
/**
 * Check all artifacts for an event class
 */
export declare function checkAllArtifactsV2(context: MarketContext): Promise<AvailabilityCheckResultV2>;
/**
 * Check global buckets for freshest artifact
 */
export declare function checkGlobalBuckets(artifactType: string, buckets: ('daily' | 'weekly' | 'monthly')[]): Promise<ArtifactEnvelopeType | null>;
/**
 * Get artifact from specific bucket and date
 */
export declare function getGlobalArtifact(artifactType: string, bucket: 'daily' | 'weekly' | 'monthly', date: string): Promise<ArtifactEnvelopeType | null>;
/**
 * Get latest global artifact
 */
export declare function getLatestGlobalArtifact(artifactType: string): Promise<ArtifactEnvelopeType | null>;
/**
 * Get global artifact history (for trends)
 */
export declare function getGlobalArtifactHistory(artifactType: string, bucket: 'daily' | 'weekly' | 'monthly', limit?: number): Promise<ArtifactEnvelopeType[]>;
/**
 * Format missing artifacts for narrative missingData field
 */
export declare function formatMissingDataForNarrative(missingArtifacts: MissingArtifactType[]): string[];
/**
 * Get all market artifacts (fresh + stale)
 */
export declare function getMarketArtifactsV2(region: string, marketId: string): Promise<Record<string, ArtifactEnvelopeType>>;
/**
 * Clear market artifacts (for testing)
 */
export declare function clearMarketArtifactsV2(region: string, marketId: string): Promise<void>;
/** @deprecated Use checkAllArtifactsV2 instead */
export declare const checkAllArtifacts: typeof checkAllArtifactsV2;
/** @deprecated Use getMarketArtifactsV2 instead */
export declare const getMarketArtifacts: typeof getMarketArtifactsV2;
/** @deprecated Use AvailabilityCheckResultV2 instead */
export type AvailabilityCheckResult = AvailabilityCheckResultV2;
//# sourceMappingURL=artifact-availability.d.ts.map