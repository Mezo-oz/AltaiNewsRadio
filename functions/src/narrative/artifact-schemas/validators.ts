/**
 * ARTIFACT SCHEMAS - VALIDATORS
 * 
 * Validation and utility functions for artifacts.
 */

import { ArtifactEnvelope, ArtifactEnvelopeType } from './envelope';
import { ArtifactScopeType, SourceProviderType, SourceTierType } from './enums';
import { GlobalFullSetArtifactTypeEnum, ARTIFACT_SCHEMAS_V2 } from './registry';

// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Validate artifact against schema
 */
export function validateArtifactV2(
  artifactType: string,
  data: unknown
): { valid: boolean; errors?: string[] } {
  const schema = ARTIFACT_SCHEMAS_V2[artifactType as GlobalFullSetArtifactTypeEnum];
  
  if (!schema) {
    // Fall back to envelope validation
    const result = ArtifactEnvelope.safeParse(data);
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
export function isArtifactStaleV2(
  asOf: string,
  ttlDays: number | null
): boolean {
  if (ttlDays === null) return false;
  
  const asOfDate = new Date(asOf);
  const now = new Date();
  const daysDiff = (now.getTime() - asOfDate.getTime()) / (1000 * 60 * 60 * 24);
  
  return daysDiff > ttlDays;
}

/**
 * Create artifact key for RTDB storage
 */
export function getArtifactKey(
  artifactType: string,
  scope: ArtifactScopeType,
  region?: string,
  marketId?: string,
  bucket?: string,
  date?: string
): string {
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
export function createBlankEnvelope(
  artifactType: string,
  scope: ArtifactScopeType,
  ttlDays: number | null,
  options: {
    region?: string;
    marketId?: string;
    provider?: SourceProviderType;
    tier?: SourceTierType;
  } = {}
): ArtifactEnvelopeType {
  const now = new Date().toISOString();
  
  // Build envelope WITHOUT undefined values
  const envelope: Record<string, unknown> = {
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
  
  return envelope as ArtifactEnvelopeType;
}

// ═══════════════════════════════════════════════════════════════════════════════
// BACKWARD-COMPATIBLE ALIASES
// ═══════════════════════════════════════════════════════════════════════════════

/** @deprecated Use ArtifactEnvelopeType instead */
export type BaseArtifactType = ArtifactEnvelopeType;
