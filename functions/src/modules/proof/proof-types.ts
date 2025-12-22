/**
 * PROOF TYPES - Re-exports from canonical source
 * 
 * This file exists for import convenience in the proof/ module.
 * All types are defined in modules/assessment/assessment-proof.ts
 * 
 * DO NOT define new types here.
 */

export {
  // Schema version
  ASSESSMENT_PROOF_SCHEMA_VERSION,
  
  // Core types
  AssessmentProofV1,
  AssessmentProofSummary,
  AssessmentProofStatus,
  CanonicalAssessmentSnapshot,
  
  // Attestation types
  Attestation,
  BitcoinAttestation,
  PendingAttestation,
  
  // Type guards
  isAssessmentProofV1,
  isBitcoinAttestation,
  
  // Factory functions
  createPendingProof,
  createProofSummary,
  
  // Migration
  migrateLegacyProof,
} from '../assessment/assessment-proof';
