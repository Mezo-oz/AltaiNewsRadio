/**
 * EVENT-CLASS SOURCE WEIGHTING
 * 
 * FIX #4: Source tier override for structural events.
 * State media is low-trust generally but high-trust for formal acts.
 * 
 * @version 1.0.0
 */

import { SourceTier, getSourceTier } from './source-registry';

// ═══════════════════════════════════════════════════════════════════════════════
// EVENT CLASSES
// ═══════════════════════════════════════════════════════════════════════════════

export type EventClass =
  | 'LEADERSHIP_APPOINTMENT'
  | 'LEADERSHIP_REMOVAL'
  | 'REGIME_CHANGE'
  | 'TERRITORIAL_CONTROL_CHANGE'
  | 'MILITARY_OPERATION'
  | 'DIPLOMATIC_STATEMENT'
  | 'SANCTIONS_ACTION'
  | 'GENERAL';

// ═══════════════════════════════════════════════════════════════════════════════
// MULTIPLIERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Multipliers by event class and source tier.
 * 
 * Values > 1.0 increase trust for that source/event combination.
 * Values < 1.0 decrease trust.
 */
export const EVENT_CLASS_MULTIPLIERS: Record<EventClass, Record<SourceTier, number>> = {
  // State media is authoritative for official appointments
  LEADERSHIP_APPOINTMENT: {
    1: 1.0,   // Independent: normal
    2: 1.0,   // Bloggers: normal
    3: 1.3    // State media: boosted (they announce official appointments)
  },
  
  // Similar boost for removals
  LEADERSHIP_REMOVAL: {
    1: 1.0,
    2: 1.0,
    3: 1.2
  },
  
  // Regime change - slight boost for state media confirmation
  REGIME_CHANGE: {
    1: 1.0,
    2: 1.0,
    3: 1.2
  },
  
  // Territorial control - state media less reliable
  TERRITORIAL_CONTROL_CHANGE: {
    1: 1.0,
    2: 1.1,   // Milbloggers often first on ground truth
    3: 0.7    // State media often delays or spins territorial losses
  },
  
  // Military ops - milbloggers slightly boosted
  MILITARY_OPERATION: {
    1: 1.0,
    2: 1.15,
    3: 0.8
  },
  
  // Diplomatic statements - state media authoritative
  DIPLOMATIC_STATEMENT: {
    1: 1.0,
    2: 0.9,
    3: 1.2
  },
  
  // Sanctions - independent sources typically better
  SANCTIONS_ACTION: {
    1: 1.1,
    2: 0.9,
    3: 0.8
  },
  
  // Default - no adjustment
  GENERAL: {
    1: 1.0,
    2: 1.0,
    3: 1.0
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// WEIGHT COMPUTATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Base tier weights (unchanged from original).
 */
const BASE_TIER_WEIGHTS: Record<SourceTier, number> = {
  1: 1.0,
  2: 0.7,
  3: 0.4
};

/**
 * Get effective weight for a source given the event class.
 * 
 * Formula: baseTierWeight × eventClassMultiplier
 */
export function getEffectiveTierWeight(
  sourceId: string,
  eventClass: EventClass
): number {
  const tier = getSourceTier(sourceId);
  const baseWeight = BASE_TIER_WEIGHTS[tier];
  const multiplier = EVENT_CLASS_MULTIPLIERS[eventClass][tier];
  
  return baseWeight * multiplier;
}

/**
 * Get effective weight by tier directly.
 */
export function getEffectiveTierWeightByTier(
  tier: SourceTier,
  eventClass: EventClass
): number {
  const baseWeight = BASE_TIER_WEIGHTS[tier];
  const multiplier = EVENT_CLASS_MULTIPLIERS[eventClass][tier];
  
  return baseWeight * multiplier;
}

// ═══════════════════════════════════════════════════════════════════════════════
// EVENT CLASS DETECTION
// ═══════════════════════════════════════════════════════════════════════════════

const EVENT_CLASS_PATTERNS: Array<{ pattern: RegExp; eventClass: EventClass }> = [
  // Appointments
  { pattern: /\b(appointed|named|designated|confirmed as|sworn in)\b/i, eventClass: 'LEADERSHIP_APPOINTMENT' },
  { pattern: /\b(назначен|утвержд[её]н|принял присягу)\b/i, eventClass: 'LEADERSHIP_APPOINTMENT' },
  
  // Removals
  { pattern: /\b(fired|dismissed|removed|resigned|stepped down)\b/i, eventClass: 'LEADERSHIP_REMOVAL' },
  { pattern: /\b(уволен|отстран[её]н|ушёл в отставку|снят с должности)\b/i, eventClass: 'LEADERSHIP_REMOVAL' },
  
  // Regime change
  { pattern: /\b(coup|overthrown|seized power|new government)\b/i, eventClass: 'REGIME_CHANGE' },
  { pattern: /\b(переворот|свергнут|захват власти)\b/i, eventClass: 'REGIME_CHANGE' },
  
  // Territorial
  { pattern: /\b(captured|liberated|occupied|withdrew from|retreated)\b/i, eventClass: 'TERRITORIAL_CONTROL_CHANGE' },
  { pattern: /\b(захвачен|освобожд[её]н|оккупирован|отступили)\b/i, eventClass: 'TERRITORIAL_CONTROL_CHANGE' },
  
  // Military ops
  { pattern: /\b(strike|attacked|shelled|launched|destroyed)\b/i, eventClass: 'MILITARY_OPERATION' },
  { pattern: /\b(удар|атаковали|обстреляли|уничтожен)\b/i, eventClass: 'MILITARY_OPERATION' },
  
  // Diplomatic
  { pattern: /\b(negotiations|summit|treaty|agreement signed|diplomatic)\b/i, eventClass: 'DIPLOMATIC_STATEMENT' },
  { pattern: /\b(переговоры|саммит|договор|соглашение подписано)\b/i, eventClass: 'DIPLOMATIC_STATEMENT' },
  
  // Sanctions
  { pattern: /\b(sanctions|sanctioned|blacklisted|asset freeze)\b/i, eventClass: 'SANCTIONS_ACTION' },
  { pattern: /\b(санкции|внесён в список|заморозка активов)\b/i, eventClass: 'SANCTIONS_ACTION' }
];

/**
 * Detect event class from text.
 */
export function detectEventClass(text: string): EventClass {
  for (const { pattern, eventClass } of EVENT_CLASS_PATTERNS) {
    if (pattern.test(text)) {
      return eventClass;
    }
  }
  return 'GENERAL';
}

/**
 * Compute evidence mass with event-class-aware weighting.
 */
export function computeEventAwareEvidenceMass(
  packets: Array<{ sourceId: string; recencyWeight: number }>,
  eventClass: EventClass,
  normalizationFactor: number = 5.0
): number {
  let totalMass = 0;
  
  for (const packet of packets) {
    const tierWeight = getEffectiveTierWeight(packet.sourceId, eventClass);
    totalMass += tierWeight * packet.recencyWeight;
  }
  
  return Math.min(1.0, totalMass / normalizationFactor);
}
