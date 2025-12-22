/**
 * ASSESSMENT PROOF - Single Source of Truth
 * 
 * This module defines the canonical types for assessment proofs.
 * All proof-related code MUST import from here.
 * 
 * DO NOT define AssessmentProof types anywhere else.
 */

// ============================================================
// SCHEMA VERSION
// ============================================================

/**
 * Current schema version for assessment proofs.
 * Increment when making breaking changes to the proof structure.
 */
export const ASSESSMENT_PROOF_SCHEMA_VERSION = 1;

// ============================================================
// CANONICAL SNAPSHOT - What gets hashed
// ============================================================

/**
 * The canonical structure that gets hashed for proof generation.
 * 
 * CRITICAL INVARIANTS:
 * 1. Keys are alphabetically ordered (for deterministic JSON)
 * 2. Arrays are sorted before hashing
 * 3. No LLM prose is included (only structured data)
 * 4. Same input MUST produce same hash forever
 */
export interface CanonicalAssessmentSnapshot {
  /** Sorted list of article IDs used in assessment */
  articleIds: string[];
  
  /** Assessment confidence level */
  confidence: 'high' | 'medium' | 'low';
  
  /** Whether confidence was degraded due to data issues */
  confidenceDegraded: boolean;
  
  /** Unix timestamp (ms) when assessment was created */
  createdAt: number;
  
  /** Reason for confidence degradation, if any */
  degradationReason: string | null;
  
  /** Market identifier */
  marketId: string;
  
  /** Model version used for assessment */
  modelVersion: string;
  
  /** Final probability (0-100) */
  probability: number;
  
  /** Region identifier */
  region: string;
}

// ============================================================
// PROOF TYPES
// ============================================================

/**
 * Proof status enum
 */
export type AssessmentProofStatus = 
  | 'pending'      // Submitted to OTS, awaiting Bitcoin confirmation
  | 'verified'     // Confirmed in Bitcoin blockchain
  | 'failed';      // OTS submission failed

/**
 * Bitcoin attestation details (after verification)
 */
export interface BitcoinAttestation {
  type: 'bitcoin';
  blockHeight: number;
  blockTime?: number;
}

/**
 * Pending attestation (before Bitcoin confirmation)
 */
export interface PendingAttestation {
  type: 'pending';
  uri: string;
}

export type Attestation = BitcoinAttestation | PendingAttestation;

/**
 * AssessmentProofV1 - The complete proof record
 * 
 * This is stored at:
 * - `assessment_proofs/{assessmentId}` (Firebase RTDB)
 * - Optionally backed up to Cloud Storage as .ots file
 */
export interface AssessmentProofV1 {
  /** Schema version for forward compatibility */
  schemaVersion: 1;
  
  /** What this proof attests to (for human clarity) */
  proofScope: 'assessment_snapshot_v1';
  
  /** Unique assessment identifier (format: {region}_{marketId}) */
  assessmentId: string;
  
  /** Hash algorithm used */
  algorithm: 'SHA256';
  
  /** SHA-256 hash of the canonical JSON snapshot */
  contentHash: string;
  
  /** The canonical JSON that was hashed (for verification reproducibility) */
  canonicalJson: string;
  
  /** OpenTimestamps proof (hex-encoded .ots file content) */
  ots: string | null;
  
  /** Unix timestamp (ms) when proof was created */
  anchoredAt: number;
  
  /** Current verification status */
  status: AssessmentProofStatus;
  
  /** Unix timestamp (ms) when Bitcoin verification completed */
  verifiedAt: number | null;
  
  /** Bitcoin block height where proof was confirmed */
  bitcoinBlockHeight: number | null;
  
  /** Bitcoin block timestamp */
  bitcoinBlockTime: number | null;
  
  /** Attestation chain from OTS */
  attestations: Attestation[] | null;
  
  /** Region (denormalized for querying) */
  region: string;
  
  /** Market ID (denormalized for querying) */
  marketId: string;
}

