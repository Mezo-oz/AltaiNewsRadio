/**
 * ASSESSMENT HARDENING - INTEGRITY METRICS
 * 
 * Metric collection for daily integrity snapshots.
 * 
 * @version 1.0.0
 */

import { getDb } from '../../utils';
import { logger } from 'firebase-functions';

// ═══════════════════════════════════════════════════════════════════════════════
// ASSESSMENT METRICS
// ═══════════════════════════════════════════════════════════════════════════════

export async function getAssessmentMetrics(): Promise<{
  marketsAssessed: number;
  marketsSkippedLowEvidence: number;
  marketsSkippedPolicy: number;
  fallbackCount: number;
  totalAssessments: number;
}> {
  try {
    const db = getDb();
    
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    
    const logsRef = db.ref('assessment_logs');
    const snapshot = await logsRef
      .orderByChild('timestamp')
      .startAt(todayStart.getTime())
      .once('value');
    
    if (!snapshot.exists()) {
      return {
        marketsAssessed: 0,
        marketsSkippedLowEvidence: 0,
        marketsSkippedPolicy: 0,
        fallbackCount: 0,
        totalAssessments: 0
      };
    }
    
    const assessedMarkets = new Set<string>();
    let skippedLowEvidence = 0;
    let skippedPolicy = 0;
    let fallbackCount = 0;
    let totalAssessments = 0;
    
    snapshot.forEach((child: any) => {
      const log = child.val();
      if (log.status === 'completed') {
        assessedMarkets.add(log.marketId);
        totalAssessments++;
        if (log.usedFallback) fallbackCount++;
      } else if (log.status === 'skipped') {
        if (log.reason?.includes('evidence')) skippedLowEvidence++;
        else skippedPolicy++;
      }
    });
    
    return {
      marketsAssessed: assessedMarkets.size,
      marketsSkippedLowEvidence: skippedLowEvidence,
      marketsSkippedPolicy: skippedPolicy,
      fallbackCount,
      totalAssessments
    };
    
  } catch (error: any) {
    logger.error(`[IntegrityMetrics] Assessment metrics failed: ${error.message}`);
    return { marketsAssessed: 0, marketsSkippedLowEvidence: 0, marketsSkippedPolicy: 0, fallbackCount: 0, totalAssessments: 0 };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROPOSAL METRICS
// ═══════════════════════════════════════════════════════════════════════════════

export async function getProposalMetrics(): Promise<{
  pendingProposals: number;
  oldestPendingProposalHours: number;
  proposalsPromotedToday: number;
  proposalsRejectedToday: number;
}> {
  try {
    const db = getDb();
    
    const proposalsRef = db.ref('world_model_proposals');
    const snapshot = await proposalsRef.once('value');
    
    if (!snapshot.exists()) {
      return { pendingProposals: 0, oldestPendingProposalHours: 0, proposalsPromotedToday: 0, proposalsRejectedToday: 0 };
    }
    
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    
    let pendingCount = 0;
    let oldestPendingTime = Date.now();
    let promotedToday = 0;
    let rejectedToday = 0;
    
    const processProposals = (snap: any) => {
      if (snap.hasChild('proposalId')) {
        const proposal = snap.val();
        
        if (proposal.status === 'proposed' || proposal.status === 'approved') {
          pendingCount++;
          const createdAt = new Date(proposal.createdAt).getTime();
          if (createdAt < oldestPendingTime) oldestPendingTime = createdAt;
        }
        
        if (proposal.statusUpdatedAt) {
          const updatedAt = new Date(proposal.statusUpdatedAt).getTime();
          if (updatedAt >= todayStart.getTime()) {
            if (proposal.status === 'promoted') promotedToday++;
            if (proposal.status === 'rejected') rejectedToday++;
          }
        }
      } else {
        snap.forEach((child: any) => processProposals(child));
      }
    };
    
    processProposals(snapshot);
    
    const oldestAgeHours = pendingCount > 0 ? (Date.now() - oldestPendingTime) / (60 * 60 * 1000) : 0;
    
    return {
      pendingProposals: pendingCount,
      oldestPendingProposalHours: Math.round(oldestAgeHours),
      proposalsPromotedToday: promotedToday,
      proposalsRejectedToday: rejectedToday
    };
    
  } catch (error: any) {
    logger.error(`[IntegrityMetrics] Proposal metrics failed: ${error.message}`);
    return { pendingProposals: 0, oldestPendingProposalHours: 0, proposalsPromotedToday: 0, proposalsRejectedToday: 0 };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// INGESTION METRICS
// ═══════════════════════════════════════════════════════════════════════════════

export async function getIngestionMetrics(): Promise<{
  packetsReceivedToday: number;
  uniqueSourcesActive: number;
  countriesWithFreshData: string[];
}> {
  try {
    const db = getDb();
    
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    
    const countries = ['ukraine', 'russia', 'israel', 'gaza', 'iran', 'yemen', 'taiwan', 'venezuela'];
    const countriesWithFresh: string[] = [];
    const allSources = new Set<string>();
    let totalPackets = 0;
    
    for (const country of countries) {
      const packetsRef = db.ref(`osint_packets/${country}/packets`);
      const snapshot = await packetsRef
        .orderByChild('timestamp')
        .startAt(todayStart.getTime())
        .once('value');
      
      if (snapshot.exists()) {
        let countryPackets = 0;
        snapshot.forEach((child: any) => {
          countryPackets++;
          const source = child.val().source || child.val().channel;
          if (source) allSources.add(source);
        });
        
        if (countryPackets > 0) {
          countriesWithFresh.push(country);
          totalPackets += countryPackets;
        }
      }
    }
    
    return {
      packetsReceivedToday: totalPackets,
      uniqueSourcesActive: allSources.size,
      countriesWithFreshData: countriesWithFresh
    };
    
  } catch (error: any) {
    logger.error(`[IntegrityMetrics] Ingestion metrics failed: ${error.message}`);
    return { packetsReceivedToday: 0, uniqueSourcesActive: 0, countriesWithFreshData: [] };
  }
}
