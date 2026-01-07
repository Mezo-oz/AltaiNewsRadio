/**
 * UI TYPES
 * 
 * TypeScript types for UI components.
 * 
 * @version 1.0.0
 */

import { ConfidenceLevel, EvidenceStatus } from '../constants/vocabulary';

// ═══════════════════════════════════════════════════════════════════════════════
// MARKET TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export type PublicationStatus = 'published' | 'internal' | 'skipped';

export interface MarketSummary {
  marketId: string;
  question: string;
  shortQuestion?: string;
  country: string;
  probability: number;
  confidence: ConfidenceLevel;
  evidenceStatus: EvidenceStatus;
  lastUpdated: string;
  publicationStatus: PublicationStatus;
}

export interface MarketDetail extends MarketSummary {
  narrative?: string;
  keyDrivers: string[];
  relevantSources: RelevantSource[];
  uncertaintyNotes?: string[];
  assessmentHistory?: AssessmentHistoryEntry[];
  hasPendingProposal?: boolean;  // Hidden, for future use
}

// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface RelevantSource {
  sourceId: string;
  sourceName: string;
  title: string;
  publishedAt: string;
  url?: string;
  relevanceNote: string;
  tier: 1 | 2 | 3;
}

// ═══════════════════════════════════════════════════════════════════════════════
// ASSESSMENT HISTORY
// ═══════════════════════════════════════════════════════════════════════════════

export interface AssessmentHistoryEntry {
  assessmentId: string;
  timestamp: string;
  probability: number;
  confidence: ConfidenceLevel;
  evidenceStatus: EvidenceStatus;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SYSTEM STATUS
// ═══════════════════════════════════════════════════════════════════════════════

export interface SystemStatus {
  isActive: boolean;
  marketsAssessed: number;
  marketsHidden: number;
  lastUpdated: string;
  healthFlags?: string[];
}

// ═══════════════════════════════════════════════════════════════════════════════
// FEED STATE
// ═══════════════════════════════════════════════════════════════════════════════

export interface FeedState {
  markets: MarketSummary[];
  totalMarkets: number;
  publishedCount: number;
  hiddenCount: number;
  isLoading: boolean;
  error?: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// COMPONENT PROPS
// ═══════════════════════════════════════════════════════════════════════════════

export interface MarketCardProps {
  market: MarketSummary;
  onClick?: () => void;
}

export interface MarketDetailProps {
  market: MarketDetail;
  onBack?: () => void;
}

export interface ConfidenceBadgeProps {
  level: ConfidenceLevel;
  showDescription?: boolean;
}

export interface SystemStatusStripProps {
  status: SystemStatus;
}

export interface WhyThisAssessmentProps {
  keyDrivers: string[];
  sources: RelevantSource[];
  isExpanded?: boolean;
  onToggle?: () => void;
}

export interface RelevantSourcesProps {
  sources: RelevantSource[];
}
