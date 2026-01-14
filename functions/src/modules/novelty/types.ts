/**
 * NOVELTY ADVISORY TYPES
 *
 * Novelty is ADVISORY ONLY. It provides context, not authority.
 *
 * - ❌ Does NOT modify probabilities
 * - ❌ Does NOT override base rates
 * - ❌ Does NOT force decisions
 * - ✅ Guides attention
 * - ✅ Enriches reasoning text
 * - ✅ Is safely ignorable
 */

export interface NoveltyAdvisory {
  /**
   * Percentile rank of this event's novelty relative to recent baseline.
   * Range: [0, 1]
   *
   * - 0.95 = more novel than 95% of recent events
   * - 0.50 = median novelty
   * - 0.10 = less novel than 90% of recent events (routine)
   *
   * ⚠️ IMPORTANT: Percentiles are relative within the current baseline window.
   * They are NOT global novelty measures.
   */
  noveltyPercentile: number;

  /**
   * Categorical band for easy interpretation.
   *
   * - 'high': percentile >= 0.90 (top 10% most unusual)
   * - 'mid': 0.20 < percentile < 0.90 (typical)
   * - 'low': percentile <= 0.20 (routine / follow-ups)
   */
  noveltyBand: 'low' | 'mid' | 'high';
}

export interface NoveltyInput {
  /** Unique identifier for the event */
  id: string;

  /** Text content to analyze */
  text: string;

  /** Timestamp for ordering */
  timestamp: string;
}

export interface NoveltyOutput {
  id: string;
  noveltyScore: number;      // Raw: 1 - max(similarity)
  noveltyPercentile: number; // Normalized to [0, 1]
  noveltyBand: 'low' | 'mid' | 'high';
}

export interface NoveltyBatchOutput {
  results: NoveltyOutput[];
  windowSize: number;
  computedAt: string;
}
