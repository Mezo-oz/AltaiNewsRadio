/* ============================================================
 * ASSESSMENT MODULE (V3)
 * ============================================================
 */

// Cloud Functions
export {
  getDeepAssessmentV3,
  batchDeepAssessV3,
  auditAssessment,
} from './deep-assessment-v3';

// Internal helpers (NOT exported from root index)
export {
  computeAssessmentHash,
} from './assessment-hash';

export {
  createProofSummary,
  AssessmentProofSummary,
} from './assessment-proof';
