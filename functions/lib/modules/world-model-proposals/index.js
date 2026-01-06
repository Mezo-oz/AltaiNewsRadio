"use strict";
/**
 * WORLD MODEL PROPOSALS MODULE
 *
 * @version 1.0.0
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.writePhase24Proposal = exports.generateWorldModelProposalFromOsint = exports.PHASE_24_STORAGE_PATH = exports.phase24 = exports.getProposalsForAssessmentContext = exports.formatLeadershipForNarrative = exports.getEffectiveLeadership = exports.hasRoleChangeProposal = exports.getRelevantProposals = exports.PROPOSAL_TYPE_DESCRIPTIONS = exports.PROPOSAL_LANGUAGE = exports.generateProposalContextBlock = exports.generateProposalReference = exports.findStaleClaims = exports.getPromotionState = exports.markPromotionFailed = exports.markPromotionApplied = exports.claimPromotion = exports.executeAction = exports.validatePreparedAction = exports.validateProposalForPromotion = exports.promoteProposal = exports.executePromotion = exports.getRecentAuditEntries = exports.getProposalAuditLog = exports.writeAuditLog = exports.getProposalStoragePath = exports.checkDuplicateProposal = exports.getPendingProposals = exports.getProposalsByCountry = exports.updateProposalStatus = exports.getProposal = exports.writeProposal = exports.assessConfidence = exports.generateContentHash = exports.generateProposalId = exports.tryGenerateProposal = exports.PROVISIONAL_INDICATORS = exports.TERRITORIAL_INDICATORS = exports.REGIME_CHANGE_INDICATORS = exports.REMOVAL_INDICATORS = exports.APPOINTMENT_INDICATORS = exports.hasRemovalIndicator = exports.hasAppointmentIndicator = exports.isProvisionalAppointment = exports.detectProposalType = exports.isValidStatusTransition = exports.isValidProposalType = exports.VALID_PROPOSAL_TYPES = exports.PROPOSAL_EMISSION_RELIABILITY_THRESHOLD = void 0;
exports.createTestPacket = exports.runTestInjection = void 0;
// Types - Enums
var types_enums_1 = require("./types-enums");
Object.defineProperty(exports, "PROPOSAL_EMISSION_RELIABILITY_THRESHOLD", { enumerable: true, get: function () { return types_enums_1.PROPOSAL_EMISSION_RELIABILITY_THRESHOLD; } });
Object.defineProperty(exports, "VALID_PROPOSAL_TYPES", { enumerable: true, get: function () { return types_enums_1.VALID_PROPOSAL_TYPES; } });
Object.defineProperty(exports, "isValidProposalType", { enumerable: true, get: function () { return types_enums_1.isValidProposalType; } });
Object.defineProperty(exports, "isValidStatusTransition", { enumerable: true, get: function () { return types_enums_1.isValidStatusTransition; } });
// Change Indicators
var change_indicators_1 = require("./change-indicators");
Object.defineProperty(exports, "detectProposalType", { enumerable: true, get: function () { return change_indicators_1.detectProposalType; } });
Object.defineProperty(exports, "isProvisionalAppointment", { enumerable: true, get: function () { return change_indicators_1.isProvisionalAppointment; } });
Object.defineProperty(exports, "hasAppointmentIndicator", { enumerable: true, get: function () { return change_indicators_1.hasAppointmentIndicator; } });
Object.defineProperty(exports, "hasRemovalIndicator", { enumerable: true, get: function () { return change_indicators_1.hasRemovalIndicator; } });
Object.defineProperty(exports, "APPOINTMENT_INDICATORS", { enumerable: true, get: function () { return change_indicators_1.APPOINTMENT_INDICATORS; } });
Object.defineProperty(exports, "REMOVAL_INDICATORS", { enumerable: true, get: function () { return change_indicators_1.REMOVAL_INDICATORS; } });
Object.defineProperty(exports, "REGIME_CHANGE_INDICATORS", { enumerable: true, get: function () { return change_indicators_1.REGIME_CHANGE_INDICATORS; } });
Object.defineProperty(exports, "TERRITORIAL_INDICATORS", { enumerable: true, get: function () { return change_indicators_1.TERRITORIAL_INDICATORS; } });
Object.defineProperty(exports, "PROVISIONAL_INDICATORS", { enumerable: true, get: function () { return change_indicators_1.PROVISIONAL_INDICATORS; } });
// Proposal Generator
var proposal_generator_1 = require("./proposal-generator");
Object.defineProperty(exports, "tryGenerateProposal", { enumerable: true, get: function () { return proposal_generator_1.tryGenerateProposal; } });
Object.defineProperty(exports, "generateProposalId", { enumerable: true, get: function () { return proposal_generator_1.generateProposalId; } });
Object.defineProperty(exports, "generateContentHash", { enumerable: true, get: function () { return proposal_generator_1.generateContentHash; } });
Object.defineProperty(exports, "assessConfidence", { enumerable: true, get: function () { return proposal_generator_1.assessConfidence; } });
// Proposal Storage
var proposal_storage_1 = require("./proposal-storage");
Object.defineProperty(exports, "writeProposal", { enumerable: true, get: function () { return proposal_storage_1.writeProposal; } });
Object.defineProperty(exports, "getProposal", { enumerable: true, get: function () { return proposal_storage_1.getProposal; } });
Object.defineProperty(exports, "updateProposalStatus", { enumerable: true, get: function () { return proposal_storage_1.updateProposalStatus; } });
Object.defineProperty(exports, "getProposalsByCountry", { enumerable: true, get: function () { return proposal_storage_1.getProposalsByCountry; } });
Object.defineProperty(exports, "getPendingProposals", { enumerable: true, get: function () { return proposal_storage_1.getPendingProposals; } });
Object.defineProperty(exports, "checkDuplicateProposal", { enumerable: true, get: function () { return proposal_storage_1.checkDuplicateProposal; } });
Object.defineProperty(exports, "getProposalStoragePath", { enumerable: true, get: function () { return proposal_storage_1.getProposalStoragePath; } });
// Audit Log
var audit_log_1 = require("./audit-log");
Object.defineProperty(exports, "writeAuditLog", { enumerable: true, get: function () { return audit_log_1.writeAuditLog; } });
Object.defineProperty(exports, "getProposalAuditLog", { enumerable: true, get: function () { return audit_log_1.getProposalAuditLog; } });
Object.defineProperty(exports, "getRecentAuditEntries", { enumerable: true, get: function () { return audit_log_1.getRecentAuditEntries; } });
// Promotion
var promotion_executor_1 = require("./promotion-executor");
Object.defineProperty(exports, "executePromotion", { enumerable: true, get: function () { return promotion_executor_1.executePromotion; } });
Object.defineProperty(exports, "promoteProposal", { enumerable: true, get: function () { return promotion_executor_1.promoteProposal; } });
var promotion_validation_1 = require("./promotion-validation");
Object.defineProperty(exports, "validateProposalForPromotion", { enumerable: true, get: function () { return promotion_validation_1.validateProposalForPromotion; } });
Object.defineProperty(exports, "validatePreparedAction", { enumerable: true, get: function () { return promotion_validation_1.validatePreparedAction; } });
var action_executors_1 = require("./action-executors");
Object.defineProperty(exports, "executeAction", { enumerable: true, get: function () { return action_executors_1.executeAction; } });
// FIX #2: Promotion State Machine
var promotion_state_machine_1 = require("./promotion-state-machine");
Object.defineProperty(exports, "claimPromotion", { enumerable: true, get: function () { return promotion_state_machine_1.claimPromotion; } });
Object.defineProperty(exports, "markPromotionApplied", { enumerable: true, get: function () { return promotion_state_machine_1.markPromotionApplied; } });
Object.defineProperty(exports, "markPromotionFailed", { enumerable: true, get: function () { return promotion_state_machine_1.markPromotionFailed; } });
Object.defineProperty(exports, "getPromotionState", { enumerable: true, get: function () { return promotion_state_machine_1.getPromotionState; } });
Object.defineProperty(exports, "findStaleClaims", { enumerable: true, get: function () { return promotion_state_machine_1.findStaleClaims; } });
// Qualified Language
var qualified_language_1 = require("./qualified-language");
Object.defineProperty(exports, "generateProposalReference", { enumerable: true, get: function () { return qualified_language_1.generateProposalReference; } });
Object.defineProperty(exports, "generateProposalContextBlock", { enumerable: true, get: function () { return qualified_language_1.generateProposalContextBlock; } });
Object.defineProperty(exports, "PROPOSAL_LANGUAGE", { enumerable: true, get: function () { return qualified_language_1.PROPOSAL_LANGUAGE; } });
Object.defineProperty(exports, "PROPOSAL_TYPE_DESCRIPTIONS", { enumerable: true, get: function () { return qualified_language_1.PROPOSAL_TYPE_DESCRIPTIONS; } });
// Assessment Integration
var assessment_integration_1 = require("./assessment-integration");
Object.defineProperty(exports, "getRelevantProposals", { enumerable: true, get: function () { return assessment_integration_1.getRelevantProposals; } });
Object.defineProperty(exports, "hasRoleChangeProposal", { enumerable: true, get: function () { return assessment_integration_1.hasRoleChangeProposal; } });
Object.defineProperty(exports, "getEffectiveLeadership", { enumerable: true, get: function () { return assessment_integration_1.getEffectiveLeadership; } });
Object.defineProperty(exports, "formatLeadershipForNarrative", { enumerable: true, get: function () { return assessment_integration_1.formatLeadershipForNarrative; } });
Object.defineProperty(exports, "getProposalsForAssessmentContext", { enumerable: true, get: function () { return assessment_integration_1.getProposalsForAssessmentContext; } });
// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 2.4 - ISOLATED OSINT PROPOSAL GENERATION
// ═══════════════════════════════════════════════════════════════════════════════
// 
// ⚠️ PHASE 2.4 MODULE IS COMPLETELY ISOLATED:
// - NO assessment logic interaction
// - NO world model mutation
// - NO proposal promotion/auto-apply
// - ONLY writes to /world_model_proposals_generated/
//
// This is a dry-run change system only.
// ═══════════════════════════════════════════════════════════════════════════════
exports.phase24 = __importStar(require("./phase-2-4-osint"));
// Direct exports for convenience (namespaced to avoid conflicts)
var phase_2_4_osint_1 = require("./phase-2-4-osint");
Object.defineProperty(exports, "PHASE_24_STORAGE_PATH", { enumerable: true, get: function () { return phase_2_4_osint_1.PHASE_24_STORAGE_PATH; } });
Object.defineProperty(exports, "generateWorldModelProposalFromOsint", { enumerable: true, get: function () { return phase_2_4_osint_1.generateWorldModelProposalFromOsint; } });
Object.defineProperty(exports, "writePhase24Proposal", { enumerable: true, get: function () { return phase_2_4_osint_1.writePhase24Proposal; } });
Object.defineProperty(exports, "runTestInjection", { enumerable: true, get: function () { return phase_2_4_osint_1.runTestInjection; } });
Object.defineProperty(exports, "createTestPacket", { enumerable: true, get: function () { return phase_2_4_osint_1.createTestPacket; } });
//# sourceMappingURL=index.js.map