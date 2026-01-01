/**
 * OpenTimestamps Integration for Deep Assessment V4
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * TRUST MODEL
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * This module provides cryptographic timestamping of assessment commitments.
 * 
 * PURPOSE:
 * Prove that a forecast existed at or before a given time, preventing
 * retroactive modification of predictions after outcomes are known.
 * 
 * WHAT WE TIMESTAMP:
 * A deterministic "commitment payload" containing ONLY:
 * - marketId, region, deadline
 * - Final clamped probability
 * - Archetype and assessment type
 * - Break conditions met
 * - Hash of full Phase 1 audit
 * 
 * WHAT WE DO NOT TIMESTAMP:
 * - Prose/narrative (Phase 2 output)
 * - Raw LLM output
 * - OSINT packets
 * - Any mutable or UI-rendered content
 * 
 * FLOW:
 * 1. Phase 1 completes → probability locked
 * 2. Commitment payload created from Phase 1 output
 * 3. SHA-256 hash computed
 * 4. Hash submitted to OpenTimestamps (async, non-blocking)
 * 5. Proof stored in Firebase
 * 6. Badge reflects status: pending → verified
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import * as crypto from 'crypto';
import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';

const logger = functions.logger;

// Get database reference (admin SDK should already be initialized by main index.ts)
function getDb() {
  return admin.database();
}

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * The commitment payload - ONLY deterministic, locked values
 * This is what gets hashed and timestamped
 */
export interface AssessmentCommitment {
  // Market identifiers
  marketId: string;
  region: string;
  deadline: string | null;
  
  // Locked probability (from Phase 1)
  probability: number;
  
  // Structural metadata
  confidenceBand: [number, number] | null;
  assessmentType: string;
  actorArchetype: string | null;
  
  // Break conditions
  breakConditionsMet: string[];
  
  // Hash of full Phase 1 audit (for verifiability)
  phase1AuditHash: string;
  
  // Timestamp of assessment creation
  createdAt: number;
}

/**
 * Proof metadata stored alongside assessment
 */
export interface TimestampProof {
  // The commitment hash that was timestamped
  commitmentHash: string;
  
  // The raw commitment payload (for verification)
  commitment: AssessmentCommitment;
  
