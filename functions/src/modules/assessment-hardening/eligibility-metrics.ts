/**
 * ASSESSMENT HARDENING - ELIGIBILITY METRICS
 * 
 * Functions for computing eligibility metrics from OSINT data.
 * 
 * @version 1.0.0
 */

import { getDb } from '../../utils';
import { logger } from 'firebase-functions';
import { ELIGIBILITY_THRESHOLDS } from './types-eligibility';

// ═══════════════════════════════════════════════════════════════════════════════
// PACKET COUNTING
// ═══════════════════════════════════════════════════════════════════════════════

export async function countRecentPackets(
  country: string,
  windowHours: number = ELIGIBILITY_THRESHOLDS.RECENT_WINDOW_HOURS
): Promise<{ count: number; oldestAgeHours: number; newestAgeHours: number }> {
  try {
    const db = getDb();
    const cutoffTime = Date.now() - (windowHours * 60 * 60 * 1000);
    
    const packetsRef = db.ref(`osint_packets/${country}/packets`);
    const snapshot = await packetsRef
      .orderByChild('timestamp')
      .startAt(cutoffTime)
      .once('value');
    
    if (!snapshot.exists()) {
      return { count: 0, oldestAgeHours: Infinity, newestAgeHours: Infinity };
    }
    
    let count = 0;
    let oldest = Date.now();
    let newest = 0;
    
    snapshot.forEach((child: any) => {
      count++;
      const ts = child.val().timestamp || 0;
      if (ts < oldest) oldest = ts;
      if (ts > newest) newest = ts;
    });
    
    const oldestAgeHours = (Date.now() - oldest) / (60 * 60 * 1000);
    const newestAgeHours = (Date.now() - newest) / (60 * 60 * 1000);
    
    return { count, oldestAgeHours, newestAgeHours };
    
  } catch (error: any) {
    logger.error(`[EligibilityMetrics] Failed to count packets: ${error.message}`);
    return { count: 0, oldestAgeHours: Infinity, newestAgeHours: Infinity };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE DIVERSITY
// ═══════════════════════════════════════════════════════════════════════════════

export async function computeSourceDiversity(
  country: string,
  windowHours: number = ELIGIBILITY_THRESHOLDS.RECENT_WINDOW_HOURS
): Promise<{ score: number; uniqueSources: number; totalPackets: number }> {
  try {
    const db = getDb();
    const cutoffTime = Date.now() - (windowHours * 60 * 60 * 1000);
    
    const packetsRef = db.ref(`osint_packets/${country}/packets`);
    const snapshot = await packetsRef
      .orderByChild('timestamp')
      .startAt(cutoffTime)
      .once('value');
    
    if (!snapshot.exists()) {
      return { score: 0, uniqueSources: 0, totalPackets: 0 };
    }
    
    const sources = new Set<string>();
    let totalPackets = 0;
    
    snapshot.forEach((child: any) => {
      totalPackets++;
      const source = child.val().source || child.val().channel;
      if (source) {
        sources.add(source);
      }
    });
    
    const uniqueSources = sources.size;
    
    let score = totalPackets > 0 ? uniqueSources / totalPackets : 0;
    if (uniqueSources >= 3) score = Math.min(1.0, score + 0.2);
    if (uniqueSources >= 5) score = Math.min(1.0, score + 0.1);
    
    return { score, uniqueSources, totalPackets };
    
  } catch (error: any) {
    logger.error(`[EligibilityMetrics] Failed to compute diversity: ${error.message}`);
    return { score: 0, uniqueSources: 0, totalPackets: 0 };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// EVIDENCE MASS
// ═══════════════════════════════════════════════════════════════════════════════

export function computeEvidenceMass(
  recentPacketCount: number,
  newestPacketAgeHours: number,
  sourceDiversityScore: number
): number {
  let packetScore = 0;
  if (recentPacketCount >= 10) packetScore = 0.5;
  else if (recentPacketCount >= 5) packetScore = 0.4;
  else if (recentPacketCount >= 3) packetScore = 0.3;
  else if (recentPacketCount >= 1) packetScore = 0.15;
  
  let recencyScore = 0;
  if (newestPacketAgeHours < 6) recencyScore = 0.3;
  else if (newestPacketAgeHours < 24) recencyScore = 0.2;
  else if (newestPacketAgeHours < 48) recencyScore = 0.1;
  
  const diversityScore = sourceDiversityScore * 0.2;
  
  return Math.min(1.0, packetScore + recencyScore + diversityScore);
}

export function wouldUseFallback(
  evidenceMassScore: number,
  recentPacketCount: number
): boolean {
  return evidenceMassScore < 0.4 || recentPacketCount < 3;
}

// ═══════════════════════════════════════════════════════════════════════════════
// POLICY HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

export async function getFallbackCountThisWeek(marketId: string): Promise<number> {
  try {
    const db = getDb();
    
    const now = new Date();
    const dayOfWeek = now.getDay();
    const diff = now.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
    const weekStart = new Date(now.setDate(diff));
    weekStart.setHours(0, 0, 0, 0);
    
    const assessmentsRef = db.ref(`assessments/${marketId}`);
    const snapshot = await assessmentsRef
      .orderByChild('timestamp')
      .startAt(weekStart.getTime())
      .once('value');
    
    if (!snapshot.exists()) return 0;
    
    let fallbackCount = 0;
    snapshot.forEach((child: any) => {
      if (child.val().usedFallback) fallbackCount++;
    });
    
    return fallbackCount;
    
  } catch (error: any) {
    logger.error(`[EligibilityMetrics] Failed to get fallback count: ${error.message}`);
    return 0;
  }
}

export async function getHoursSinceLastAssessment(marketId: string): Promise<number> {
  try {
    const db = getDb();
    
    const assessmentsRef = db.ref(`assessments/${marketId}`);
    const snapshot = await assessmentsRef
      .orderByChild('timestamp')
      .limitToLast(1)
      .once('value');
    
    if (!snapshot.exists()) return Infinity;
    
    let lastTimestamp = 0;
    snapshot.forEach((child: any) => {
      lastTimestamp = child.val().timestamp || 0;
    });
    
    return (Date.now() - lastTimestamp) / (60 * 60 * 1000);
    
  } catch (error: any) {
    logger.error(`[EligibilityMetrics] Failed to get last assessment: ${error.message}`);
    return Infinity;
  }
}
