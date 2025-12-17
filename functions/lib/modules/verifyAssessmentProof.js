"use strict";
/**
 * OpenTimestamps Proof Verification
 *
 * Scheduled function that checks unverified proofs for Bitcoin confirmation.
 * Updates proof status when anchoring is complete.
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
exports.getProofStatus = exports.verifyProofsManual = exports.verifyAssessmentProofs = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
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
 * Verify a single proof against Bitcoin
 */
async function verifyProof(assessmentId, proof) {
    try {
        const OTS = getOpenTimestamps();
        // Deserialize OTS proof
        const otsBytes = Buffer.from(proof.ots, 'hex');
        const detached = OTS.DetachedTimestampFile.deserialize(otsBytes);
        // Verify against Bitcoin
        // This checks if the timestamp has been anchored to a Bitcoin block
        const verifyResult = await OTS.verify(detached);
        if (verifyResult) {
            // Extract attestation details
            const attestations = [];
            let blockHeight;
            let blockTime;
            // Parse attestations from the timestamp
            if (detached.timestamp && detached.timestamp.allAttestations) {
                for (const attestation of detached.timestamp.allAttestations()) {
                    if (attestation._TAG === 'BitcoinBlockHeaderAttestation') {
                        blockHeight = attestation.height;
                        attestations.push({
                            type: 'bitcoin',
                            blockHeight: attestation.height
                        });
                    }
                    else if (attestation._TAG === 'PendingAttestation') {
                        attestations.push({
                            type: 'pending',
                            uri: attestation.uri
                        });
                    }
                }
            }
            // If we have a block height, the proof is verified
            if (blockHeight !== undefined) {
                return {
                    verified: true,
                    blockHeight,
                    blockTime: blockTime || Date.now(),
                    attestations
                };
            }
        }
        // Not yet verified (still pending)
        return { verified: false };
    }
    catch (error) {
        firebase_functions_1.logger.warn(`[VerifyProof] Error verifying ${assessmentId}: ${error.message}`);
        return { verified: false };
    }
}
/**
 * Scheduled verification - runs every 6 hours
 * Checks all unverified proofs for Bitcoin confirmation
 */
exports.verifyAssessmentProofs = (0, scheduler_1.onSchedule)({
    schedule: 'every 6 hours',
    memory: '512MiB',
    timeoutSeconds: 300
}, async (event) => {
    firebase_functions_1.logger.info('[VerifyProofs] Starting scheduled verification');
    const db = admin.database();
    try {
        // Get all unverified proofs
        const snapshot = await db.ref('assessment_proofs')
            .orderByChild('verified')
            .equalTo(false)
            .once('value');
        const proofs = snapshot.val();
        if (!proofs) {
            firebase_functions_1.logger.info('[VerifyProofs] No unverified proofs found');
            return;
        }
        const assessmentIds = Object.keys(proofs);
        firebase_functions_1.logger.info(`[VerifyProofs] Checking ${assessmentIds.length} unverified proofs`);
        let verified = 0;
        let pending = 0;
        let errors = 0;
        for (const assessmentId of assessmentIds) {
            const proof = proofs[assessmentId];
            // Skip if too recent (< 1 hour old) - Bitcoin needs time
            const age = Date.now() - proof.anchoredAt;
            if (age < 60 * 60 * 1000) {
                pending++;
                continue;
            }
            try {
                const result = await verifyProof(assessmentId, proof);
                if (result.verified) {
                    // Update proof with verification data
                    await db.ref(`assessment_proofs/${assessmentId}`).update({
                        verified: true,
                        verifiedAt: Date.now(),
                        bitcoinBlockHeight: result.blockHeight,
                        bitcoinBlockTime: result.blockTime,
                        attestations: result.attestations
                    });
                    firebase_functions_1.logger.info(`[VerifyProofs] Verified ${assessmentId} at block ${result.blockHeight}`);
                    verified++;
                }
                else {
                    pending++;
                }
            }
            catch (error) {
                firebase_functions_1.logger.warn(`[VerifyProofs] Error checking ${assessmentId}: ${error.message}`);
                errors++;
            }
            // Small delay to avoid rate limiting
            await new Promise(resolve => setTimeout(resolve, 500));
        }
        firebase_functions_1.logger.info(`[VerifyProofs] Complete: ${verified} verified, ${pending} pending, ${errors} errors`);
        // Update system status
        await db.ref('system/proofVerification').set({
            lastRun: Date.now(),
            checked: assessmentIds.length,
            verified,
            pending,
            errors
        });
    }
    catch (error) {
        firebase_functions_1.logger.error(`[VerifyProofs] Fatal error: ${error.message}`);
    }
});
/**
 * Manual trigger for proof verification (for testing)
 */