  // OpenTimestamps status
  opentimestamps: {
    status: 'pending' | 'stamped' | 'failed';
    proofRef?: string;      // Storage path or IPFS hash
    proofBase64?: string;   // Base64-encoded .ots file (small)
    submittedAt: number;
    stampedAt?: number;
    error?: string;
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// COMMITMENT CREATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Create a deterministic commitment payload from Phase 1 results
 * 
 * IMPORTANT: This must be called AFTER Phase 1 completes
 * The commitment captures the locked probability before Phase 2 prose generation
 */
export function createCommitmentPayload(
  marketId: string,
  region: string,
  deadline: string | null,
  phase1Result: {
    clampedProbability: number;
    assessmentType: string;
    actorArchetype: string | null;
    confidenceBand: [number, number] | null;
    breakConditionsMet: string[];
  },
  phase1AuditHash: string
): AssessmentCommitment {
  return {
    marketId,
    region,
    deadline,
    probability: phase1Result.clampedProbability,
    confidenceBand: phase1Result.confidenceBand,
    assessmentType: phase1Result.assessmentType,
    actorArchetype: phase1Result.actorArchetype,
    breakConditionsMet: phase1Result.breakConditionsMet,
    phase1AuditHash,
    createdAt: Date.now()
  };
}

/**
 * Create canonical JSON string with stable key ordering
 * This ensures the same payload always produces the same hash
 */
function canonicalize(obj: any): string {
  return JSON.stringify(obj, Object.keys(obj).sort());
}

/**
 * Compute SHA-256 hash of commitment payload
 */
export function hashCommitment(commitment: AssessmentCommitment): string {
  const canonical = canonicalize(commitment);
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

// ═══════════════════════════════════════════════════════════════════════════════
// OPENTIMESTAMPS SUBMISSION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Submit hash to OpenTimestamps public calendars
 * 
 * This is a fire-and-forget operation - it should not block assessment publishing
 * The proof will be upgraded to Bitcoin-anchored over time (usually ~24 hours)
 * 
 * NOTE: Using HTTP API to public calendars. For production, consider running
 * your own calendar server or using a dedicated timestamping service.
 */
async function submitToOpenTimestamps(hashHex: string): Promise<{
  success: boolean;
  proofBase64?: string;
  error?: string;
}> {
  try {
    // Convert hex hash to binary
    const hashBytes = Buffer.from(hashHex, 'hex');
    
    // OpenTimestamps public calendar endpoints
    const calendars = [
      'https://a.pool.opentimestamps.org',
      'https://b.pool.opentimestamps.org',
      'https://a.pool.eternitywall.com'
    ];
    
    // Try each calendar until one succeeds
    for (const calendar of calendars) {
      try {
        const response = await fetch(`${calendar}/digest`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/vnd.opentimestamps.v1'
          },
          body: hashBytes
        });
        
        if (response.ok) {
          const proofBuffer = await response.arrayBuffer();
          const proofBase64 = Buffer.from(proofBuffer).toString('base64');
          
          logger.info(`[OTS] Successfully submitted to ${calendar}`);
          return { success: true, proofBase64 };
        }
      } catch (calendarError) {
        logger.warn(`[OTS] Calendar ${calendar} failed:`, calendarError);
        continue;
      }
    }
    
    return { success: false, error: 'All calendars failed' };
    
  } catch (error) {
    logger.error('[OTS] Submission error:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Unknown error' 
    };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN TIMESTAMPING FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Timestamp an assessment commitment
 * 
 * Call this AFTER Phase 1 completes, BEFORE or DURING Phase 2
 * 
 * This function:
 * 1. Creates the commitment payload
 * 2. Computes the hash
 * 3. Submits to OpenTimestamps (async)
 * 4. Stores proof metadata in Firebase
 * 
 * IMPORTANT: This is non-blocking. Assessment publishes regardless of timestamp success.
 */
export async function timestampAssessmentCommitment(
  marketId: string,
  region: string,
  deadline: string | null,
  phase1Result: {
    clampedProbability: number;
    assessmentType: string;
    actorArchetype: string | null;
    confidenceBand: [number, number] | null;
    breakConditionsMet: string[];
  },
  phase1AuditHash: string
): Promise<TimestampProof> {
  
  // 1. Create commitment payload
  const commitment = createCommitmentPayload(
    marketId,
    region,
    deadline,
    phase1Result,
    phase1AuditHash
  );
  
  // 2. Compute hash
  const commitmentHash = hashCommitment(commitment);
  
  logger.info(`[OTS] Timestamping assessment ${marketId} with hash ${commitmentHash.slice(0, 16)}...`);
  
  // 3. Submit to OpenTimestamps (non-blocking)
  const otsResult = await submitToOpenTimestamps(commitmentHash);
  
  // 4. Create proof metadata
  const proof: TimestampProof = {
    commitmentHash,
    commitment,
    opentimestamps: {
      status: otsResult.success ? 'pending' : 'failed',
      proofBase64: otsResult.proofBase64,
      submittedAt: Date.now(),
      error: otsResult.error
    }
  };
  
  // 5. Store in Firebase (under assessment path)
  try {
    const db = getDb();
    await db.ref(`assessmentProofs/${region}/${marketId}`).set(proof);
    logger.info(`[OTS] Stored proof for ${marketId}`);
  } catch (storeError) {
    logger.error(`[OTS] Failed to store proof for ${marketId}:`, storeError);
    // Don't throw - timestamping failure should not break assessment
  }
  
  return proof;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROOF STATUS API (for VerificationBadge)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Get proof status for an assessment
 * Called by the getProofStatus Cloud Function
 */
export async function getProofStatus(
  region: string,
  marketId: string
): Promise<{
  ok: boolean;
  status: 'pending' | 'verified' | 'unavailable';
  commitmentHash?: string;
  stampedAt?: number;
}> {
  try {
    const db = getDb();
    const snap = await db.ref(`assessmentProofs/${region}/${marketId}`).once('value');
    
    if (!snap.exists()) {
      return { ok: true, status: 'unavailable' };
    }
    
    const proof = snap.val() as TimestampProof;
    
    // Map OTS status to badge status
    let status: 'pending' | 'verified' | 'unavailable';
    if (proof.opentimestamps.status === 'stamped') {
      status = 'verified';
    } else if (proof.opentimestamps.status === 'pending') {
      status = 'pending';
    } else {
      status = 'unavailable';
    }
    
    return {
      ok: true,
      status,
      commitmentHash: proof.commitmentHash,
      stampedAt: proof.opentimestamps.stampedAt
    };
    
  } catch (error) {
    logger.error('[OTS] Error fetching proof status:', error);
    return { ok: false, status: 'unavailable' };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROOF UPGRADE (Background Job)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Upgrade pending proofs to Bitcoin-anchored
 * 
 * This should run as a scheduled Cloud Function (e.g., every 6 hours)
 * OpenTimestamps proofs start as calendar timestamps and get upgraded
 * to Bitcoin-anchored after ~1-2 Bitcoin blocks (~20 min to 2 hours)
 * 
 * TODO: Implement upgrade logic using opentimestamps-client
 */
export async function upgradePendingProofs(): Promise<void> {
  // Implementation would:
  // 1. Query all proofs with status: 'pending'
  // 2. For each, attempt to upgrade using OTS client
  // 3. If upgraded, update status to 'stamped' and store stampedAt
  
  logger.info('[OTS] Proof upgrade job - not yet implemented');
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

export {
  canonicalize,
  submitToOpenTimestamps
};

// ═══════════════════════════════════════════════════════════════════════════════
// CLOUD FUNCTION: getProofStatus
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * HTTP Cloud Function to get proof status for VerificationBadge
 * 
 * Query params:
 * - region: string (required)
 * - marketId: string (required)
 * 
 * OR for backwards compatibility:
 * - assessmentId: string (format: "region/marketId")
 */
export const getProofStatusFunction = functions.https.onRequest(async (req, res) => {
  // CORS
  res.set('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') {
    res.set('Access-Control-Allow-Methods', 'GET');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).send('');
    return;
  }
  
  try {
    let region: string;
    let marketId: string;
    
    // Support both query formats
    if (req.query.assessmentId) {
      // Format: "region/marketId"
      const parts = (req.query.assessmentId as string).split('/');
      if (parts.length !== 2) {
        res.status(400).json({ ok: false, error: 'Invalid assessmentId format' });
        return;
      }
      [region, marketId] = parts;
    } else if (req.query.region && req.query.marketId) {
      region = req.query.region as string;
      marketId = req.query.marketId as string;
    } else {
      res.status(400).json({ ok: false, error: 'Missing region/marketId or assessmentId' });
      return;
    }
    
    const result = await getProofStatus(region, marketId);
    res.json(result);
    
  } catch (error) {
    logger.error('[getProofStatus] Error:', error);
    res.status(500).json({ ok: false, status: 'unavailable' });
  }
});