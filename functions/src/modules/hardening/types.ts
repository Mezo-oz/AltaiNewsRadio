/**
 * Hardening Types
 * 
 * Canonical type definitions shared across hardening modules.
 * This file contains NO logic - only type definitions.
 * 
 * STABILITY: This file has ZERO imports to prevent circular dependency issues.
 * MarketClass is defined here as the canonical source; market-ontology.ts
 * should use the same values but exports its own for internal use.
 * 
 * @version 1.1
 */

// ============================================================
// MARKET CLASS (Canonical Definition)
// ============================================================

/**
 * Market classification types.
 * SYNC: Keep in sync with market-ontology.ts MarketClass
 */
export type MarketClass = 
  | 'leadership_change'
  | 'military_escalation'
  | 'ceasefire'
  | 'territorial_control'
  | 'sanctions'
  | 'diplomacy'
  | 'economic_shock'
  | 'internal_unrest'
  | 'other';

// ============================================================
// HARDENING CHECK RESULT
// ============================================================

export interface HardeningCheckResult {
  passed: boolean;
  checks: {
    temporal: { passed: boolean; status?: string };
    model: { passed: boolean; model?: string };
    source: { passed: boolean; count?: number };
    signal: { passed: boolean; filtered?: number };
    abstention: { passed: boolean; shouldAbstain?: boolean };
    hardAbstention: { 
      passed: boolean; 
      shouldAbstain?: boolean; 
      abstentionCode?: string;
      reason?: string;
    };
    learning: { passed: boolean };
    marketClass: { passed: boolean; marketClass?: MarketClass; confidence?: number };
  };
  marketClass?: MarketClass;
  errors: string[];
  warnings: string[];
  timestamp: number;
}

export interface PostAssessmentCheckResult {
  passed: boolean;
  errors: string[];
}

// ============================================================
// SIGNAL PACKET (minimal definition for type safety)
// ============================================================

/**
 * Minimal signal packet interface for hardening checks.
 * The full definition lives in signal-classifier.ts
 */
export interface SignalPacketMinimal {
  id?: string;
  content?: string;
  source?: string;
  timestamp?: number;
  url?: string;
}

// ============================================================
// EVIDENCE QUALITY (Legacy - for backward compatibility)
// ============================================================

export interface EvidenceQuality {
  count: number;
  avgReliability: number;
  conflictingRatio: number;
  modelConfidence: number;
}

// ============================================================
// EVIDENCE STATS (Expanded for hard abstention)
// ============================================================

/**
 * Expanded evidence statistics for hard abstention checks.
 * 
 * These thresholds are evaluated BEFORE any archetype or probability logic.
 */
export interface EvidenceStats {
  /** Total number of articles/documents available */
  totalArticles: number;
  /** Total word count across all evidence */
  totalWords: number;
  /** Number of distinct sources observed */
  sourcesObserved: number;
  /** Number of known/credible sources (non-unknown) */
  knownSources: number;
  /** Sources with reliability >= 0.6 */
  credibleSources: number;
  /** Number of packets received in last 24 hours */
  packets24hObserved: number;
  /** Average source reliability [0-1] */
  avgSourceReliability: number;
  /** Whether all sources are marked as "unknown" */
  allSourcesUnknown: boolean;
  /** Number of kinetic indicators (troop movement, mobilization, etc.) */
  kineticIndicatorCount: number;
  /** Hours until market resolution (null if unknown) */
  hoursUntilResolution: number | null;
}

// ============================================================
// MARKET INPUT (for checks)
// ============================================================

export interface MarketInput {
  question?: string;
  endDate?: string;
  id?: string;
  slug?: string;
  region?: string;
}
