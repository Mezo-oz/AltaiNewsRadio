"use strict";
/**
 * OpenTimestamps Assessment Anchoring
 *
 * Cryptographically timestamps assessments for tamper-evident proof of existence.
 * Uses OpenTimestamps to anchor hashes to Bitcoin blockchain.
 *
 * REFACTORED: Uses shared types from assessment-proof.ts
 * REFACTORED: Uses shared hash computation from assessment-hash.ts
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
exports.anchorAssessment = void 0;
exports.anchorAssessmentInternal = anchorAssessmentInternal;
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
// Shared proof types and hash computation
const assessment_proof_1 = require("../assessment/assessment-proof");
const assessment_hash_1 = require("../assessment/assessment-hash");
// Initialize admin if needed
if (!admin.apps.length) {
    admin.initializeApp();
}
// OpenTimestamps library - lazy loaded to avoid deployment timeout
let OpenTimestamps = null;
function getOpenTimestamps() {
    if (!OpenTimestamps) {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        OpenTimestamps = require('opentimestamps');
    }
    return OpenTimestamps;
}
// ============================================================
// INPUT NORMALIZATION
// ============================================================
/**
 * Normalize various input formats into SnapshotInput.
 *
 * Handles both old format (from HTTP endpoint) and new format
 * (from internal calls).
 */
function normalizeToSnapshotInput(assessmentId, assessment) {
    // Parse region and marketId from assessmentId if not provided
    let region = assessment.region || '';
    let marketId = assessment.marketId || '';
    if (!region || !marketId) {
        const [parsedRegion, ...marketIdParts] = assessmentId.split('_');
        region = region || parsedRegion;
        marketId = marketId || marketIdParts.join('_');
    }
    // Normalize articles: handle both { id: string } and string formats
    let articlesUsed = [];
    if (assessment.articlesUsed) {
        articlesUsed = assessment.articlesUsed;
    }
    else if (assessment.sourcesUsed) {
        articlesUsed = assessment.sourcesUsed.map(source => {
            if (typeof source === 'string') {
                // Legacy: source is a URL or ID string
                return { id: source };
            }
            return source;
        });
    }
    // Normalize confidence
    let confidence = 'low';
    if (assessment.confidence === 'high' || assessment.confidence === 'medium' || assessment.confidence === 'low') {
        confidence = assessment.confidence;
    }
    return {
        marketId,
        region,
        probability: Number(assessment.probability) || 0,
        confidence,
        confidenceDegraded: assessment.confidenceDegraded || false,
        degradationReason: assessment.degradationReason,
        articlesUsed,
        modelVersion: assessment.modelVersion || assessment._version || 'v3',
        createdAt: assessment.createdAt || assessment.timestamp || Date.now(),
    };
}
// ============================================================
// OTS SUBMISSION
// ============================================================
/**
 * Submit hash to OpenTimestamps and get proof bytes.
 */
async function submitToOTS(contentHash) {
    const OTS = getOpenTimestamps();
    const hashBytes = Buffer.from(contentHash, 'hex');
    const detached = OTS.DetachedTimestampFile.fromHash(new OTS.Ops.OpSHA256(), hashBytes);
    // Submit to OpenTimestamps calendar servers
    await OTS.stamp(detached);
    // Serialize proof to hex
    const otsBytes = detached.serializeToBytes();
    const otsHex = Buffer.from(otsBytes).toString('hex');
    return { otsHex, otsBytes };
}
/**
 * Store proof in Firebase RTDB.
 */
async function storeProof(proof) {
    const db = admin.database();
    // Store at canonical path
    await db.ref(`assessment_proofs/${proof.assessmentId}`).set(proof);
}
/**
 * Backup .ots file to Cloud Storage (non-critical).
 */
