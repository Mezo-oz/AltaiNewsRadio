/**
 * ARTIFACT SCHEMAS - VALIDATORS
 *
 * Validation and utility functions for artifacts.
 */
import { ArtifactEnvelopeType } from './envelope';
import { ArtifactScopeType, SourceProviderType, SourceTierType } from './enums';
/**
 * Validate artifact against schema
 */
export declare function validateArtifactV2(artifactType: string, data: unknown): {
    valid: boolean;
    errors?: string[];
};
/**
 * Check if artifact is stale based on TTL
 */
export declare function isArtifactStaleV2(asOf: string, ttlDays: number | null): boolean;
/**
 * Create artifact key for RTDB storage
 */
export declare function getArtifactKey(artifactType: string, scope: ArtifactScopeType, region?: string, marketId?: string, bucket?: string, date?: string): string;
/**
 * Create blank artifact envelope
 * CRITICAL: Does NOT assign region/marketId to avoid undefined values
 */
export declare function createBlankEnvelope(artifactType: string, scope: ArtifactScopeType, ttlDays: number | null, options?: {
    region?: string;
    marketId?: string;
    provider?: SourceProviderType;
    tier?: SourceTierType;
}): ArtifactEnvelopeType;
/** @deprecated Use ArtifactEnvelopeType instead */
export type BaseArtifactType = ArtifactEnvelopeType;
//# sourceMappingURL=validators.d.ts.map