exports.verifyProofsManual = (0, https_1.onRequest)({
    memory: '512MiB',
    timeoutSeconds: 300,
    cors: true
}, async (req, res) => {
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    firebase_functions_1.logger.info('[VerifyProofs] Manual trigger');
    const db = admin.database();
    try {
        // Get specific assessment or all unverified
        const { assessmentId } = req.body || {};
        if (assessmentId) {
            // Verify single proof
            const snapshot = await db.ref(`assessment_proofs/${assessmentId}`).once('value');
            const proof = snapshot.val();
            if (!proof) {
                res.status(404).json({ ok: false, error: 'Proof not found' });
                return;
            }
            const result = await verifyProof(assessmentId, proof);
            if (result.verified) {
                await db.ref(`assessment_proofs/${assessmentId}`).update({
                    verified: true,
                    verifiedAt: Date.now(),
                    bitcoinBlockHeight: result.blockHeight,
                    bitcoinBlockTime: result.blockTime,
                    attestations: result.attestations
                });
            }
            res.json(Object.assign({ ok: true, assessmentId }, result));
        }
        else {
            // Verify all unverified
            const snapshot = await db.ref('assessment_proofs')
                .orderByChild('verified')
                .equalTo(false)
                .once('value');
            const proofs = snapshot.val();
            if (!proofs) {
                res.json({ ok: true, message: 'No unverified proofs', verified: 0 });
                return;
            }
            let verified = 0;
            let pending = 0;
            for (const id of Object.keys(proofs)) {
                const proof = proofs[id];
                const result = await verifyProof(id, proof);
                if (result.verified) {
                    await db.ref(`assessment_proofs/${id}`).update({
                        verified: true,
                        verifiedAt: Date.now(),
                        bitcoinBlockHeight: result.blockHeight,
                        bitcoinBlockTime: result.blockTime,
                        attestations: result.attestations
                    });
                    verified++;
                }
                else {
                    pending++;
                }
            }
            res.json({ ok: true, verified, pending });
        }
    }
    catch (error) {
        firebase_functions_1.logger.error(`[VerifyProofs] Error: ${error.message}`);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Get proof status for an assessment
 */
exports.getProofStatus = (0, https_1.onRequest)({
    memory: '128MiB',
    timeoutSeconds: 30,
    cors: true
}, async (req, res) => {
    var _a;
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const assessmentId = req.query.assessmentId || ((_a = req.body) === null || _a === void 0 ? void 0 : _a.assessmentId);
    if (!assessmentId) {
        res.status(400).json({ ok: false, error: 'Missing assessmentId' });
        return;
    }
    try {
        const db = admin.database();
        const snapshot = await db.ref(`assessment_proofs/${assessmentId}`).once('value');
        const proof = snapshot.val();
        if (!proof) {
            res.json({
                ok: true,
                status: 'unavailable',
                message: 'No proof found for this assessment'
            });
            return;
        }
        res.json({
            ok: true,
            status: proof.verified ? 'verified' : 'pending',
            contentHash: proof.contentHash,
            algorithm: proof.algorithm,
            anchoredAt: proof.anchoredAt,
            verified: proof.verified,
            verifiedAt: proof.verifiedAt,
            bitcoinBlockHeight: proof.bitcoinBlockHeight,
            bitcoinBlockTime: proof.bitcoinBlockTime
        });
    }
    catch (error) {
        firebase_functions_1.logger.error(`[GetProofStatus] Error: ${error.message}`);
        res.status(500).json({ ok: false, error: error.message });
    }
});
//# sourceMappingURL=verifyAssessmentProof.js.map