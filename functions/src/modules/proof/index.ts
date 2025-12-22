/* ============================================================
 * PROOF / VERIFICATION MODULE
 * ============================================================
 */

// Cloud Functions
export {
  anchorAssessment,
} from './anchorAssessment';

export {
  verifyAssessmentProofs,
  verifyProofsManual,
  getProofStatus,
} from './verifyAssessmentProof';

// Internal types
export type {
  AssessmentProofV1,
} from './proof-types';
