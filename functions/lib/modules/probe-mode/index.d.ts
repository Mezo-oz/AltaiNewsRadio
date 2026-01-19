/**
 * PROBE MODE - Lightweight Base-Rate + Delta Audit
 *
 * v1.2 - Added SourceDiversityAdvisory support, unified advisory section
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * IMPORTANT: This is a PROBE, not an ASSESSMENT.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * - Probe result ≠ Assessment
 * - `probeProbability` here is NOT canonical — it's a gate check
 * - No persistence, no learning, no downstream consumption
 * - Purpose: Decide whether to spend tokens on full narrative assessment
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * CONFIDENCE-DELTA SEMANTICS (soft guidance, not enforced)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * | Confidence | Expected Delta Range | Interpretation                    |
 * |------------|---------------------|-----------------------------------|
 * | very_low   | 0, ±1pp             | Noise-level signal                |
 * | low        | ±1-3pp              | Weak directional signal           |
 * | moderate   | ±3-6pp              | Clear signal, multiple sources    |
 * | high       | ±6-10pp             | Strong signal, high reliability   |
 *
 * Violations (e.g., high confidence + 0 delta) should be flagged for review.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * COST: ~$0.002 per probe vs ~$0.03 per full assessment
 * ═══════════════════════════════════════════════════════════════════════════
 */
import { ProbeInput, ProbeOutput, ProbeDecision } from './types';
import { NoveltyInput } from '../novelty';
import { SourceDiversityInput } from '../source-diversity';
export declare function runProbe(input: ProbeInput, geminiApiKey: string, osintBaseline?: NoveltyInput[], sourceBaseline?: SourceDiversityInput[]): Promise<ProbeOutput>;
export declare function evaluateProbe(probe: ProbeOutput, marketProbability?: number): ProbeDecision;
export * from './types';
export { getBaseRate, inferMarketType, BASE_RATES } from './base-rates';
export type { NoveltyInput, NoveltyAdvisory } from '../novelty';
export type { SourceDiversityInput, SourceDiversityAdvisory } from '../source-diversity';
//# sourceMappingURL=index.d.ts.map