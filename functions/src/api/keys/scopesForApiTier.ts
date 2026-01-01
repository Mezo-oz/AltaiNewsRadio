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
export function scopesForApiTier(tier: string): ApiKeyScopes {
  switch (tier) {
    case 'api_basic':
      return {
        markets: true,
        readiness: true,
      };

    case 'api_pro':
      return {
        markets: true,
        readiness: true,
        regionReadiness: true,
      };

    case 'api_enterprise':
      return {
        markets: true,
        readiness: true,
        regionReadiness: true,
        assessments: true,
      };

    case 'api_internal':
      // Internal/admin tier - full access
      return {
        markets: true,
        readiness: true,
        regionReadiness: true,
        assessments: true,
      };

    default:
      // Unknown tier - minimal scopes
      return {
        markets: true,
      };
  }
}
