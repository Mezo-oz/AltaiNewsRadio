"use strict";
/**
 * API Key Scopes by Tier
 *
 * Maps API subscription tiers to their allowed scopes.
 * v1 implementation - expand as needed.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.scopesForApiTier = scopesForApiTier;
/**
 * Get scopes for an API tier
 */
function scopesForApiTier(tier) {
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
//# sourceMappingURL=scopesForApiTier.js.map