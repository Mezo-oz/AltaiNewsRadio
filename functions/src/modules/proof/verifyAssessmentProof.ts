/**
 * OpenTimestamps Proof Verification
 * 
 * Scheduled function that checks unverified proofs for Bitcoin confirmation.
 * Updates proof status when anchoring is complete.
 * 
 * REFACTORED: Uses shared types from assessment-proof.ts
 */

import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';

// Shared proof types
import {
  AssessmentProofV1,
  Attestation,
  isAssessmentProofV1,
  migrateLegacyProof,
} from '../assessment/assessment-proof';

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

// ============================================================
// PROOF VERIFICATION
// ============================================================

interface VerifyResult {
  verified: boolean;
  blockHeight?: number;
  blockTime?: number;
  attestations?: Attestation[];
}

/**
 * Verify a single proof against Bitcoin.
 */
async function verifyProof(
  assessmentId: string, 
  proof: AssessmentProofV1
): Promise<VerifyResult> {
  try {
    if (!proof.ots) {
      return { verified: false };
    }
    
    const OTS = getOpenTimestamps();
    
    // Deserialize OTS proof
    const otsBytes = Buffer.from(proof.ots, 'hex');
    const detached = OTS.DetachedTimestampFile.deserialize(otsBytes);

    // Verify against Bitcoin
    const verifyResult = await OTS.verify(detached);

    if (verifyResult) {
      // Extract attestation details
      const attestations: Attestation[] = [];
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
 * Load proof from Firebase, migrating legacy format if needed.
 */
function loadProof(data: unknown, assessmentId: string): AssessmentProofV1 | null {
  if (!data || typeof data !== 'object') {
    return null;
  }
  
  // Check if already V1 format
  if (isAssessmentProofV1(data)) {
    return data;
  }
  
  // Migrate legacy format
  const legacy = data as Record<string, unknown>;
  if (typeof legacy.contentHash === 'string') {
    logger.warn(`[VerifyProof] Legacy proof detected for ${assessmentId} — hash structure differs, verification may fail`);
    return migrateLegacyProof({
      ...legacy,
      assessmentId,
      contentHash: legacy.contentHash,
    } as any);
  }
  
  return null;
}

/**
 * Update proof with verification result.
 */
async function updateProofVerification(
  assessmentId: string,
  result: VerifyResult
): Promise<void> {
  const db = admin.database();
  
  await db.ref(`assessment_proofs/${assessmentId}`).update({
    status: 'verified',
    verifiedAt: Date.now(),
    bitcoinBlockHeight: result.blockHeight || null,
    bitcoinBlockTime: result.blockTime || null,
    attestations: result.attestations || null,
    // Legacy field for backward compatibility
    verified: true,
  });
}

// ============================================================
// SCHEDULED VERIFICATION
// ============================================================

/**
 * Scheduled verification - runs every 6 hours.
 * Checks all unverified proofs for Bitcoin confirmation.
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
      // Get all pending proofs (check both old and new status fields)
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
        const proofData = proofs[assessmentId];
        const proof = loadProof(proofData, assessmentId);
        
        if (!proof) {
          errors++;
          continue;
        }

        // Skip if too recent (< 1 hour old) - Bitcoin needs time
        const age = Date.now() - proof.anchoredAt;
        if (age < 60 * 60 * 1000) {
          pending++;
          continue;
        }

        try {
          const result = await verifyProof(assessmentId, proof);

          if (result.verified) {
            await updateProofVerification(assessmentId, result);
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

// ============================================================
// MANUAL VERIFICATION ENDPOINT
// ============================================================

/**
 * Manual trigger for proof verification (for testing).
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
      const { assessmentId } = req.body || {};

      if (assessmentId) {
        // Verify single proof
        const snapshot = await db.ref(`assessment_proofs/${assessmentId}`).once('value');
        const proofData = snapshot.val();
        const proof = loadProof(proofData, assessmentId);

        if (!proof) {
          res.status(404).json({ ok: false, error: 'Proof not found' });
          return;
        }

        const result = await verifyProof(assessmentId, proof);

        if (result.verified) {
          await updateProofVerification(assessmentId, result);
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
          const proof = loadProof(proofs[id], id);
          if (!proof) continue;
          
          const result = await verifyProof(id, proof);

          if (result.verified) {
            await updateProofVerification(id, result);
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

// ============================================================
// STATUS ENDPOINT
// ============================================================

/**
 * Get proof status for an assessment.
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
      const proofData = snapshot.val();

      if (!proofData) {
        res.json({
          ok: true,
          status: 'unavailable',
          message: 'No proof found for this assessment'
        });
        return;
      }

      const proof = loadProof(proofData, assessmentId as string);
      
      if (!proof) {
        res.json({
          ok: true,
          status: 'unavailable',
          message: 'Invalid proof format'
        });
        return;
      }

      res.json({
        ok: true,
        schemaVersion: proof.schemaVersion,
        status: proof.status,
        contentHash: proof.contentHash,
        algorithm: proof.algorithm,
        anchoredAt: proof.anchoredAt,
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
