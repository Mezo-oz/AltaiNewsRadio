/**
 * ASSESSMENT HASH - Deterministic Hash Computation
 * 
 * This module is the ONLY place where assessment hashes are computed.
 * 
 * CRITICAL INVARIANTS:
 * 1. Same input → same hash FOREVER
 * 2. Keys are alphabetically sorted
 * 3. Arrays are sorted before inclusion
 * 4. No LLM prose included in hash (only structured data)
 * 5. Used by both proof creation AND verification
 * 
 * DO NOT compute assessment hashes anywhere else.
 */

import * as crypto from 'crypto';
import { CanonicalAssessmentSnapshot } from './assessment-proof';

// ============================================================
// CANONICAL JSON SERIALIZATION
// ============================================================

/**
 * Produce deterministic JSON string with sorted keys.
 * 
 * This ensures that:
 * - {a: 1, b: 2} and {b: 2, a: 1} produce identical strings
 * - Output is stable across Node.js versions
 */
export function canonicalStringify(obj: CanonicalAssessmentSnapshot): string {
  // Keys are already alphabetically ordered in the interface,
  // but we enforce it here for safety
  const orderedKeys = Object.keys(obj).sort() as (keyof CanonicalAssessmentSnapshot)[];
  
  const ordered: Record<string, unknown> = {};
  for (const key of orderedKeys) {
    ordered[key] = obj[key];
  }
  
  return JSON.stringify(ordered);
}

// ============================================================
// SNAPSHOT BUILDER
// ============================================================

/**
 * Input parameters for building a canonical snapshot.
 * 
 * This is what callers provide - we normalize it into
 * a CanonicalAssessmentSnapshot.
 */
export interface SnapshotInput {
  /** Market identifier */
  marketId: string;
  
  /** Region identifier */
  region: string;
  
  /** Final probability (0-100) */
  probability: number;
  
  /** Confidence level */
  confidence: 'high' | 'medium' | 'low';
  
  /** Whether confidence was degraded */
  confidenceDegraded: boolean;
  
  /** Degradation reason (optional) */
  degradationReason?: string;
  
  /** Articles used in assessment (must have .id property) */
  articlesUsed: Array<{ id: string; [key: string]: unknown }>;
  
  /** Model version string */
  modelVersion: string;
  
  /** Creation timestamp (Unix ms) */
  createdAt: number;
}

/**
 * Build a canonical assessment snapshot from input parameters.
 * 
 * This normalizes the input into a deterministic structure:
 * - Article IDs are extracted and sorted
 * - Keys are alphabetically ordered
 * - Nulls are used instead of undefined
 * 
 * @param input - The assessment data to snapshot
 * @returns A canonical snapshot ready for hashing
 */
export function buildCanonicalAssessmentSnapshot(
  input: SnapshotInput
): CanonicalAssessmentSnapshot {
  // Extract and sort article IDs
  const articleIds = input.articlesUsed
    .map(a => a.id)
    .filter(id => typeof id === 'string' && id.length > 0)
    .sort();
  
  // Build snapshot with alphabetically ordered keys
  // (interface already orders them, but we're explicit)
  const snapshot: CanonicalAssessmentSnapshot = {
    articleIds,
    confidence: input.confidence,
    confidenceDegraded: input.confidenceDegraded,
    createdAt: input.createdAt,
    degradationReason: input.degradationReason || null,
    marketId: input.marketId,
    modelVersion: input.modelVersion,
    probability: input.probability,
    region: input.region,
  };
  
  return snapshot;
}

// ============================================================
// HASH COMPUTATION
// ============================================================

/**
 * Result of hash computation.
 */
export interface HashResult {
  /** SHA-256 hash (64 character hex string) */
  hash: string;
  
  /** The canonical JSON that was hashed */
  canonicalJson: string;
  
  /** The snapshot that was serialized */
  snapshot: CanonicalAssessmentSnapshot;
}

/**
 * Compute the deterministic hash of an assessment.
 * 
 * This is the ONLY function that should compute assessment hashes.
 * 
 * @param input - Assessment data to hash
 * @returns Hash result with hash, canonical JSON, and snapshot
 */
export function computeAssessmentHash(input: SnapshotInput): HashResult {
  // Build canonical snapshot
  const snapshot = buildCanonicalAssessmentSnapshot(input);
  
  // Serialize to deterministic JSON
  const canonicalJson = canonicalStringify(snapshot);
  
  // Compute SHA-256 hash
  const hash = crypto
    .createHash('sha256')
    .update(canonicalJson)
    .digest('hex');
  
  return {
    hash,
    canonicalJson,
    snapshot,
  };
}

// ============================================================
// VERIFICATION
// ============================================================

/**
 * Verify that a hash matches the expected content.
 * 
 * Used during proof verification to ensure the stored
 * canonical JSON produces the claimed hash.
 * 
 * @param canonicalJson - The stored canonical JSON
 * @param expectedHash - The hash to verify against
 * @returns true if hash matches
 */
export function verifyHash(canonicalJson: string, expectedHash: string): boolean {
  const actualHash = crypto
    .createHash('sha256')
    .update(canonicalJson)
    .digest('hex');
  
  return actualHash === expectedHash;
}

/**
 * Recompute hash from stored canonical JSON.
 * 
 * Useful for verification and debugging.
 * 
 * @param canonicalJson - The stored canonical JSON
 * @returns SHA-256 hash
 */
export function recomputeHash(canonicalJson: string): string {
  return crypto
    .createHash('sha256')
    .update(canonicalJson)
    .digest('hex');
}

// ============================================================
// MIGRATION HELPERS
// ============================================================

/**
 * Build snapshot from legacy assessment format (V2/old V3).
 * 
 * Used for migrating old assessments to new proof format.
 * 
 * @param assessment - Legacy assessment object
 * @param assessmentId - The assessment ID (format: region_marketId)
 * @returns SnapshotInput ready for hashing
 */
export function buildSnapshotFromLegacyAssessment(
  assessment: {
    probability?: number;
    confidence?: string;
    _version?: string;
    _model?: string;
    timestamp?: number;
    createdAt?: number;
    _audit?: {
      articlesUsed?: Array<{ id: string }>;
    };
    sourcesUsed?: string[];
  },
  assessmentId: string
): SnapshotInput {
  // Parse region and marketId from assessmentId
  const [region, ...marketIdParts] = assessmentId.split('_');
  const marketId = marketIdParts.join('_');
  
  // Extract article IDs from audit or convert sourcesUsed
  let articlesUsed: Array<{ id: string }> = [];
  if (assessment._audit?.articlesUsed) {
    articlesUsed = assessment._audit.articlesUsed;
  } else if (assessment.sourcesUsed) {
    // Legacy: sourcesUsed are URLs, create synthetic IDs
    articlesUsed = assessment.sourcesUsed.map(url => ({
      id: `legacy_${crypto.createHash('md5').update(url).digest('hex').substring(0, 8)}`
    }));
  }
  
  return {
    marketId,
    region,
    probability: Number(assessment.probability) || 0,
    confidence: (assessment.confidence as 'high' | 'medium' | 'low') || 'low',
    confidenceDegraded: false,
    degradationReason: undefined,
    articlesUsed,
    modelVersion: assessment._version || assessment._model || 'legacy',
    createdAt: assessment.timestamp || assessment.createdAt || Date.now(),
  };
}
