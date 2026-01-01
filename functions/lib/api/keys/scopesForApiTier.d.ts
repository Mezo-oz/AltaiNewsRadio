/**
 * API Key Scopes by Tier
 *
 * Maps API subscription tiers to their allowed scopes.
 * v1 implementation - expand as needed.
 */
export interface ApiKeyScopes {
    markets?: boolean;
    readiness?: boolean;
    regionReadiness?: boolean;
    assessments?: boolean;
}
/**
 * Get scopes for an API tier
 */
export declare function scopesForApiTier(tier: string): ApiKeyScopes;
//# sourceMappingURL=scopesForApiTier.d.ts.map