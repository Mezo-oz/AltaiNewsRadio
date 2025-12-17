"use strict";
/**
 * OpenTimestamps Assessment Anchoring
 *
 * Cryptographically timestamps assessments for tamper-evident proof of existence.
 * Uses OpenTimestamps to anchor hashes to Bitcoin blockchain.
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
const crypto = __importStar(require("crypto"));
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
/**
 * Build canonical JSON with deterministic key ordering
 * This ensures the same assessment always produces the same hash
 */
function buildCanonicalAssessment(assessment, assessmentId) {
    return {
        assessmentId,
        region: assessment.region || '',
        marketId: assessment.marketId || '',
        finalProbability: Number(assessment.probability) || 0,
        bluf: assessment.bluf || '',
        keyDrivers: Array.isArray(assessment.keyDrivers) ? assessment.keyDrivers.sort() : [],
        keyRisks: Array.isArray(assessment.keyRisks) ? assessment.keyRisks.sort() : [],
        sourcesUsed: Array.isArray(assessment.sourcesUsed) ? assessment.sourcesUsed.sort() : [],
        modelVersion: assessment.modelVersion || 'v1',
        createdAt: Number(assessment.createdAt) || Date.now()
    };
}
/**
 * Generate deterministic JSON string
 * Keys are sorted alphabetically for reproducibility
 */
function canonicalStringify(obj) {
    return JSON.stringify(obj, Object.keys(obj).sort());
}
/**
 * Anchor an assessment with OpenTimestamps
 * Called after assessment is written to Firebase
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
        // Build canonical assessment
        const canonical = buildCanonicalAssessment(assessment, assessmentId);
        const canonicalJson = canonicalStringify(canonical);
        firebase_functions_1.logger.info(`[AnchorAssessment] Canonical JSON length: ${canonicalJson.length}`);
        // Generate SHA-256 hash
        const contentHash = crypto
            .createHash('sha256')
            .update(canonicalJson)
            .digest('hex');
        firebase_functions_1.logger.info(`[AnchorAssessment] Content hash: ${contentHash.substring(0, 16)}...`);
        // Create OpenTimestamps detached timestamp
        const OTS = getOpenTimestamps();
        const hashBytes = Buffer.from(contentHash, 'hex');
        const detached = OTS.DetachedTimestampFile.fromHash(new OTS.Ops.OpSHA256(), hashBytes);
        // Submit to OpenTimestamps calendar servers
        // This is non-blocking - Bitcoin anchoring happens later
        await OTS.stamp(detached);
        // Serialize proof to hex
        const otsBytes = detached.serializeToBytes();
        const otsHex = Buffer.from(otsBytes).toString('hex');
        firebase_functions_1.logger.info(`[AnchorAssessment] OTS proof size: ${otsBytes.length} bytes`);
        // Store proof in Firebase
        const db = admin.database();
        const proofData = {
            algorithm: 'SHA256',
            contentHash,
            ots: otsHex,
            canonicalJson, // Store for verification reproducibility
            anchoredAt: Date.now(),
            verified: false,
            assessmentId,
            region: canonical.region,
            marketId: canonical.marketId
        };
        await db.ref(`assessment_proofs/${assessmentId}`).set(proofData);
        firebase_functions_1.logger.info(`[AnchorAssessment] Proof stored for ${assessmentId}`);
        // Optionally store .ots file in Cloud Storage for backup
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
        catch (storageError) {
            // Non-fatal - proof is already in RTDB
            firebase_functions_1.logger.warn(`[AnchorAssessment] Storage backup failed: ${storageError.message}`);
        }
        res.json({
            ok: true,
            assessmentId,
            contentHash,
            otsSize: otsBytes.length,
            anchoredAt: proofData.anchoredAt
        });
    }
    catch (error) {
        firebase_functions_1.logger.error(`[AnchorAssessment] Error: ${error.message}`);
        // Non-blocking failure - assessment still exists, just not timestamped
        res.status(500).json({
            ok: false,
            error: error.message || 'Failed to anchor assessment'
        });
    }
});
/**
 * Anchor assessment automatically after deep assessment completes
 * This can be called from deep-assessment-v3.ts after saving
 */
async function anchorAssessmentInternal(assessmentId, assessment) {
    try {
        firebase_functions_1.logger.info(`[AnchorAssessment] Internal anchor for ${assessmentId}`);
        // Build canonical assessment
        const canonical = buildCanonicalAssessment(assessment, assessmentId);
        const canonicalJson = canonicalStringify(canonical);
        // Generate SHA-256 hash
        const contentHash = crypto
            .createHash('sha256')
            .update(canonicalJson)
            .digest('hex');
        // Create OpenTimestamps detached timestamp
        const OTS = getOpenTimestamps();
        const hashBytes = Buffer.from(contentHash, 'hex');
        const detached = OTS.DetachedTimestampFile.fromHash(new OTS.Ops.OpSHA256(), hashBytes);
        // Submit to OpenTimestamps calendar servers
        await OTS.stamp(detached);
        // Serialize proof
        const otsBytes = detached.serializeToBytes();
        const otsHex = Buffer.from(otsBytes).toString('hex');
        // Store proof
        const db = admin.database();
        await db.ref(`assessment_proofs/${assessmentId}`).set({
            algorithm: 'SHA256',
            contentHash,
            ots: otsHex,
            canonicalJson,
            anchoredAt: Date.now(),
            verified: false,
            assessmentId,
            region: canonical.region,
            marketId: canonical.marketId
        });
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