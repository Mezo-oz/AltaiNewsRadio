/**
 * EVENT-CLASS SOURCE WEIGHTING
 *
 * FIX #4: Source tier override for structural events.
 * State media is low-trust generally but high-trust for formal acts.
 *
 * @version 1.0.0
 */
import { SourceTier } from './source-registry';
export type EventClass = 'LEADERSHIP_APPOINTMENT' | 'LEADERSHIP_REMOVAL' | 'REGIME_CHANGE' | 'TERRITORIAL_CONTROL_CHANGE' | 'MILITARY_OPERATION' | 'DIPLOMATIC_STATEMENT' | 'SANCTIONS_ACTION' | 'GENERAL';
/**
 * Multipliers by event class and source tier.
 *
 * Values > 1.0 increase trust for that source/event combination.
 * Values < 1.0 decrease trust.
 */
export declare const EVENT_CLASS_MULTIPLIERS: Record<EventClass, Record<SourceTier, number>>;
/**
 * Get effective weight for a source given the event class.
 *
 * Formula: baseTierWeight × eventClassMultiplier
 */
export declare function getEffectiveTierWeight(sourceId: string, eventClass: EventClass): number;
/**
 * Get effective weight by tier directly.
 */
export declare function getEffectiveTierWeightByTier(tier: SourceTier, eventClass: EventClass): number;
/**
 * Detect event class from text.
 */
export declare function detectEventClass(text: string): EventClass;
/**
 * Compute evidence mass with event-class-aware weighting.
 */
export declare function computeEventAwareEvidenceMass(packets: Array<{
    sourceId: string;
    recencyWeight: number;
}>, eventClass: EventClass, normalizationFactor?: number): number;
//# sourceMappingURL=event-class-weighting.d.ts.map