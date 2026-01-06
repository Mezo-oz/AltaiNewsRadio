"use strict";
/**
 * PHASE 2.5 - MANUAL PROMOTION MODULE
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * SINGLE AUTHORIZED MUTATION PATH FOR /world_model/*
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * After Phase 2.5, it is IMPOSSIBLE to mutate /world_model/* without
 * going through promoteWorldModelProposal().
 *
 * ⚠️ HARD CONSTRAINTS:
 * - NO automatic promotion
 * - NO proposal auto-application
 * - NO assessment triggers
 * - NO Polymarket interaction
 * - NO OSINT ingestion changes
 * - NO frontend UI
 * - NO world model writes outside the promotion path
 *
 * @version 2.5.0
 * @phase 2.5
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.testPromoteExistingProposal = exports.testGuardBlocking = exports.runPhase25IntegrationTest = exports.assertGuardActive = exports.normalizeWorldModelPath = exports.isValidWorldModelPath = exports.guardedWorldModelWrite = exports.getActivePromotionId = exports.isInPromotionContext = exports.hasProposalBeenPromoted = exports.listRecentPromotions = exports.getPromotionHistoryForProposal = exports.getPromotionLog = exports.writePromotionLog = exports.generatePromotionId = exports.listPendingPhase24Proposals = exports.isProposalAlreadyApplied = exports.validatePhase24ProposalForPromotion = exports.loadPhase24Proposal = exports.PROMOTABLE_STATUSES = exports.PHASE_25_VERSION = exports.PHASE_25_PROMOTION_LOG_PATH = exports.PHASE_24_PROPOSALS_PATH = exports.promoteWorldModelProposal = void 0;
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN ENTRY POINT - THE ONLY LEGAL WRITER TO /world_model/*
// ═══════════════════════════════════════════════════════════════════════════════
var promotion_entry_1 = require("./promotion-entry");
Object.defineProperty(exports, "promoteWorldModelProposal", { enumerable: true, get: function () { return promotion_entry_1.promoteWorldModelProposal; } });
var types_1 = require("./types");
Object.defineProperty(exports, "PHASE_24_PROPOSALS_PATH", { enumerable: true, get: function () { return types_1.PHASE_24_PROPOSALS_PATH; } });
Object.defineProperty(exports, "PHASE_25_PROMOTION_LOG_PATH", { enumerable: true, get: function () { return types_1.PHASE_25_PROMOTION_LOG_PATH; } });
Object.defineProperty(exports, "PHASE_25_VERSION", { enumerable: true, get: function () { return types_1.PHASE_25_VERSION; } });
Object.defineProperty(exports, "PROMOTABLE_STATUSES", { enumerable: true, get: function () { return types_1.PROMOTABLE_STATUSES; } });
// ═══════════════════════════════════════════════════════════════════════════════
// PROPOSAL LOADING & VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════
var phase24_proposal_loader_1 = require("./phase24-proposal-loader");
Object.defineProperty(exports, "loadPhase24Proposal", { enumerable: true, get: function () { return phase24_proposal_loader_1.loadPhase24Proposal; } });
Object.defineProperty(exports, "validatePhase24ProposalForPromotion", { enumerable: true, get: function () { return phase24_proposal_loader_1.validatePhase24ProposalForPromotion; } });
Object.defineProperty(exports, "isProposalAlreadyApplied", { enumerable: true, get: function () { return phase24_proposal_loader_1.isProposalAlreadyApplied; } });
Object.defineProperty(exports, "listPendingPhase24Proposals", { enumerable: true, get: function () { return phase24_proposal_loader_1.listPendingPhase24Proposals; } });
// ═══════════════════════════════════════════════════════════════════════════════
// PROMOTION AUDIT LOG
// ═══════════════════════════════════════════════════════════════════════════════
var promotion_audit_1 = require("./promotion-audit");
Object.defineProperty(exports, "generatePromotionId", { enumerable: true, get: function () { return promotion_audit_1.generatePromotionId; } });
Object.defineProperty(exports, "writePromotionLog", { enumerable: true, get: function () { return promotion_audit_1.writePromotionLog; } });
Object.defineProperty(exports, "getPromotionLog", { enumerable: true, get: function () { return promotion_audit_1.getPromotionLog; } });
Object.defineProperty(exports, "getPromotionHistoryForProposal", { enumerable: true, get: function () { return promotion_audit_1.getPromotionHistoryForProposal; } });
Object.defineProperty(exports, "listRecentPromotions", { enumerable: true, get: function () { return promotion_audit_1.listRecentPromotions; } });
Object.defineProperty(exports, "hasProposalBeenPromoted", { enumerable: true, get: function () { return promotion_audit_1.hasProposalBeenPromoted; } });
// ═══════════════════════════════════════════════════════════════════════════════
// WORLD MODEL GUARD (HARD GUARDRAIL)
// ═══════════════════════════════════════════════════════════════════════════════
var world_model_guard_1 = require("./world-model-guard");
Object.defineProperty(exports, "isInPromotionContext", { enumerable: true, get: function () { return world_model_guard_1.isInPromotionContext; } });
Object.defineProperty(exports, "getActivePromotionId", { enumerable: true, get: function () { return world_model_guard_1.getActivePromotionId; } });
Object.defineProperty(exports, "guardedWorldModelWrite", { enumerable: true, get: function () { return world_model_guard_1.guardedWorldModelWrite; } });
Object.defineProperty(exports, "isValidWorldModelPath", { enumerable: true, get: function () { return world_model_guard_1.isValidWorldModelPath; } });
Object.defineProperty(exports, "normalizeWorldModelPath", { enumerable: true, get: function () { return world_model_guard_1.normalizeWorldModelPath; } });
Object.defineProperty(exports, "assertGuardActive", { enumerable: true, get: function () { return world_model_guard_1.assertGuardActive; } });
// ═══════════════════════════════════════════════════════════════════════════════
// TESTING (MANUAL ONLY - NOT AUTO-RUN)
// ═══════════════════════════════════════════════════════════════════════════════
var test_injection_1 = require("./test-injection");
Object.defineProperty(exports, "runPhase25IntegrationTest", { enumerable: true, get: function () { return test_injection_1.runPhase25IntegrationTest; } });
Object.defineProperty(exports, "testGuardBlocking", { enumerable: true, get: function () { return test_injection_1.testGuardBlocking; } });
Object.defineProperty(exports, "testPromoteExistingProposal", { enumerable: true, get: function () { return test_injection_1.testPromoteExistingProposal; } });
//# sourceMappingURL=index.js.map