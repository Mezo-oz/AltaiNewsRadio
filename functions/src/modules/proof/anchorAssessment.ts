/**
 * OpenTimestamps Assessment Anchoring
 * 
 * Cryptographically timestamps assessments for tamper-evident proof of existence.
 * Uses OpenTimestamps to anchor hashes to Bitcoin blockchain.
 * 
 * REFACTORED: Uses shared types from assessment-proof.ts
 * REFACTORED: Uses shared hash computation from assessment-hash.ts
 */

import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';

// Shared proof types and hash computation
import {
  AssessmentProofV1,
  createPendingProof,
} from '../assessment/assessment-proof';
import {
  computeAssessmentHash,
  SnapshotInput,
} from '../assessment/assessment-hash';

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
// INPUT NORMALIZATION
// ============================================================

/**
 * Normalize various input formats into SnapshotInput.
 * 
 * Handles both old format (from HTTP endpoint) and new format
 * (from internal calls).
 */
function normalizeToSnapshotInput(
  assessmentId: string,
  assessment: {
    region?: string;
    marketId?: string;
    probability?: number;
    confidence?: string;
    confidenceDegraded?: boolean;
    degradationReason?: string;
    bluf?: string;
    keyDrivers?: string[];
    keyRisks?: string[];
    sourcesUsed?: Array<{ id: string } | string>;
    articlesUsed?: Array<{ id: string }>;
    modelVersion?: string;
    _version?: string;
    createdAt?: number;
    timestamp?: number;
  }
): SnapshotInput {
  // Parse region and marketId from assessmentId if not provided
  let region = assessment.region || '';
  let marketId = assessment.marketId || '';
  
  if (!region || !marketId) {
    const [parsedRegion, ...marketIdParts] = assessmentId.split('_');
    region = region || parsedRegion;
    marketId = marketId || marketIdParts.join('_');
  }
  
  // Normalize articles: handle both { id: string } and string formats
  let articlesUsed: Array<{ id: string }> = [];
  
  if (assessment.articlesUsed) {
    articlesUsed = assessment.articlesUsed;
  } else if (assessment.sourcesUsed) {
    articlesUsed = assessment.sourcesUsed.map(source => {
      if (typeof source === 'string') {
        // Legacy: source is a URL or ID string
        return { id: source };
      }
      return source;
    });
  }
  
  // Normalize confidence
  let confidence: 'high' | 'medium' | 'low' = 'low';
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
async function submitToOTS(contentHash: string): Promise<{ otsHex: string; otsBytes: Uint8Array }> {
  const OTS = getOpenTimestamps();
  
  const hashBytes = Buffer.from(contentHash, 'hex');
  const detached = OTS.DetachedTimestampFile.fromHash(
    new OTS.Ops.OpSHA256(),
    hashBytes
  );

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
async function storeProof(proof: AssessmentProofV1): Promise<void> {
  const db = admin.database();
  
  // Store at canonical path
  await db.ref(`assessment_proofs/${proof.assessmentId}`).set(proof);
}

/**
 * Backup .ots file to Cloud Storage (non-critical).
 */
async function backupOtsFile(
  assessmentId: string,
  otsBytes: Uint8Array,
  contentHash: string
): Promise<void> {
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
  } catch (error: any) {
    // Non-fatal - proof is already in RTDB
    logger.warn(`[AnchorAssessment] Storage backup failed: ${error.message}`);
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

      // Normalize input and compute hash
      const snapshotInput = normalizeToSnapshotInput(assessmentId, assessment);
      const { hash: contentHash, canonicalJson } = computeAssessmentHash(snapshotInput);
      
      logger.info(`[AnchorAssessment] Content hash: ${contentHash.substring(0, 16)}...`);

      // Submit to OpenTimestamps
      const { otsHex, otsBytes } = await submitToOTS(contentHash);
      logger.info(`[AnchorAssessment] OTS proof size: ${otsBytes.length} bytes`);

      // Create proof record
      const proof = createPendingProof({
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
      logger.info(`[AnchorAssessment] Proof stored for ${assessmentId}`);

      // Backup to Cloud Storage (non-blocking)
      backupOtsFile(assessmentId, otsBytes, contentHash).catch(() => {});

      res.json({
        ok: true,
        assessmentId,
        contentHash,
        otsSize: otsBytes.length,
        anchoredAt: proof.anchoredAt
      });

    } catch (error: any) {
      logger.error(`[AnchorAssessment] Error: ${error.message}`);
      
      res.status(500).json({
        ok: false,
        error: error.message || 'Failed to anchor assessment'
      });
    }
  }
);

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
export async function anchorAssessmentInternal(
  assessmentId: string, 
  assessment: {
    region?: string;
    marketId?: string;
    probability?: number;
    confidence?: string;
    confidenceDegraded?: boolean;
    degradationReason?: string;
    bluf?: string;
    keyDrivers?: string[];
    keyRisks?: string[];
    sourcesUsed?: Array<{ id: string } | string>;
    articlesUsed?: Array<{ id: string }>;
    modelVersion?: string;
    _version?: string;
    createdAt?: number;
    timestamp?: number;
  }
): Promise<{ ok: boolean; contentHash?: string; error?: string }> {
  try {
    logger.info(`[AnchorAssessment] Internal anchor for ${assessmentId}`);

    // Normalize input and compute hash
    const snapshotInput = normalizeToSnapshotInput(assessmentId, assessment);
    const { hash: contentHash, canonicalJson } = computeAssessmentHash(snapshotInput);

    // Submit to OpenTimestamps
    const { otsHex } = await submitToOTS(contentHash);

    // Create and store proof
    const proof = createPendingProof({
      assessmentId,
      contentHash,
      canonicalJson,
      region: snapshotInput.region,
      marketId: snapshotInput.marketId,
    });
    proof.ots = otsHex;

    await storeProof(proof);

    logger.info(`[AnchorAssessment] Internal anchor complete: ${contentHash.substring(0, 16)}...`);

    return { ok: true, contentHash };

  } catch (error: any) {
    logger.error(`[AnchorAssessment] Internal anchor failed: ${error.message}`);
    // Non-blocking - return error but don't throw
    return { ok: false, error: error.message };
  }
}
