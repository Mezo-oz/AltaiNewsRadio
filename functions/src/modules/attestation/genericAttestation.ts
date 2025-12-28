import * as crypto from 'crypto';
import { logger, getDb } from '../unified-ingestion/context';

function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

/**
 * Write daily attestation for any ingestion category
 * 
 * Called at the end of each scheduler run.
 * Attestation path: /system/attestations/{category}/{YYYY-MM-DD}
 */
export async function writeIngestionAttestation(params: {
  category: string;           // e.g., 'wire', 'news', 'analysis', 'isw'
  runner: string;             // e.g., 'scheduledWireIngestion'
  method: string;             // e.g., 'rss', 'list', 'mtproto'
  articlesIngested: number;
  sourcesAttempted: number;
  sourcesSucceeded: number;
  sectionsFailed?: string[];  // Optional, for ISW-style attestations
  coverageRatio?: number;     // Optional, for analysis sources
}): Promise<void> {
  const db = getDb();
  const today = new Date().toISOString().split('T')[0];
  const now = Date.now();

  const {
    category,
    runner,
    method,
    articlesIngested,
    sourcesAttempted,
    sourcesSucceeded,
    coverageRatio
  } = params;

  // ─────────────────────────────────────────────
  // BUILD ATTESTATION
  // ─────────────────────────────────────────────
  const attestationInput = {
    date: today,
    runner,
    method,
    articlesIngested,
    sourcesAttempted,
    sourcesSucceeded,
    ...(coverageRatio !== undefined && { coverageRatio })
  };

  const hash = sha256(JSON.stringify(attestationInput));

  // ─────────────────────────────────────────────
  // CORRECT STATUS LOGIC
  // ─────────────────────────────────────────────
  let status: 'success' | 'low_coverage' | 'failed';

  if (articlesIngested > 0) {
    status = 'success';
  } else if (sourcesSucceeded > 0) {
    status = 'low_coverage';
  } else {
    status = 'failed';
  }

  // Override for analysis sources with coverage tracking
  if (coverageRatio !== undefined && coverageRatio < 0.5 && status === 'success') {
    status = 'low_coverage';
  }

  // ─────────────────────────────────────────────
  // WRITE ATTESTATION
  // ─────────────────────────────────────────────
  await db
    .ref(`system/attestations/${category}/${today}`)
    .set({
      ...attestationInput,
      hash: `sha256:${hash}`,
      status,
      generatedAt: now
    });

  logger.info(`[Attestation:${category}] Written`, {
    date: today,
    status,
    articlesIngested,
    sourcesSucceeded,
    hash: hash.slice(0, 12)
  });
}