async function backupOtsFile(assessmentId, otsBytes, contentHash) {
    try {
        const bucket = admin.storage().bucket();
        const file = bucket.file(`assessment_proofs/${assessmentId}.ots`);
        await file.save(Buffer.from(otsBytes), {
            metadata: {
                contentType: 'application/octet-stream',
                metadata: {
                    assessmentId,
                    contentHash,
                    anchoredAt: Date.now().toString()
                }
            }
        });
        firebase_functions_1.logger.info(`[AnchorAssessment] OTS file backed up to Storage`);
    }
    catch (error) {
        // Non-fatal - proof is already in RTDB
        firebase_functions_1.logger.warn(`[AnchorAssessment] Storage backup failed: ${error.message}`);
    }
}
// ============================================================
// HTTP ENDPOINT
// ============================================================
/**
 * HTTP endpoint for anchoring assessments.
 *
 * POST /anchorAssessment
 * Body: { assessmentId: string, assessment: object }
 */
exports.anchorAssessment = (0, https_1.onRequest)({
    memory: '256MiB',
    timeoutSeconds: 60,
    cors: true
}, async (req, res) => {
    // CORS handling
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const { assessmentId, assessment } = req.body;
        if (!assessmentId || !assessment) {
            res.status(400).json({
                ok: false,
                error: 'Missing assessmentId or assessment data'
            });
            return;
        }
        firebase_functions_1.logger.info(`[AnchorAssessment] Starting anchor for ${assessmentId}`);
        // Normalize input and compute hash
        const snapshotInput = normalizeToSnapshotInput(assessmentId, assessment);
        const { hash: contentHash, canonicalJson } = (0, assessment_hash_1.computeAssessmentHash)(snapshotInput);
        firebase_functions_1.logger.info(`[AnchorAssessment] Content hash: ${contentHash.substring(0, 16)}...`);
        // Submit to OpenTimestamps
        const { otsHex, otsBytes } = await submitToOTS(contentHash);
        firebase_functions_1.logger.info(`[AnchorAssessment] OTS proof size: ${otsBytes.length} bytes`);
        // Create proof record
        const proof = (0, assessment_proof_1.createPendingProof)({
            assessmentId,
            contentHash,
            canonicalJson,
            region: snapshotInput.region,
            marketId: snapshotInput.marketId,
        });
        // Add OTS data
        proof.ots = otsHex;
        // Store proof
        await storeProof(proof);
        firebase_functions_1.logger.info(`[AnchorAssessment] Proof stored for ${assessmentId}`);
        // Backup to Cloud Storage (non-blocking)
        backupOtsFile(assessmentId, otsBytes, contentHash).catch(() => { });
        res.json({
            ok: true,
            assessmentId,
            contentHash,
            otsSize: otsBytes.length,
            anchoredAt: proof.anchoredAt
        });
    }
    catch (error) {
        firebase_functions_1.logger.error(`[AnchorAssessment] Error: ${error.message}`);
        res.status(500).json({
            ok: false,
            error: error.message || 'Failed to anchor assessment'
        });
    }
});
// ============================================================
// INTERNAL API
// ============================================================
/**
 * Anchor assessment internally (called from deep-assessment-v3.ts).
 *
 * This is the primary integration point for automatic anchoring
 * after assessment creation.
 *
 * @param assessmentId - Unique ID (format: {region}_{marketId})
 * @param assessment - Assessment data to anchor
 * @returns Result with contentHash on success
 */
async function anchorAssessmentInternal(assessmentId, assessment) {
    try {
        firebase_functions_1.logger.info(`[AnchorAssessment] Internal anchor for ${assessmentId}`);
        // Normalize input and compute hash
        const snapshotInput = normalizeToSnapshotInput(assessmentId, assessment);
        const { hash: contentHash, canonicalJson } = (0, assessment_hash_1.computeAssessmentHash)(snapshotInput);
        // Submit to OpenTimestamps
        const { otsHex } = await submitToOTS(contentHash);
        // Create and store proof
        const proof = (0, assessment_proof_1.createPendingProof)({
            assessmentId,
            contentHash,
            canonicalJson,
            region: snapshotInput.region,
            marketId: snapshotInput.marketId,
        });
        proof.ots = otsHex;
        await storeProof(proof);
        firebase_functions_1.logger.info(`[AnchorAssessment] Internal anchor complete: ${contentHash.substring(0, 16)}...`);
        return { ok: true, contentHash };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[AnchorAssessment] Internal anchor failed: ${error.message}`);
        // Non-blocking - return error but don't throw
        return { ok: false, error: error.message };
    }
}
//# sourceMappingURL=anchorAssessment.js.map