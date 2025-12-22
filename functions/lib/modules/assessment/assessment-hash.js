"use strict";
/**
 * ASSESSMENT HASH - Deterministic Hash Computation
 *
 * This module is the ONLY place where assessment hashes are computed.
 *
 * CRITICAL INVARIANTS:
 * 1. Same input → same hash FOREVER
 * 2. Keys are alphabetically sorted
 * 3. Arrays are sorted before inclusion
 * 4. No LLM prose included in hash (only structured data)
 * 5. Used by both proof creation AND verification
 *
 * DO NOT compute assessment hashes anywhere else.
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
exports.canonicalStringify = canonicalStringify;
exports.buildCanonicalAssessmentSnapshot = buildCanonicalAssessmentSnapshot;
exports.computeAssessmentHash = computeAssessmentHash;
exports.verifyHash = verifyHash;
exports.recomputeHash = recomputeHash;
exports.buildSnapshotFromLegacyAssessment = buildSnapshotFromLegacyAssessment;
const crypto = __importStar(require("crypto"));
// ============================================================
// CANONICAL JSON SERIALIZATION
// ============================================================
/**
 * Produce deterministic JSON string with sorted keys.
 *
 * This ensures that:
 * - {a: 1, b: 2} and {b: 2, a: 1} produce identical strings
 * - Output is stable across Node.js versions
 */
function canonicalStringify(obj) {
    // Keys are already alphabetically ordered in the interface,
    // but we enforce it here for safety
    const orderedKeys = Object.keys(obj).sort();
    const ordered = {};
    for (const key of orderedKeys) {
        ordered[key] = obj[key];
    }
    return JSON.stringify(ordered);
}
/**
 * Build a canonical assessment snapshot from input parameters.
 *
 * This normalizes the input into a deterministic structure:
 * - Article IDs are extracted and sorted
 * - Keys are alphabetically ordered
 * - Nulls are used instead of undefined
 *
 * @param input - The assessment data to snapshot
 * @returns A canonical snapshot ready for hashing
 */
function buildCanonicalAssessmentSnapshot(input) {
    // Extract and sort article IDs
    const articleIds = input.articlesUsed
        .map(a => a.id)
        .filter(id => typeof id === 'string' && id.length > 0)
        .sort();
    // Build snapshot with alphabetically ordered keys
    // (interface already orders them, but we're explicit)
    const snapshot = {
        articleIds,
        confidence: input.confidence,
        confidenceDegraded: input.confidenceDegraded,
        createdAt: input.createdAt,
        degradationReason: input.degradationReason || null,
        marketId: input.marketId,
        modelVersion: input.modelVersion,
        probability: input.probability,
        region: input.region,
    };
    return snapshot;
}
/**
 * Compute the deterministic hash of an assessment.
 *
 * This is the ONLY function that should compute assessment hashes.
 *
 * @param input - Assessment data to hash
 * @returns Hash result with hash, canonical JSON, and snapshot
 */
function computeAssessmentHash(input) {
    // Build canonical snapshot
    const snapshot = buildCanonicalAssessmentSnapshot(input);
    // Serialize to deterministic JSON
    const canonicalJson = canonicalStringify(snapshot);
    // Compute SHA-256 hash
    const hash = crypto
        .createHash('sha256')
        .update(canonicalJson)
        .digest('hex');
    return {
        hash,
        canonicalJson,
        snapshot,
    };
}
// ============================================================
// VERIFICATION
// ============================================================
/**
 * Verify that a hash matches the expected content.
 *
 * Used during proof verification to ensure the stored
 * canonical JSON produces the claimed hash.
 *
 * @param canonicalJson - The stored canonical JSON
 * @param expectedHash - The hash to verify against
 * @returns true if hash matches
 */
function verifyHash(canonicalJson, expectedHash) {
    const actualHash = crypto
        .createHash('sha256')
        .update(canonicalJson)
        .digest('hex');
    return actualHash === expectedHash;
}
/**
 * Recompute hash from stored canonical JSON.
 *
 * Useful for verification and debugging.
 *
 * @param canonicalJson - The stored canonical JSON
 * @returns SHA-256 hash
 */
function recomputeHash(canonicalJson) {
    return crypto
        .createHash('sha256')
        .update(canonicalJson)
        .digest('hex');
}
// ============================================================
// MIGRATION HELPERS
// ============================================================
/**
 * Build snapshot from legacy assessment format (V2/old V3).
 *
 * Used for migrating old assessments to new proof format.
 *
 * @param assessment - Legacy assessment object
 * @param assessmentId - The assessment ID (format: region_marketId)
 * @returns SnapshotInput ready for hashing
 */
function buildSnapshotFromLegacyAssessment(assessment, assessmentId) {
    var _a;
    // Parse region and marketId from assessmentId
    const [region, ...marketIdParts] = assessmentId.split('_');
    const marketId = marketIdParts.join('_');
    // Extract article IDs from audit or convert sourcesUsed
    let articlesUsed = [];
    if ((_a = assessment._audit) === null || _a === void 0 ? void 0 : _a.articlesUsed) {
        articlesUsed = assessment._audit.articlesUsed;
    }
    else if (assessment.sourcesUsed) {
        // Legacy: sourcesUsed are URLs, create synthetic IDs
        articlesUsed = assessment.sourcesUsed.map(url => ({
            id: `legacy_${crypto.createHash('md5').update(url).digest('hex').substring(0, 8)}`
        }));
    }
    return {
        marketId,
        region,
        probability: Number(assessment.probability) || 0,
        confidence: assessment.confidence || 'low',
        confidenceDegraded: false,
        degradationReason: undefined,
        articlesUsed,
        modelVersion: assessment._version || assessment._model || 'legacy',
        createdAt: assessment.timestamp || assessment.createdAt || Date.now(),
    };
}
//# sourceMappingURL=assessment-hash.js.map