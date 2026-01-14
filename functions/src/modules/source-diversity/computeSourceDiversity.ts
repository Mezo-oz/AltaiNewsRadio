/**
 * SOURCE DIVERSITY COMPUTATION MODULE
 *
 * Pure, deterministic source counting implementation.
 *
 * NO TF-IDF.
 * NO embeddings.
 * NO text analysis.
 * NO neural networks.
 * NO credibility inference.
 *
 * This is deliberately simple. It just counts unique sources.
 * Source Diversity measures channel independence; base rates govern belief.
 *
 * SCORE INTERPRETATION
 * ════════════════════
 *
 * diversityScore = uniqueSourceCount / windowSize
 *
 * This measures CONCENTRATION, not absolute source count.
 *
 * | Sources | Window | Score | Band | Meaning |
 * |---------|--------|-------|------|---------|
 * | 3       | 5      | 0.60  | high | Each source contributes ~equally |
 * | 3       | 50     | 0.06  | low  | Few sources dominate |
 * | 30      | 50     | 0.60  | high | Many independent voices |
 * | 50      | 50     | 1.00  | high | Every event from unique source |
 *
 * A low score doesn't mean "few sources exist" — it means
 * "the window is dominated by a small number of sources."
 */

import {
  SourceDiversityInput,
  SourceDiversityOutput,
  SourceDiversityAdvisory,
} from './types';
import {
  DIVERSITY_BAND_THRESHOLDS,
  MIN_BASELINE_FOR_DIVERSITY,
} from './config';

// ═══════════════════════════════════════════════════════════════════════════════
// BAND ASSIGNMENT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Assign diversity band based on score.
 *
 * Thresholds are AUTHORITATIVE and FROZEN.
 */
function assignBand(score: number): 'low' | 'mid' | 'high' {
  if (score >= DIVERSITY_BAND_THRESHOLDS.HIGH) {
    return 'high';
  } else if (score <= DIVERSITY_BAND_THRESHOLDS.LOW) {
    return 'low';
  } else {
    return 'mid';
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE NORMALIZATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Normalize source channel identifier for comparison.
 *
 * - Lowercases
 * - Trims whitespace
 * - No other transformation (we want exact equality)
 */
function normalizeSource(source: string): string {
  return source.toLowerCase().trim();
}

// ═══════════════════════════════════════════════════════════════════════════════
// DIVERSITY COMPUTATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Compute source diversity for a window of OSINT events.
 *
 * diversityScore = uniqueSourceCount / windowSize
 *
 * This reflects CONCENTRATION, not absolute count:
 * - 3 sources in 5 events  = 0.60 (high)
 * - 3 sources in 50 events = 0.06 (low)
 *
 * @param events - Window of recent events (ordered, oldest first)
 * @returns Source diversity advisory or undefined if insufficient data
 */
export function computeSourceDiversity(
  events: SourceDiversityInput[]
): SourceDiversityAdvisory | undefined {
  // ═══════════════════════════════════════════════════════════════════════════
  // GUARD: Insufficient data → return undefined
  // Philosophy: "If uncertain, don't compute."
  // ═══════════════════════════════════════════════════════════════════════════

  if (events.length < MIN_BASELINE_FOR_DIVERSITY) {
    return undefined;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // COUNT UNIQUE SOURCES
  // ═══════════════════════════════════════════════════════════════════════════

  const uniqueSources = new Set<string>();

  for (const event of events) {
    const normalizedSource = normalizeSource(event.sourceChannel);
    uniqueSources.add(normalizedSource);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // COMPUTE DIVERSITY SCORE
  //
  // diversityScore = uniqueSourceCount / windowSize
  // Clamped to [0, 1]
  // ═══════════════════════════════════════════════════════════════════════════

  const windowSize = events.length;
  const uniqueCount = uniqueSources.size;
  const diversityScore = Math.max(0, Math.min(1, uniqueCount / windowSize));

  return {
    diversityScore,
    diversityBand: assignBand(diversityScore),
  };
}

/**
 * Get SourceDiversityAdvisory for a window, or undefined if disabled or insufficient.
 *
 * This is the primary integration point for probe mode.
 *
 * @param events - Window of recent OSINT events
 * @param enabled - Feature flag state
 * @returns SourceDiversityAdvisory or undefined
 */
export function getSourceDiversityAdvisory(
  events: SourceDiversityInput[],
  enabled: boolean
): SourceDiversityAdvisory | undefined {
  if (!enabled) {
    return undefined;
  }

  if (events.length < MIN_BASELINE_FOR_DIVERSITY) {
    return undefined;
  }

  return computeSourceDiversity(events);
}

/**
 * Compute detailed diversity output with metadata.
 *
 * Use this for debugging and analysis.
 */
export function computeSourceDiversityDetailed(
  events: SourceDiversityInput[]
): SourceDiversityOutput | undefined {
  if (events.length < MIN_BASELINE_FOR_DIVERSITY) {
    return undefined;
  }

  const uniqueSources = new Set<string>();

  for (const event of events) {
    const normalizedSource = normalizeSource(event.sourceChannel);
    uniqueSources.add(normalizedSource);
  }

  const windowSize = events.length;
  const uniqueCount = uniqueSources.size;
  const diversityScore = Math.max(0, Math.min(1, uniqueCount / windowSize));

  return {
    uniqueSourceCount: uniqueCount,
    windowSize,
    diversityScore,
    diversityBand: assignBand(diversityScore),
    sources: Array.from(uniqueSources).sort(),
  };
}

/**
 * Convenience function to compute diversity from evidence packet.
 *
 * Maps evidence items to SourceDiversityInput using sourceType as channel.
 * Use this when you don't have explicit source channel identifiers.
 *
 * NOTE: This uses type-level identity (osint, official, media), which
 * is less precise than channel-level identity (telegram:xyz).
 * It will undercount true diversity, which is conservative/safe.
 */
export function computeDiversityFromEvidencePacket(
  evidencePacket: Array<{
    id: string;
    sourceType: string;
    timestamp: string;
  }>
): SourceDiversityAdvisory | undefined {
  const inputs: SourceDiversityInput[] = evidencePacket.map(e => ({
    id: e.id,
    sourceChannel: e.sourceType,
    timestamp: e.timestamp,
  }));

  return computeSourceDiversity(inputs);
}
