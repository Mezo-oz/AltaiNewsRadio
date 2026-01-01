/**
 * OpenTimestamps Proof Verification
 * 
 * Scheduled function that checks unverified proofs for Bitcoin confirmation.
 * Updates proof status when anchoring is complete.
 */

import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';

// Initialize admin if needed
if (!admin.apps.length) {
  admin.initializeApp();
}

// OpenTimestamps library - lazy loaded to avoid deployment timeout
let OpenTimestamps: any = null;

function getOpenTimestamps() {
  if (!OpenTimestamps) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    OpenTimestamps = require('opentimestamps');
  }
  return OpenTimestamps;
}

/**
 * Proof status from Firebase
 */
interface AssessmentProof {
  algorithm: string;
  contentHash: string;
  ots: string;
  canonicalJson?: string;
  anchoredAt: number;
  verified: boolean;
  verifiedAt?: number;
  bitcoinBlockHeight?: number;
  bitcoinBlockTime?: number;
  attestations?: any[];
  assessmentId: string;
  region?: string;
  marketId?: string;
}

/**
 * Verify a single proof against Bitcoin
 */
async function verifyProof(
  assessmentId: string, 
  proof: AssessmentProof
): Promise<{ verified: boolean; blockHeight?: number; blockTime?: number; attestations?: any[] }> {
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
      const attestations: any[] = [];
      let blockHeight: number | undefined;
      let blockTime: number | undefined;

      // Parse attestations from the timestamp
      if (detached.timestamp && detached.timestamp.allAttestations) {
        for (const attestation of detached.timestamp.allAttestations()) {
          if (attestation._TAG === 'BitcoinBlockHeaderAttestation') {
            blockHeight = attestation.height;
            attestations.push({
              type: 'bitcoin',
              blockHeight: attestation.height
            });
          } else if (attestation._TAG === 'PendingAttestation') {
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

  } catch (error: any) {
    logger.warn(`[VerifyProof] Error verifying ${assessmentId}: ${error.message}`);
    return { verified: false };
  }
}

/**
 * Scheduled verification - runs every 6 hours
 * Checks all unverified proofs for Bitcoin confirmation
 */
export const verifyAssessmentProofs = onSchedule(
  {
    schedule: 'every 6 hours',
    memory: '512MiB',
    timeoutSeconds: 300
  },
  async (event) => {
    logger.info('[VerifyProofs] Starting scheduled verification');

    const db = admin.database();
    
    try {
      // Get all unverified proofs
      const snapshot = await db.ref('assessment_proofs')
        .orderByChild('verified')
        .equalTo(false)
        .once('value');

      const proofs = snapshot.val();

      if (!proofs) {
        logger.info('[VerifyProofs] No unverified proofs found');
        return;
      }

      const assessmentIds = Object.keys(proofs);
      logger.info(`[VerifyProofs] Checking ${assessmentIds.length} unverified proofs`);

      let verified = 0;
      let pending = 0;
      let errors = 0;

      for (const assessmentId of assessmentIds) {
        const proof = proofs[assessmentId] as AssessmentProof;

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

            logger.info(`[VerifyProofs] Verified ${assessmentId} at block ${result.blockHeight}`);
            verified++;
          } else {
            pending++;
          }
        } catch (error: any) {
          logger.warn(`[VerifyProofs] Error checking ${assessmentId}: ${error.message}`);
          errors++;
        }

        // Small delay to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      logger.info(`[VerifyProofs] Complete: ${verified} verified, ${pending} pending, ${errors} errors`);

      // Update system status
      await db.ref('system/proofVerification').set({
        lastRun: Date.now(),
        checked: assessmentIds.length,
        verified,
        pending,
        errors
      });

    } catch (error: any) {
      logger.error(`[VerifyProofs] Fatal error: ${error.message}`);
    }
  }
);

/**
 * Manual trigger for proof verification (for testing)
 */
export const verifyProofsManual = onRequest(
  {
    memory: '512MiB',
    timeoutSeconds: 300,
    cors: true
  },
  async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }

    logger.info('[VerifyProofs] Manual trigger');

    const db = admin.database();
    
    try {
      // Get specific assessment or all unverified
      const { assessmentId } = req.body || {};

      if (assessmentId) {
        // Verify single proof
        const snapshot = await db.ref(`assessment_proofs/${assessmentId}`).once('value');
        const proof = snapshot.val() as AssessmentProof;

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

        res.json({
          ok: true,
          assessmentId,
          ...result
        });

      } else {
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
          const proof = proofs[id] as AssessmentProof;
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
          } else {
            pending++;
          }
        }

        res.json({ ok: true, verified, pending });
      }

    } catch (error: any) {
      logger.error(`[VerifyProofs] Error: ${error.message}`);
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

/**
 * Get proof status for an assessment
 */
export const getProofStatus = onRequest(
  {
    memory: '128MiB',
    timeoutSeconds: 30,
    cors: true
  },
  async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.status(204).send('');
      return;
    }

    const assessmentId = req.query.assessmentId || req.body?.assessmentId;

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

    } catch (error: any) {
      logger.error(`[GetProofStatus] Error: ${error.message}`);
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);