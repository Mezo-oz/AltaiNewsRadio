"use strict";
/**
 * WORLD MODEL - PROPOSAL GENERATOR
 *
 * Generates proposals from OSINT when structural changes are detected.
 *
 * EMISSION RULES:
 * 1. Claim must be EXPLICIT and DECLARATIVE
 * 2. Change must be STRUCTURAL (not tactical)
 * 3. Source reliability must meet threshold
 * 4. If uncertainty is high → do NOT emit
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
exports.isProvisionalAppointment = exports.detectProposalType = void 0;
exports.generateProposalId = generateProposalId;
exports.generateContentHash = generateContentHash;
exports.assessConfidence = assessConfidence;
exports.tryGenerateProposal = tryGenerateProposal;
const crypto = __importStar(require("crypto"));
const types_enums_1 = require("./types-enums");
const change_indicators_1 = require("./change-indicators");
// ═══════════════════════════════════════════════════════════════════════════════
// ID GENERATION
// ═══════════════════════════════════════════════════════════════════════════════
function generateProposalId(proposalType, country, actorId, timestamp) {
    const content = `${proposalType}:${country}:${actorId}:${timestamp}`;
    return crypto.createHash('sha256').update(content).digest('hex').substring(0, 16);
}
function generateContentHash(proposal) {
    var _a, _b;
    const content = JSON.stringify({
        type: proposal.proposalType,
        actor: (_a = proposal.actor) === null || _a === void 0 ? void 0 : _a.id,
        org: (_b = proposal.organization) === null || _b === void 0 ? void 0 : _b.id,
        role: proposal.role,
        date: proposal.effectiveDate
    });
    return crypto.createHash('sha256').update(content).digest('hex');
}
// ═══════════════════════════════════════════════════════════════════════════════
// CONFIDENCE ASSESSMENT
// ═══════════════════════════════════════════════════════════════════════════════
function assessConfidence(sourceReliability, hasExplicitClaim, isProvisional) {
    if (sourceReliability >= 0.8 && hasExplicitClaim && !isProvisional) {
        return 'high';
    }
    if (sourceReliability >= 0.5 && hasExplicitClaim) {
        return 'medium';
    }
    return 'low';
}
// ═══════════════════════════════════════════════════════════════════════════════
// AUTO-REVIEW FLAGS (ADVISORY ONLY)
// ═══════════════════════════════════════════════════════════════════════════════
function generateAutoReviewFlags(context, proposalType, isActing, sourcePacketCount, existsInWorldModel) {
    const flags = [];
    if (sourcePacketCount <= 1)
        flags.push('SINGLE_SOURCE_ONLY');
    if (isActing) {
        flags.push('ACTING_ROLE');
        flags.push('PROVISIONAL_STATUS_NOTED');
    }
    if (!context.claimTimestamp || context.claimTimestamp.includes('XX')) {
        flags.push('UNCLEAR_EFFECTIVE_DATE');
    }
    if (existsInWorldModel === null || existsInWorldModel === void 0 ? void 0 : existsInWorldModel.currentRole)
        flags.push('ROLE_ALREADY_OCCUPIED');
    if (proposalType === 'REGIME_CHANGE')
        flags.push('REGIME_CHANGE_HIGH_RISK');
    if (context.sourceReliability < 0.7)
        flags.push('LOW_SOURCE_RELIABILITY');
    if (existsInWorldModel && !existsInWorldModel.actor)
        flags.push('ACTOR_NOT_IN_WORLD_MODEL');
    if (existsInWorldModel && !existsInWorldModel.organization)
        flags.push('ORG_NOT_IN_WORLD_MODEL');
    return flags;
}
// ═══════════════════════════════════════════════════════════════════════════════
// PREPARED ACTIONS GENERATION
// ═══════════════════════════════════════════════════════════════════════════════
function generateAppointmentActions(actorId, actorName, country, organizationId, role, effectiveDate, confidence, isActing) {
    const actions = [];
    // Add actor if needed
    const addActor = {
        action: 'ADD_ACTOR',
        actorId,
        targetPaths: { primary: `world_model/actors/${country}/${actorId}` },
        data: { name: actorName, country, type: 'individual' }
    };
    actions.push(addActor);
    // Assign role if org specified
    if (organizationId && role) {
        const assignRole = {
            action: 'ASSIGN_ROLE',
            actorId,
            organizationId,
            role: isActing ? `acting_${role}` : role,
            startDate: effectiveDate || new Date().toISOString().split('T')[0],
            confidence: confidence || 'medium',
            isActing: isActing || false,
            targetPaths: {
                primary: `world_model/actors/${country}/${actorId}`,
                secondary: [`world_model/institutions/${country}/${organizationId}`]
            }
        };
        actions.push(assignRole);
    }
    return actions;
}
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN GENERATOR
// ═══════════════════════════════════════════════════════════════════════════════
function tryGenerateProposal(context, extractedData) {
    var _a, _b;
    // GATE 1: Source reliability
    if (context.sourceReliability < types_enums_1.PROPOSAL_EMISSION_RELIABILITY_THRESHOLD) {
        return null;
    }
    // GATE 2: Detect proposal type
    const proposalType = (0, change_indicators_1.detectProposalType)(context.claimText);
    if (!proposalType) {
        return null;
    }
    // GATE 3: Required data
    if (!extractedData.actorId || !extractedData.actorName) {
        return null;
    }
    // GATE 4: Plausibility check
    const existsInModel = extractedData.existsInWorldModel;
    if (proposalType === 'LEADERSHIP_APPOINTMENT' && (existsInModel === null || existsInModel === void 0 ? void 0 : existsInModel.currentRole) === extractedData.role) {
        return null; // Already in this role
    }
    // BUILD PROPOSAL
    const now = new Date().toISOString();
    const isActing = (0, change_indicators_1.isProvisionalAppointment)(context.claimText);
    const confidence = assessConfidence(context.sourceReliability, true, isActing);
    let preparedActions = [];
    if (proposalType === 'LEADERSHIP_APPOINTMENT') {
        preparedActions = generateAppointmentActions(extractedData.actorId, extractedData.actorName, context.country, extractedData.organizationId, extractedData.role, context.claimTimestamp.split('T')[0], confidence, isActing);
    }
    const proposalId = generateProposalId(proposalType, context.country, extractedData.actorId, context.claimTimestamp);
    const proposal = {
        proposalId,
        proposalType,
        country: context.country,
        actor: {
            id: extractedData.actorId,
            name: extractedData.actorName,
            existsInWorldModel: (_a = existsInModel === null || existsInModel === void 0 ? void 0 : existsInModel.actor) !== null && _a !== void 0 ? _a : false
        },
        organization: extractedData.organizationId && extractedData.organizationName ? {
            id: extractedData.organizationId,
            name: extractedData.organizationName,
            existsInWorldModel: (_b = existsInModel === null || existsInModel === void 0 ? void 0 : existsInModel.organization) !== null && _b !== void 0 ? _b : false
        } : undefined,
        role: isActing && extractedData.role ? `acting_${extractedData.role}` : extractedData.role,
        effectiveDate: context.claimTimestamp.split('T')[0],
        confidence,
        sourcePackets: [context.sourcePacketId],
        assessmentContext: context.assessmentId,
        preparedActions,
        status: 'proposed',
        createdAt: now,
        notes: isActing ? `${proposalType} (acting/interim)` : proposalType,
        autoReviewFlags: generateAutoReviewFlags(context, proposalType, isActing, 1, existsInModel),
        contentHash: ''
    };
    proposal.contentHash = generateContentHash(proposal);
    return proposal;
}
// Re-export indicators for convenience
var change_indicators_2 = require("./change-indicators");
Object.defineProperty(exports, "detectProposalType", { enumerable: true, get: function () { return change_indicators_2.detectProposalType; } });
Object.defineProperty(exports, "isProvisionalAppointment", { enumerable: true, get: function () { return change_indicators_2.isProvisionalAppointment; } });
//# sourceMappingURL=proposal-generator.js.map