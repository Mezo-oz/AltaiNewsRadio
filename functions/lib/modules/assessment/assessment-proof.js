"use strict";
/**
 * ASSESSMENT PROOF - Single Source of Truth
 *
 * This module defines the canonical types for assessment proofs.
 * All proof-related code MUST import from here.
 *
 * DO NOT define AssessmentProof types anywhere else.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ASSESSMENT_PROOF_SCHEMA_VERSION = void 0;
exports.isAssessmentProofV1 = isAssessmentProofV1;
exports.isBitcoinAttestation = isBitcoinAttestation;
exports.createPendingProof = createPendingProof;
exports.createProofSummary = createProofSummary;
exports.migrateLegacyProof = migrateLegacyProof;
// ============================================================
// SCHEMA VERSION
// ============================================================
/**
 * Current schema version for assessment proofs.
 * Increment when making breaking changes to the proof structure.
 */
exports.ASSESSMENT_PROOF_SCHEMA_VERSION = 1;
// ============================================================
// TYPE GUARDS
// ============================================================
function isAssessmentProofV1(obj) {
    if (typeof obj !== 'object' || obj === null)
        return false;
    const proof = obj;
    return (proof.schemaVersion === 1 &&
        proof.proofScope === 'assessment_snapshot_v1' &&
        proof.algorithm === 'SHA256' &&
        typeof proof.contentHash === 'string' &&
        typeof proof.assessmentId === 'string');
}
function isBitcoinAttestation(att) {
    return att.type === 'bitcoin';
}
// ============================================================
// FACTORY FUNCTIONS
// ============================================================
/**
 * Create a new pending proof (before OTS submission)
 */
function createPendingProof(params) {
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
function createProofSummary(params) {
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
function migrateLegacyProof(legacy) {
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
        attestations: legacy.attestations || null,
        region: legacy.region || '',
        marketId: legacy.marketId || '',
    };
}
//# sourceMappingURL=assessment-proof.js.map