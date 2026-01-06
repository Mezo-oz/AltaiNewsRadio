/**
 * LOW-EVIDENCE FALLBACK FORECAST GENERATOR
 *
 * When precursor tier returns NONE but base rate exists, produce a bounded
 * low-confidence forecast instead of abstaining indefinitely.
 *
 * HARD CONSTRAINTS:
 * - confidence must always be "low"
 * - evidenceTier = "WEAK"
 * - fallbackUsed: true required
 * - Probability defaults to base rate; ±5% only if weak signals exist
 * - If no base rate exists, abstain as before
 * - No trend extrapolation, no narrative-driven shifts
 *
 * @version 4.4
 */
import { EpistemicEventClass } from '../epistemic-guardrails';
export interface FallbackForecastResult {
    success: true;
    marketId: string;
    region: string;
    probability: number;
    confidence: 'low';
    evidenceTier: 'WEAK';
    fallbackUsed: true;
    fallbackReason: string;
    baseRate: number;
    eventClass: EpistemicEventClass;
    explanation: string;
    timestamp: number;
    _note: string;
}
export interface FallbackAbstentionResult {
    success: false;
    status: 'ABSTAINED';
    marketId: string;
    region: string;
    reason: string;
    _note: string;
}
export type FallbackResult = FallbackForecastResult | FallbackAbstentionResult;
/**
 * Generate a bounded low-evidence fallback forecast when tier=NONE.
 *
 * INVARIANTS:
 * - confidence is ALWAYS "low"
 * - evidenceTier is ALWAYS "WEAK"
 * - fallbackUsed is ALWAYS true
 * - probability is clamped to [0.05, 0.95]
 * - delta from base rate is at most ±5%
 */
export declare function generateFallbackForecast(marketId: string, region: string, marketQuestion: string, weakSignalCount?: number, weakNetDirection?: 'UP' | 'DOWN' | 'NEUTRAL'): FallbackResult;
//# sourceMappingURL=fallback-generator.d.ts.map