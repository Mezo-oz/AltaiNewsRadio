/**
 * OpenTimestamps Assessment Anchoring
 * 
 * Cryptographically timestamps assessments for tamper-evident proof of existence.
 * Uses OpenTimestamps to anchor hashes to Bitcoin blockchain.
 */

import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';
import * as crypto from 'crypto';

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
 * Canonical assessment structure for hashing
 * Deterministic key ordering is critical for reproducible hashes
 */
interface CanonicalAssessment {
  assessmentId: string;
  region: string;
  marketId: string;
  finalProbability: number;
  bluf: string;
  keyDrivers: string[];
  keyRisks: string[];
  sourcesUsed: string[];
  modelVersion: string;
  createdAt: number;
}

/**
 * Build canonical JSON with deterministic key ordering
 * This ensures the same assessment always produces the same hash
 */
function buildCanonicalAssessment(assessment: any, assessmentId: string): CanonicalAssessment {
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
function canonicalStringify(obj: any): string {
  return JSON.stringify(obj, Object.keys(obj).sort());
}

/**
 * Anchor an assessment with OpenTimestamps
 * Called after assessment is written to Firebase
 */
export const anchorAssessment = onRequest(
  {
    memory: '256MiB',
    timeoutSeconds: 60,
    cors: true
  },
  async (req, res) => {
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

      logger.info(`[AnchorAssessment] Starting anchor for ${assessmentId}`);

      // Build canonical assessment
      const canonical = buildCanonicalAssessment(assessment, assessmentId);
      const canonicalJson = canonicalStringify(canonical);
      
      logger.info(`[AnchorAssessment] Canonical JSON length: ${canonicalJson.length}`);

      // Generate SHA-256 hash
      const contentHash = crypto
        .createHash('sha256')
        .update(canonicalJson)
        .digest('hex');

      logger.info(`[AnchorAssessment] Content hash: ${contentHash.substring(0, 16)}...`);

      // Create OpenTimestamps detached timestamp
      const OTS = getOpenTimestamps();
      const hashBytes = Buffer.from(contentHash, 'hex');
      const detached = OTS.DetachedTimestampFile.fromHash(
        new OTS.Ops.OpSHA256(),
        hashBytes
      );

      // Submit to OpenTimestamps calendar servers
      // This is non-blocking - Bitcoin anchoring happens later
      await OTS.stamp(detached);

      // Serialize proof to hex
      const otsBytes = detached.serializeToBytes();
      const otsHex = Buffer.from(otsBytes).toString('hex');

      logger.info(`[AnchorAssessment] OTS proof size: ${otsBytes.length} bytes`);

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

      logger.info(`[AnchorAssessment] Proof stored for ${assessmentId}`);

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
        logger.info(`[AnchorAssessment] OTS file backed up to Storage`);
      } catch (storageError: any) {
        // Non-fatal - proof is already in RTDB
        logger.warn(`[AnchorAssessment] Storage backup failed: ${storageError.message}`);
      }

      res.json({
        ok: true,
        assessmentId,
        contentHash,
        otsSize: otsBytes.length,
        anchoredAt: proofData.anchoredAt
      });

    } catch (error: any) {
      logger.error(`[AnchorAssessment] Error: ${error.message}`);
      
      // Non-blocking failure - assessment still exists, just not timestamped
      res.status(500).json({
        ok: false,
        error: error.message || 'Failed to anchor assessment'
      });
    }
  }
);

/**
 * Anchor assessment automatically after deep assessment completes
 * This can be called from deep-assessment-v3.ts after saving
 */
export async function anchorAssessmentInternal(
  assessmentId: string, 
  assessment: any
): Promise<{ ok: boolean; contentHash?: string; error?: string }> {
  try {
    logger.info(`[AnchorAssessment] Internal anchor for ${assessmentId}`);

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
    const detached = OTS.DetachedTimestampFile.fromHash(
      new OTS.Ops.OpSHA256(),
      hashBytes
    );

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

    logger.info(`[AnchorAssessment] Internal anchor complete: ${contentHash.substring(0, 16)}...`);

    return { ok: true, contentHash };

  } catch (error: any) {
    logger.error(`[AnchorAssessment] Internal anchor failed: ${error.message}`);
    // Non-blocking - return error but don't throw
    return { ok: false, error: error.message };
  }
}