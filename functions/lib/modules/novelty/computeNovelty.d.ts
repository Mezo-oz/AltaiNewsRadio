/**
 * NOVELTY COMPUTATION MODULE
 *
 * Pure, deterministic TF-IDF + cosine similarity implementation.
 *
 * NO neural networks.
 * NO external services.
 * NO ML libraries.
 *
 * This is deliberately simple. Sophistication is not the goal.
 * Novelty guides attention; base rates govern belief.
 */
import { NoveltyInput, NoveltyBatchOutput, NoveltyAdvisory } from './types';
/**
 * Compute novelty for a batch of OSINT events.
 *
 * Events MUST be ordered by timestamp (oldest first).
 * Each event's novelty is computed relative to a sliding window
 * of the previous N events.
 *
 * NOTE: This builds IDF over all events, which is acceptable for batch
 * analysis but not ideal for incremental computation. Use computeNovelty()
 * for probe integration.
 *
 * @param events - Ordered list of events (oldest first)
 * @param windowSize - Number of previous events to compare against
 * @returns Novelty scores, percentiles, and bands for each event
 */
export declare function computeNoveltyBatch(events: NoveltyInput[], windowSize?: number): NoveltyBatchOutput;
/**
 * Compute novelty for a single event against a baseline window.
 *
 * Use this when processing events incrementally (e.g., probe integration).
 *
 * IMPORTANT: IDF is built from baseline + target only, not future events.
 * This prevents information leakage while ensuring target terms are weighted.
 *
 * @param event - The event to compute novelty for
 * @param baseline - Recent events to compare against (ordered, oldest first)
 * @returns Novelty advisory for the single event
 */
export declare function computeNovelty(event: NoveltyInput, baseline: NoveltyInput[]): NoveltyAdvisory;
/**
 * Get NoveltyAdvisory for an event, or undefined if disabled or insufficient data.
 *
 * This is the primary integration point for probe mode.
 *
 * @param event - The event to analyze
 * @param baseline - Recent OSINT events for comparison
 * @param enabled - Feature flag state
 * @returns NoveltyAdvisory or undefined
 */
export declare function getNoveltyAdvisory(event: NoveltyInput, baseline: NoveltyInput[], enabled: boolean): NoveltyAdvisory | undefined;
//# sourceMappingURL=computeNovelty.d.ts.map