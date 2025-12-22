"use strict";
/* ============================================================
 * PROOF / VERIFICATION MODULE
 * ============================================================
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getProofStatus = exports.verifyProofsManual = exports.verifyAssessmentProofs = exports.anchorAssessment = void 0;
// Cloud Functions
var anchorAssessment_1 = require("./anchorAssessment");
Object.defineProperty(exports, "anchorAssessment", { enumerable: true, get: function () { return anchorAssessment_1.anchorAssessment; } });
var verifyAssessmentProof_1 = require("./verifyAssessmentProof");
Object.defineProperty(exports, "verifyAssessmentProofs", { enumerable: true, get: function () { return verifyAssessmentProof_1.verifyAssessmentProofs; } });
Object.defineProperty(exports, "verifyProofsManual", { enumerable: true, get: function () { return verifyAssessmentProof_1.verifyProofsManual; } });
Object.defineProperty(exports, "getProofStatus", { enumerable: true, get: function () { return verifyAssessmentProof_1.getProofStatus; } });
//# sourceMappingURL=index.js.map