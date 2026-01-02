"use strict";
/**
 * ARTIFACT SCHEMAS - VALIDATORS
 *
 * Validation and utility functions for artifacts.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateArtifactV2 = validateArtifactV2;
exports.isArtifactStaleV2 = isArtifactStaleV2;
exports.getArtifactKey = getArtifactKey;
exports.createBlankEnvelope = createBlankEnvelope;
const envelope_1 = require("./envelope");
const registry_1 = require("./registry");
// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION HELPERS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Validate artifact against schema
 */
function validateArtifactV2(artifactType, data) {
    const schema = registry_1.ARTIFACT_SCHEMAS_V2[artifactType];
    if (!schema) {
        // Fall back to envelope validation
        const result = envelope_1.ArtifactEnvelope.safeParse(data);
        return result.success
            ? { valid: true }
            : { valid: false, errors: result.error.issues.map(e => `${e.path.join('.')}: ${e.message}`) };
    }
    const result = schema.safeParse(data);
    return result.success
        ? { valid: true }
        : { valid: false, errors: result.error.issues.map(e => `${e.path.join('.')}: ${e.message}`) };
}
/**
 * Check if artifact is stale based on TTL
 */
function isArtifactStaleV2(asOf, ttlDays) {
    if (ttlDays === null)
        return false;
    const asOfDate = new Date(asOf);
    const now = new Date();
    const daysDiff = (now.getTime() - asOfDate.getTime()) / (1000 * 60 * 60 * 24);
    return daysDiff > ttlDays;
}
/**
 * Create artifact key for RTDB storage
 */
function getArtifactKey(artifactType, scope, region, marketId, bucket, date) {
    if (scope === 'global') {
        if (bucket && date) {
            return `narratives/artifacts/global/${artifactType}/${bucket}/${date}`;
        }
        return `narratives/artifacts/global/${artifactType}`;
    }
    if (scope === 'region' && region) {
        return `narratives/artifacts/${region}/${artifactType}`;
    }
    if (scope === 'market' && region && marketId) {
        return `narratives/artifacts/${region}/${marketId}/${artifactType}`;
    }
    throw new Error(`Invalid artifact key params: scope=${scope}, region=${region}, marketId=${marketId}`);
}
/**
 * Create blank artifact envelope
 * CRITICAL: Does NOT assign region/marketId to avoid undefined values
 */
function createBlankEnvelope(artifactType, scope, ttlDays, options = {}) {
    const now = new Date().toISOString();
    // Build envelope WITHOUT undefined values
    const envelope = {
        artifactType,
        scope,
        asOf: now,
        retrievedAt: now,
        ttlDays,
        source: {
            provider: options.provider || 'other',
            tier: options.tier || 'C'
        },
        extraction: {
            method: 'llm_extract'
        },
        value: {}
    };
    // CRITICAL: Only add region/marketId if they have values AND scope requires it
    if (scope !== 'global' && options.region) {
        envelope.region = options.region;
    }
    if (scope === 'market' && options.marketId) {
        envelope.marketId = options.marketId;
    }
    return envelope;
}
//# sourceMappingURL=validators.js.map