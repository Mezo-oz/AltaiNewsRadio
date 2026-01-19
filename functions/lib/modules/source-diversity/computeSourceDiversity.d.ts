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
import { SourceDiversityInput, SourceDiversityOutput, SourceDiversityAdvisory } from './types';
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
export declare function computeSourceDiversity(events: SourceDiversityInput[]): SourceDiversityAdvisory | undefined;
/**
 * Get SourceDiversityAdvisory for a window, or undefined if disabled or insufficient.
 *
 * This is the primary integration point for probe mode.
 *
 * @param events - Window of recent OSINT events
 * @param enabled - Feature flag state
 * @returns SourceDiversityAdvisory or undefined
 */
export declare function getSourceDiversityAdvisory(events: SourceDiversityInput[], enabled: boolean): SourceDiversityAdvisory | undefined;
/**
 * Compute detailed diversity output with metadata.
 *
 * Use this for debugging and analysis.
 */
export declare function computeSourceDiversityDetailed(events: SourceDiversityInput[]): SourceDiversityOutput | undefined;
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
export declare function computeDiversityFromEvidencePacket(evidencePacket: Array<{
    id: string;
    sourceType: string;
    timestamp: string;
}>): SourceDiversityAdvisory | undefined;
//# sourceMappingURL=computeSourceDiversity.d.ts.map