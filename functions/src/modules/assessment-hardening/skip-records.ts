/**
 * ASSESSMENT HARDENING - SKIP RECORDS
 * 
 * Records skipped assessments for ops visibility.
 * 
 * @version 1.0.0
 */

import { getDb } from '../../utils';
import { logger } from 'firebase-functions';
import {
  EligibilityCheckResult,
  EligibilitySkipReason,
  AssessmentSkipRecord
} from './types-eligibility';

// ═══════════════════════════════════════════════════════════════════════════════
// WRITE SKIP RECORD
// ═══════════════════════════════════════════════════════════════════════════════

export async function writeSkipRecord(
  marketId: string,
  country: string,
  eligibility: EligibilityCheckResult
): Promise<void> {
  try {
    const db = getDb();
    
    let skipReason: EligibilitySkipReason = 'LOW_EVIDENCE_MASS';
    if (eligibility.eligibilityReason.includes('No recent')) {
      skipReason = 'NO_RECENT_PACKETS';
    } else if (eligibility.eligibilityReason.includes('Single source')) {
      skipReason = 'SINGLE_SOURCE_ONLY';
    } else if (eligibility.eligibilityReason.includes('Fallback limit')) {
      skipReason = 'FALLBACK_LIMIT_REACHED';
    } else if (eligibility.eligibilityReason.includes('paused')) {
      skipReason = 'MARKET_PAUSED';
    } else if (eligibility.eligibilityReason.includes('disabled')) {
      skipReason = 'POLICY_DISABLED';
    }
    
    const retryable = ['FALLBACK_LIMIT_REACHED', 'NO_RECENT_PACKETS'].includes(skipReason);
    
    const skipRecord: AssessmentSkipRecord = {
      status: 'skipped',
      skipReason,
      skipReasonDetail: eligibility.eligibilityReason,
      eligibility: eligibility.eligibilityMetrics,
      createdAt: new Date().toISOString(),
      marketId,
      country,
      retryable,
      retryAfter: retryable ? new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString() : undefined
    };
    
    const path = `assessment_skips/${marketId}/${Date.now()}`;
    await db.ref(path).set(skipRecord);
    
    logger.info(`[SkipRecords] Written for ${marketId}: ${skipReason}`);
    
  } catch (error: any) {
    logger.error(`[SkipRecords] Failed to write: ${error.message}`);
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// READ SKIP RECORDS
// ═══════════════════════════════════════════════════════════════════════════════

export async function getSkipRecords(
  marketId: string,
  limit: number = 10
): Promise<AssessmentSkipRecord[]> {
  try {
    const db = getDb();
    const path = `assessment_skips/${marketId}`;
    
    const snapshot = await db.ref(path)
      .orderByKey()
      .limitToLast(limit)
      .once('value');
    
    if (!snapshot.exists()) return [];
    
    const records: AssessmentSkipRecord[] = [];
    snapshot.forEach((child: any) => {
      records.push(child.val());
    });
    
    return records.reverse();
    
  } catch (error: any) {
    logger.error(`[SkipRecords] Failed to get: ${error.message}`);
    return [];
  }
}

export async function countSkipsToday(marketId: string): Promise<number> {
  try {
    const db = getDb();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    
    const path = `assessment_skips/${marketId}`;
    const snapshot = await db.ref(path)
      .orderByKey()
      .startAt(todayStart.getTime().toString())
      .once('value');
    
    if (!snapshot.exists()) return 0;
    
    let count = 0;
    snapshot.forEach(() => { count++; });
    return count;
    
  } catch {
    return 0;
  }
}
