"use strict";
/**
 * PROOF TYPES - Re-exports from canonical source
 *
 * This file exists for import convenience in the proof/ module.
 * All types are defined in modules/assessment/assessment-proof.ts
 *
 * DO NOT define new types here.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.migrateLegacyProof = exports.createProofSummary = exports.createPendingProof = exports.isBitcoinAttestation = exports.isAssessmentProofV1 = exports.ASSESSMENT_PROOF_SCHEMA_VERSION = void 0;
var assessment_proof_1 = require("../assessment/assessment-proof");
// Schema version
Object.defineProperty(exports, "ASSESSMENT_PROOF_SCHEMA_VERSION", { enumerable: true, get: function () { return assessment_proof_1.ASSESSMENT_PROOF_SCHEMA_VERSION; } });
// Type guards
Object.defineProperty(exports, "isAssessmentProofV1", { enumerable: true, get: function () { return assessment_proof_1.isAssessmentProofV1; } });
Object.defineProperty(exports, "isBitcoinAttestation", { enumerable: true, get: function () { return assessment_proof_1.isBitcoinAttestation; } });
// Factory functions
Object.defineProperty(exports, "createPendingProof", { enumerable: true, get: function () { return assessment_proof_1.createPendingProof; } });
Object.defineProperty(exports, "createProofSummary", { enumerable: true, get: function () { return assessment_proof_1.createProofSummary; } });
// Migration
Object.defineProperty(exports, "migrateLegacyProof", { enumerable: true, get: function () { return assessment_proof_1.migrateLegacyProof; } });
//# sourceMappingURL=proof-types.js.map