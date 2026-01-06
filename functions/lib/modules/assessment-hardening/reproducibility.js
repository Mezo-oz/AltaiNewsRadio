"use strict";
/**
 * REPRODUCIBILITY BUNDLE BUILDER
 *
 * Creates complete reproducibility bundles for assessments.
 * Given these inputs, the output can be explained.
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
exports.computeContextHash = computeContextHash;
exports.computeWorldModelHash = computeWorldModelHash;
exports.buildReproducibilityBundle = buildReproducibilityBundle;
exports.validateBundle = validateBundle;
exports.formatBundleForLog = formatBundleForLog;
const crypto = __importStar(require("crypto"));
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
// ═══════════════════════════════════════════════════════════════════════════════
// CONTEXT HASH
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Compute context fingerprint hash.
 *
 * Formula: sha256(sorted(packetIds + articleIds + worldModelHash + promptVersion))
 *
 * Use to detect "same context, different output" cases.
 */
function computeContextHash(packetIds, articleIds, worldModelHash, promptVersion) {
    // Sort all inputs for determinism
    const sortedPackets = [...packetIds].sort();
    const sortedArticles = [...articleIds].sort();
    const content = JSON.stringify({
        packets: sortedPackets,
        articles: sortedArticles,
        worldModel: worldModelHash,
        prompt: promptVersion
    });
    return crypto.createHash('sha256').update(content).digest('hex');
}
// ═══════════════════════════════════════════════════════════════════════════════
// VERSION HASHING
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Compute hash of world model for version tracking.
 */
async function computeWorldModelHash(country) {
    try {
        const db = (0, utils_1.getDb)();
        // Get world model components
        const actorsRef = db.ref(`world_model/actors/${country}`);
        const actorsSnap = await actorsRef.once('value');
        const institutionsRef = db.ref(`world_model/institutions/${country}`);
        const institutionsSnap = await institutionsRef.once('value');
        // Combine and hash
        const combined = JSON.stringify({
            actors: actorsSnap.val() || {},
            institutions: institutionsSnap.val() || {}
        });
        return crypto.createHash('sha256').update(combined).digest('hex').substring(0, 16);
    }
    catch (error) {
        firebase_functions_1.logger.error(`[Reproducibility] Failed to compute world model hash: ${error.message}`);
        return 'unknown';
    }
}
/**
 * Get data version from metadata.
 */
async function getDataVersion(path) {
    try {
        const db = (0, utils_1.getDb)();
        const metaRef = db.ref(`${path}/_meta/version`);
        const snap = await metaRef.once('value');
        if (snap.exists()) {
            return snap.val();
        }
        return 'unknown';
    }
    catch (_a) {
        return 'unknown';
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// BUNDLE BUILDER
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Build a complete reproducibility bundle.
 */
async function buildReproducibilityBundle(params) {
    const worldModelHash = await computeWorldModelHash(params.country);
    const actorDataVersion = await getDataVersion(`data/actors/${params.country}`);
    const indicatorDataVersion = await getDataVersion(`data/indicators/${params.country}`);
    const endTime = params.endTime || new Date();
    const durationMs = endTime.getTime() - params.startTime.getTime();
    // Compute context fingerprint for "same context, different output" detection
    const contextHash = computeContextHash(params.osintPacketIds, params.articleIds || [], worldModelHash, params.promptVersion);
    return {
        assessmentInputs: {
            osintPacketIds: params.osintPacketIds,
            articleIds: params.articleIds || [],
            contextCutoffTime: params.startTime.toISOString(),
            worldModelVersionHash: worldModelHash,
            proposalIdsReferenced: params.proposalIds || [],
            actorDataVersion,
            indicatorDataVersion
        },
        modelConfig: {
            model: params.model,
            promptVersion: params.promptVersion,
            temperature: params.temperature,
            maxTokens: params.maxTokens,
            additionalParams: params.additionalParams
        },
        timing: {
            startedAt: params.startTime.toISOString(),
            completedAt: endTime.toISOString(),
            durationMs
        },
        contextHash
    };
}
/**
 * Validate a reproducibility bundle is complete.
 */
function validateBundle(bundle) {
    const missing = [];
    if (!bundle.assessmentInputs.contextCutoffTime) {
        missing.push('contextCutoffTime');
    }
    if (!bundle.assessmentInputs.worldModelVersionHash) {
        missing.push('worldModelVersionHash');
    }
    if (!bundle.modelConfig.model) {
        missing.push('model');
    }
    if (!bundle.modelConfig.promptVersion) {
        missing.push('promptVersion');
    }
    if (bundle.modelConfig.temperature === undefined) {
        missing.push('temperature');
    }
    if (!bundle.timing.startedAt) {
        missing.push('startedAt');
    }
    return {
        valid: missing.length === 0,
        missing
    };
}
/**
 * Format bundle for logging.
 */
function formatBundleForLog(bundle) {
    return [
        `Model: ${bundle.modelConfig.model} (${bundle.modelConfig.promptVersion})`,
        `Temp: ${bundle.modelConfig.temperature}`,
        `Inputs: ${bundle.assessmentInputs.osintPacketIds.length} packets, ${bundle.assessmentInputs.articleIds.length} articles`,
        `World Model: ${bundle.assessmentInputs.worldModelVersionHash}`,
        `Duration: ${bundle.timing.durationMs}ms`
    ].join(' | ');
}
//# sourceMappingURL=reproducibility.js.map