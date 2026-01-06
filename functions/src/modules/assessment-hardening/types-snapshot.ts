/**
 * ASSESSMENT HARDENING - SNAPSHOT TYPES
 * 
 * Types for daily integrity snapshots and assessment results.
 * 
 * @version 1.0.0
 */

import { EligibilityCheckResult } from './types-eligibility';
import { AssessmentSourceAttribution, UncertaintyDisclosure, ReproducibilityBundle } from './types-sources';

// ═══════════════════════════════════════════════════════════════════════════════
// DAILY INTEGRITY SNAPSHOT
// ═══════════════════════════════════════════════════════════════════════════════

export interface DailyIntegritySnapshot {
  date: string;
  
  assessments: {
    marketsAssessed: number;
    marketsSkippedLowEvidence: number;
    marketsSkippedPolicy: number;
    fallbackRate: number;
    estimatedCostUsd?: number;
  };
  
  freshness: {
    freshnessSLO: number;
    sloWindowHours: number;
    assessmentLagP95: number;
    marketsMeetingSLO: number;
    marketsFailingSLO: number;
    oldestAssessmentAgeHours: number;
  };
  
  proposals: {
    pendingProposals: number;
    oldestPendingProposalHours: number;
    proposalsPromotedToday: number;
    proposalsRejectedToday: number;
  };
  
  ingestion: {
    packetsReceivedToday: number;
    uniqueSourcesActive: number;
    countriesWithFreshData: string[];
  };
  
  flags: {
    staleCountries: string[];
    silentSources: string[];
    anomalies: string[];
  };
  
  uiVisibility: {
    totalMarkets: number;
    visibleMarkets: number;
    hiddenLowCoverage: number;
    hiddenPolicy: number;
    displayLine: string;
  };
  
  generatedAt: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// HARDENED ASSESSMENT RESULT
// ═══════════════════════════════════════════════════════════════════════════════

export interface HardenedAssessmentResult {
  assessmentId: string;
  marketId: string;
  probability: number;
  narrative: string;
  
  eligibility: EligibilityCheckResult;
  reproducibility: ReproducibilityBundle;
  sources: AssessmentSourceAttribution;
  uncertainty: UncertaintyDisclosure;
  
  proposalReferences?: {
    proposalId: string;
    status: 'proposed' | 'approved' | 'promoted';
    howReferenced: string;
  }[];
}
