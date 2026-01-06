"use strict";
/**
 * PHASE 2.4 - WORLD MODEL PROPOSAL GENERATION FROM SYNTHETIC OSINT
 *
 * Isolated module for generating world model proposals from synthetic structural OSINT.
 *
 * ⚠️ MODULE ISOLATION GUARANTEES:
 * - NO imports from assessments modules
 * - NO imports from markets modules
 * - NO imports from promotion modules
 * - NO imports from Polymarket modules
 * - NO world model mutation
 * - NO auto-apply logic
 *
 * This module is a DRY-RUN change system only.
 * Proposals are stored but NEVER applied.
 *
 * @version 2.4.0
 * @phase 2.4
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.runGateTests = exports.runTestInjection = exports.createKeywordTestPackets = exports.createTestPacket = exports.listPhase24Proposals = exports.getPhase24Proposal = exports.writePhase24Proposal = exports.validatePacket = exports.generateProposalId = exports.generateWorldModelProposalFromOsint = exports.detectRoleType = exports.getMatchedKeyword = exports.containsStructuralKeyword = exports.STRUCTURAL_KEYWORDS = exports.PHASE_24_VERSION = exports.PHASE_24_STORAGE_PATH = void 0;
// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════
var types_1 = require("./types");
// Constants
Object.defineProperty(exports, "PHASE_24_STORAGE_PATH", { enumerable: true, get: function () { return types_1.PHASE_24_STORAGE_PATH; } });
Object.defineProperty(exports, "PHASE_24_VERSION", { enumerable: true, get: function () { return types_1.PHASE_24_VERSION; } });
// ═══════════════════════════════════════════════════════════════════════════════
// STRUCTURAL KEYWORDS
// ═══════════════════════════════════════════════════════════════════════════════
var structural_keywords_1 = require("./structural-keywords");
Object.defineProperty(exports, "STRUCTURAL_KEYWORDS", { enumerable: true, get: function () { return structural_keywords_1.STRUCTURAL_KEYWORDS; } });
Object.defineProperty(exports, "containsStructuralKeyword", { enumerable: true, get: function () { return structural_keywords_1.containsStructuralKeyword; } });
Object.defineProperty(exports, "getMatchedKeyword", { enumerable: true, get: function () { return structural_keywords_1.getMatchedKeyword; } });
Object.defineProperty(exports, "detectRoleType", { enumerable: true, get: function () { return structural_keywords_1.detectRoleType; } });
// ═══════════════════════════════════════════════════════════════════════════════
// PROPOSAL GENERATOR
// ═══════════════════════════════════════════════════════════════════════════════
var osint_proposal_generator_1 = require("./osint-proposal-generator");
Object.defineProperty(exports, "generateWorldModelProposalFromOsint", { enumerable: true, get: function () { return osint_proposal_generator_1.generateWorldModelProposalFromOsint; } });
Object.defineProperty(exports, "generateProposalId", { enumerable: true, get: function () { return osint_proposal_generator_1.generateProposalId; } });
Object.defineProperty(exports, "validatePacket", { enumerable: true, get: function () { return osint_proposal_generator_1.validatePacket; } });
// ═══════════════════════════════════════════════════════════════════════════════
// PROPOSAL WRITER
// ═══════════════════════════════════════════════════════════════════════════════
var osint_proposal_writer_1 = require("./osint-proposal-writer");
Object.defineProperty(exports, "writePhase24Proposal", { enumerable: true, get: function () { return osint_proposal_writer_1.writePhase24Proposal; } });
Object.defineProperty(exports, "getPhase24Proposal", { enumerable: true, get: function () { return osint_proposal_writer_1.getPhase24Proposal; } });
Object.defineProperty(exports, "listPhase24Proposals", { enumerable: true, get: function () { return osint_proposal_writer_1.listPhase24Proposals; } });
// ═══════════════════════════════════════════════════════════════════════════════
// TEST INJECTION
// ═══════════════════════════════════════════════════════════════════════════════
var test_injection_1 = require("./test-injection");
Object.defineProperty(exports, "createTestPacket", { enumerable: true, get: function () { return test_injection_1.createTestPacket; } });
Object.defineProperty(exports, "createKeywordTestPackets", { enumerable: true, get: function () { return test_injection_1.createKeywordTestPackets; } });
Object.defineProperty(exports, "runTestInjection", { enumerable: true, get: function () { return test_injection_1.runTestInjection; } });
Object.defineProperty(exports, "runGateTests", { enumerable: true, get: function () { return test_injection_1.runGateTests; } });
//# sourceMappingURL=index.js.map