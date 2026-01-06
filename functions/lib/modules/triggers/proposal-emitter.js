"use strict";
/**
 * PROPOSAL EMITTER TRIGGER
 *
 * FIX #3: Anti-thrash guards integrated.
 * Debounces proposal emission and skip retries.
 *
 * @version 1.1.0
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
exports.onOsintPacketCreate = void 0;
const functions = __importStar(require("firebase-functions/v1"));
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
const world_model_proposals_1 = require("../world-model-proposals");
const actor_canonicalization_1 = require("../core/actor-canonicalization");
const source_registry_1 = require("../core/source-registry");
const anti_thrash_1 = require("../core/anti-thrash");
/**
 * Extract entities from packet text.
 * TODO: Replace with actual NER or LLM extraction.
 */
function extractEntities(text) {
    // Simple regex-based extraction (placeholder)
    const appointmentMatch = text.match(/([A-Z][a-z]+ [A-Z][a-z]+) (?:appointed|named|became) (?:as )?(?:the )?(.+?) (?:of|at) (.+)/i);
    if (appointmentMatch) {
        return {
            actorName: appointmentMatch[1],
            role: appointmentMatch[2],
            organizationName: appointmentMatch[3]
        };
    }
    return null;
}
// ═══════════════════════════════════════════════════════════════════════════════
// OSINT PACKET TRIGGER
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Fires when a new OSINT packet is created.
 * Path: osint_packets/{country}/packets/{packetId}
 *
 * FIX #3: Includes anti-thrash guards.
 */
exports.onOsintPacketCreate = functions
    .runWith({ timeoutSeconds: 60 })
    .database.ref('osint_packets/{country}/packets/{packetId}')
    .onCreate(async (snapshot, context) => {
    const { country, packetId } = context.params;
    const packet = snapshot.val();
    // FIX #3: Burst detection
    if ((0, anti_thrash_1.detectBurst)(country)) {
        firebase_functions_1.logger.warn(`[ProposalEmitter] Burst mode for ${country}, processing with caution`);
    }
    firebase_functions_1.logger.info(`[ProposalEmitter] New packet: ${packetId} (${country})`);
    try {
        const text = packet.text || packet.content || '';
        if (!text || text.length < 50) {
            return null; // Too short to analyze
        }
        // FIX #3: Check emission cap
        if (!(await (0, anti_thrash_1.canEmitProposal)(packetId))) {
            const stats = (0, anti_thrash_1.getPacketEmissionStats)(packetId);
            firebase_functions_1.logger.info(`[ProposalEmitter] Cap reached for ${packetId}: ${stats.count} proposals`);
            return null;
        }
        // Extract entities
        const entities = extractEntities(text);
        if (!(entities === null || entities === void 0 ? void 0 : entities.actorName)) {
            return null; // No structural claim detected
        }
        // Build emission context
        const sourceId = packet.source || packet.channel || 'unknown';
        const sourceTier = (0, source_registry_1.getSourceTier)(sourceId);
        const sourceReliability = sourceTier === 1 ? 0.9 : sourceTier === 2 ? 0.7 : 0.5;
        const actorId = (0, actor_canonicalization_1.getCanonicalActorId)(entities.actorName);
        const orgId = entities.organizationName
            ? entities.organizationName.toLowerCase().replace(/\s+/g, '_')
            : undefined;
        // Try to generate proposal
        const proposal = (0, world_model_proposals_1.tryGenerateProposal)({
            claimText: text,
            sourcePacketId: packetId,
            sourceReliability,
            country,
            claimTimestamp: packet.timestamp
                ? new Date(packet.timestamp).toISOString()
                : new Date().toISOString(),
            assessmentId: undefined
        }, {
            actorId,
            actorName: entities.actorName,
            organizationId: orgId,
            organizationName: entities.organizationName,
            role: entities.role
        });
        if (!proposal) {
            return null;
        }
        // Check for duplicates
        const isDupe = await (0, world_model_proposals_1.checkDuplicateProposal)(country, proposal.contentHash);
        if (isDupe) {
            firebase_functions_1.logger.info(`[ProposalEmitter] Duplicate detected: ${proposal.proposalId}`);
            return null;
        }
        // Write proposal
        const result = await (0, world_model_proposals_1.writeProposal)(proposal);
        if (result.success) {
            // FIX #3: Record emission
            (0, anti_thrash_1.recordProposalEmission)(packetId);
            firebase_functions_1.logger.info(`[ProposalEmitter] Created proposal: ${proposal.proposalId}`);
        }
        else {
            firebase_functions_1.logger.warn(`[ProposalEmitter] Failed: ${result.error}`);
        }
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ProposalEmitter] Error: ${error.message}`);
    }
    // FIX #3: Debounced skip retry trigger
    await triggerSkipRetryForCountryDebounced(country);
    return null;
});
// ═══════════════════════════════════════════════════════════════════════════════
// SKIP RETRY TRIGGER (DEBOUNCED)
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * When new OSINT arrives, check if any skipped markets for that country
 * should be retried. Debounced per-country.
 *
 * FIX #3: 15-minute debounce window.
 */
async function triggerSkipRetryForCountryDebounced(country) {
    // FIX #3: Check debounce
    if (!(await (0, anti_thrash_1.canTriggerSkipRetry)(country))) {
        return; // Within debounce window
    }
    try {
        const db = (0, utils_1.getDb)();
        // Find markets for this country
        const marketsSnap = await db.ref('markets')
            .orderByChild('country')
            .equalTo(country)
            .once('value');
        if (!marketsSnap.exists())
            return;
        const marketIds = [];
        marketsSnap.forEach((child) => {
            marketIds.push(child.key);
        });
        let triggeredCount = 0;
        // Check each market's skip records
        for (const marketId of marketIds) {
            const skipsSnap = await db.ref(`assessment_skips/${marketId}`)
                .orderByKey()
                .limitToLast(1)
                .once('value');
            if (!skipsSnap.exists())
                continue;
            let latestSkip = null;
            skipsSnap.forEach((child) => {
                latestSkip = child.val();
            });
            if ((latestSkip === null || latestSkip === void 0 ? void 0 : latestSkip.retryable) &&
                ['NO_RECENT_PACKETS', 'LOW_EVIDENCE_MASS'].includes(latestSkip.skipReason)) {
                // New data arrived - mark for retry
                await db.ref(`assessment_retry_queue/${marketId}`).set({
                    triggeredAt: new Date().toISOString(),
                    reason: 'new_osint_packet',
                    country
                });
                triggeredCount++;
            }
        }
        if (triggeredCount > 0) {
            // FIX #3: Record trigger to prevent rapid re-triggers
            await (0, anti_thrash_1.recordSkipRetryTrigger)(country);
            firebase_functions_1.logger.info(`[ProposalEmitter] Triggered ${triggeredCount} retries for ${country}`);
        }
    }
    catch (error) {
        firebase_functions_1.logger.error(`[ProposalEmitter] Retry trigger failed: ${error.message}`);
    }
}
//# sourceMappingURL=proposal-emitter.js.map