/**
 * Lightweight proof summary stored in the assessment itself
 * 
 * This is embedded in the assessment at:
 * - `polymarketMarkets/{region}/{marketId}/deepAssessment/assessmentProof`
 */
export interface AssessmentProofSummary {
  /** Schema version */
  schemaVersion: 1;
  
  /** SHA-256 hash (same as AssessmentProofV1.contentHash) */
  hash: string;
  
  /** Hash algorithm used */
  algorithm: 'SHA256';
  
  /** Current status */
  status: AssessmentProofStatus;
  
  /** When proof was created */
  createdAt: number;
  
  /** Assessment ID for cross-reference to full proof */
  assessmentId: string;
}

// ============================================================
// TYPE GUARDS
// ============================================================

export function isAssessmentProofV1(obj: unknown): obj is AssessmentProofV1 {
  if (typeof obj !== 'object' || obj === null) return false;
  const proof = obj as Record<string, unknown>;
  return (
    proof.schemaVersion === 1 &&
    proof.proofScope === 'assessment_snapshot_v1' &&
    proof.algorithm === 'SHA256' &&
    typeof proof.contentHash === 'string' &&
    typeof proof.assessmentId === 'string'
  );
}

export function isBitcoinAttestation(att: Attestation): att is BitcoinAttestation {
  return att.type === 'bitcoin';
}

// ============================================================
// FACTORY FUNCTIONS
// ============================================================

/**
 * Create a new pending proof (before OTS submission)
 */
export function createPendingProof(params: {
  assessmentId: string;
  contentHash: string;
  canonicalJson: string;
  region: string;
  marketId: string;
}): AssessmentProofV1 {
  return {
    schemaVersion: 1,
    proofScope: 'assessment_snapshot_v1',
    assessmentId: params.assessmentId,
    algorithm: 'SHA256',
    contentHash: params.contentHash,
    canonicalJson: params.canonicalJson,
    ots: null,
    anchoredAt: Date.now(),
    status: 'pending',
    verifiedAt: null,
    bitcoinBlockHeight: null,
    bitcoinBlockTime: null,
    attestations: null,
    region: params.region,
    marketId: params.marketId,
  };
}

/**
 * Create proof summary for embedding in assessment
 */
export function createProofSummary(params: {
  assessmentId: string;
  contentHash: string;
  createdAt: number;
}): AssessmentProofSummary {
  return {
    schemaVersion: 1,
    hash: params.contentHash,
    algorithm: 'SHA256',
    status: 'pending',
    createdAt: params.createdAt,
    assessmentId: params.assessmentId,
  };
}

// ============================================================
// LEGACY COMPATIBILITY
// ============================================================

/**
 * @deprecated Use AssessmentProofV1 instead
 * Maps old proof format to new format for migration
 */
export function migrateLegacyProof(legacy: {
  algorithm?: string;
  contentHash: string;
  ots?: string;
  canonicalJson?: string;
  anchoredAt?: number;
  verified?: boolean;
  verifiedAt?: number;
  bitcoinBlockHeight?: number;
  bitcoinBlockTime?: number;
  attestations?: unknown[];
  assessmentId: string;
  region?: string;
  marketId?: string;
}): AssessmentProofV1 {
  return {
    schemaVersion: 1,
    proofScope: 'assessment_snapshot_v1',
    assessmentId: legacy.assessmentId,
    algorithm: 'SHA256',
    contentHash: legacy.contentHash,
    canonicalJson: legacy.canonicalJson || '',
    ots: legacy.ots || null,
    anchoredAt: legacy.anchoredAt || Date.now(),
    status: legacy.verified ? 'verified' : 'pending',
    verifiedAt: legacy.verifiedAt || null,
    bitcoinBlockHeight: legacy.bitcoinBlockHeight || null,
    bitcoinBlockTime: legacy.bitcoinBlockTime || null,
    attestations: (legacy.attestations as Attestation[]) || null,
    region: legacy.region || '',
    marketId: legacy.marketId || '',
  };
}
