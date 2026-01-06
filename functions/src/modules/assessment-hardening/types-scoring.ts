/**
 * ASSESSMENT HARDENING - FORMAL SCORING DEFINITIONS
 * 
 * Deterministic scoring formulas (no ML).
 * 
 * @version 1.0.0
 */

// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE TIER WEIGHTS
// ═══════════════════════════════════════════════════════════════════════════════

export const SOURCE_TIER_WEIGHTS: Record<number, number> = {
  1: 1.0,   // Tier 1: Primary independent (Meduza, Kommersant)
  2: 0.7,   // Tier 2: Military bloggers (Rybar)
  3: 0.4    // Tier 3: State media (TASS, RIA)
};

// ═══════════════════════════════════════════════════════════════════════════════
// RECENCY WEIGHTS
// ═══════════════════════════════════════════════════════════════════════════════

export const RECENCY_WEIGHTS = {
  VERY_FRESH: 1.0,  // < 6 hours
  FRESH: 0.8,       // 6-24 hours
  RECENT: 0.5,      // 24-48 hours
  AGING: 0.3,       // 48-72 hours
  STALE: 0.1        // > 72 hours
} as const;

export function getRecencyWeight(ageHours: number): number {
  if (ageHours < 6) return RECENCY_WEIGHTS.VERY_FRESH;
  if (ageHours < 24) return RECENCY_WEIGHTS.FRESH;
  if (ageHours < 48) return RECENCY_WEIGHTS.RECENT;
  if (ageHours < 72) return RECENCY_WEIGHTS.AGING;
  return RECENCY_WEIGHTS.STALE;
}

// ═══════════════════════════════════════════════════════════════════════════════
// EVIDENCE MASS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * FORMULA:
 * evidenceMassScore = min(1.0, sum(tierWeight[i] * recencyWeight[i]) / NORMALIZATION_FACTOR)
 */
export const EVIDENCE_MASS_NORMALIZATION = 5.0;

// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE DIVERSITY
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * FORMULA:
 * rawDiversity = uniqueSources / max(1, totalPackets)
 * smoothedDiversity = rawDiversity * (1 + log2(uniqueSources) / 4)
 * sourceDiversityScore = min(1.0, smoothedDiversity)
 */
export function computeSourceDiversityScore(uniqueSources: number, totalPackets: number): number {
  if (totalPackets === 0) return 0;
  
  const rawDiversity = uniqueSources / Math.max(1, totalPackets);
  const sourceBonus = uniqueSources > 1 ? Math.log2(uniqueSources) / 4 : 0;
  const smoothed = rawDiversity * (1 + sourceBonus);
  
  return Math.min(1.0, smoothed);
}

// ═══════════════════════════════════════════════════════════════════════════════
// COST ESTIMATES
// ═══════════════════════════════════════════════════════════════════════════════

export const COST_ESTIMATES = {
  DEEP_ASSESSMENT_USD: 0.08,
  TRIAGE_ASSESSMENT_USD: 0.02,
  FALLBACK_ASSESSMENT_USD: 0.05
} as const;
