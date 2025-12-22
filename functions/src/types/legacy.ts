/**
 * LEGACY TYPES - NOT USED IN PRODUCTION
 * 
 * This file contains:
 * 1. Old type definitions that are no longer used
 * 2. Aspirational types that were never implemented
 * 3. Deprecated interfaces kept for reference
 * 
 * ⚠️ DO NOT IMPORT THESE IN PRODUCTION CODE
 * ⚠️ DO NOT EXPOSE THESE IN PUBLIC APIs
 * 
 * These are preserved for:
 * - Historical reference
 * - Migration scripts
 * - Future implementation planning
 */

// ============================================================
// DEPRECATED: Old Assessment Proof (pre-V1)
// ============================================================

/**
 * @deprecated Use AssessmentProofV1 from assessment-proof.ts
 * 
 * This was the original proof structure in deep-assessment-v3.ts
 * before the refactor. It lacked schemaVersion and had different fields.
 * 
 * STATUS: Replaced by AssessmentProofV1
 * MIGRATION: Use migrateLegacyProof() in assessment-proof.ts
 */
export interface AssessmentProofLegacy {
  hash: string;
  method: 'sha256';
  status: 'pending';
  createdAt: number;
}

// ============================================================
// DEPRECATED: Old Canonical Assessment (anchorAssessment.ts)
// ============================================================

/**
 * @deprecated Use CanonicalAssessmentSnapshot from assessment-proof.ts
 * 
 * This was used in anchorAssessment.ts for hashing.
 * It included different fields than the new canonical snapshot.
 * 
 * STATUS: Replaced by CanonicalAssessmentSnapshot
 * MIGRATION: Hash structure changed - old proofs will not verify
 */
export interface CanonicalAssessmentLegacy {
  assessmentId: string;
  region: string;
  marketId: string;
  finalProbability: number;
  bluf: string;
  keyDrivers: string[];
  keyRisks: string[];
  sourcesUsed: string[];
  modelVersion: string;
  createdAt: number;
}

// ============================================================
// ASPIRATIONAL: Extended Proof Features
// ============================================================

/**
 * @aspirational NOT IMPLEMENTED
 * 
 * Extended proof with additional verification chains.
 * Planned but not built.
 */
export interface AssessmentProofExtended {
  // Base proof
  schemaVersion: number;
  contentHash: string;
  algorithm: string;
  
  // Multiple anchoring chains (aspirational)
  chains: {
    bitcoin?: {
      ots: string;
      verified: boolean;
      blockHeight?: number;
    };
    ethereum?: {
      txHash: string;
      verified: boolean;
      blockNumber?: number;
    };
    arweave?: {
      txId: string;
      verified: boolean;
    };
  };
  
  // Proof of computation (aspirational)
  computation?: {
    modelHash: string;
    inputHash: string;
    outputHash: string;
    executionTrace?: string;
  };
}

// ============================================================
// ASPIRATIONAL: Ensemble Assessment
// ============================================================

/**
 * @aspirational PARTIALLY IMPLEMENTED
 * 
 * Multi-model ensemble assessment.
 * Some fields exist in production, others are aspirational.
 */
export interface EnsembleAssessmentAspiratinal {
  // Implemented
  probability: number;
  confidence: string;
  timestamp: number;
  
  // Aspirational - not implemented
  modelVotes: {
    model: string;
    probability: number;
    confidence: number;
    weight: number;
  }[];
  
  consensusMethod: 'weighted_average' | 'median' | 'bayesian';
  disagreementScore: number;
  outlierModels: string[];
}

// ============================================================
// DEPRECATED: V1/V2 Assessment Structures
// ============================================================

/**
 * @deprecated V1 assessment structure
 * 
 * Original assessment format before V3 refactor.
 * Lacked audit trail and proof.
 */
export interface DeepAssessmentV1 {
  probability: number;
  confidence: 'high' | 'medium' | 'low';
  summary: string;
  reasoning: string;
  keyFactors: string[];
  generatedAt: number;
  model: string;
}

/**
 * @deprecated V2 assessment structure
 * 
 * Intermediate format with some improvements.
 * Still lacked full audit trail.
 */
export interface DeepAssessmentV2 {
  probability: number;
  confidence: 'high' | 'medium' | 'low';
  bluf: string;
  reasoning: string;
  keyDrivers: string[];
  keyRisks: string[];
  timestamp: number;
  _model: string;
  _version: string;
  // No audit trail
  // No proof
}

// ============================================================
// ASPIRATIONAL: Real-time Features
// ============================================================

/**
 * @aspirational NOT IMPLEMENTED
 * 
 * Real-time assessment updates via streaming.
 */
export interface StreamingAssessmentUpdate {
  assessmentId: string;
  updateType: 'probability_change' | 'new_evidence' | 'confidence_shift';
  delta: {
    field: string;
    oldValue: unknown;
    newValue: unknown;
  };
  trigger: {
    source: string;
    articleId?: string;
    timestamp: number;
  };
}

/**
 * @aspirational NOT IMPLEMENTED
 * 
 * WebSocket subscription for real-time updates.
 */
export interface AssessmentSubscription {
  subscriptionId: string;
  marketId: string;
  region: string;
  filters: {
    minProbabilityChange?: number;
    confidenceLevels?: string[];
    sources?: string[];
  };
  callback: (update: StreamingAssessmentUpdate) => void;
}

// ============================================================
// PRODUCTION STATUS NOTES
// ============================================================

/**
 * Type Status Summary:
 * 
 * ✅ PRODUCTION (in canonical.ts or assessment-proof.ts):
 *   - AssessmentProofV1
 *   - AssessmentProofSummary
 *   - CanonicalAssessmentSnapshot
 *   - DeepAssessmentPublicV3
 *   - ArticlePublic
 *   - AssessmentHistoryEntry
 * 
 * ⚠️ LEGACY (this file):
 *   - AssessmentProofLegacy - replaced
 *   - CanonicalAssessmentLegacy - replaced
 *   - DeepAssessmentV1 - superseded
 *   - DeepAssessmentV2 - superseded
 * 
 * 🧪 ASPIRATIONAL (this file):
 *   - AssessmentProofExtended - not built
 *   - EnsembleAssessmentAspiratinal - partially implemented
 *   - StreamingAssessmentUpdate - not built
 *   - AssessmentSubscription - not built
 */
