"use strict";
/**
 * CANONICAL TYPES - Public API Contracts
 *
 * These types represent the ACTUAL data structures stored in Firebase
 * and exposed via public APIs. They are stable, versioned, and boring.
 *
 * DO NOT add aspirational fields here.
 * DO NOT change these without incrementing schemaVersion.
 *
 * For internal/experimental types, use legacy.ts.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SCHEMA_VERSIONS = void 0;
// ============================================================
// SCHEMA VERSIONS
// ============================================================
/**
 * Current schema versions for all public types.
 * Increment when making breaking changes.
 */
exports.SCHEMA_VERSIONS = {
    article: 1,
    deepAssessment: 3,
    assessmentHistory: 1,
    assessmentProof: 1,
};
// ============================================================
// MAPPING NOTES
// ============================================================
/**
 * Internal → Public field mapping:
 *
 * DeepAssessmentResult → DeepAssessmentPublicV3:
 *   - _polymarketProb: EXCLUDED (internal)
 *   - _delta: EXCLUDED (internal)
 *   - _model: EXCLUDED (internal)
 *   - _version: EXCLUDED (internal)
 *   - _audit: EXCLUDED (internal)
 *   - All other fields: INCLUDED
 *
 * AssessmentProofV1 → AssessmentProofFullPublic:
 *   - canonicalJson: EXCLUDED (internal, could leak structure)
 *   - ots: EXCLUDED (internal, binary data)
 *   - attestations: EXCLUDED (internal implementation detail)
 *   - All other fields: INCLUDED
 *
 * AssessmentProofSummary → AssessmentProofPublic:
 *   - Direct 1:1 mapping (same fields)
 */
//# sourceMappingURL=canonical.js.map