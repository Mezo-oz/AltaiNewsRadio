/**
 * Precursor Evidence Tier Types
 * 
 * Defines the formal evidence tiering mechanism for early-stage assessments.
 * 
 * EVIDENCE TIERS:
 * - NONE → ABSTAIN (no relevant signals)
 * - PRECURSOR_ONLY → bounded, low-confidence assessment
 * - CONFIRMATORY → normal assessment flow
 * 
 * ╔═══════════════════════════════════════════════════════════════════════════╗
 * ║                        CRITICAL INVARIANTS                                ║
 * ╠═══════════════════════════════════════════════════════════════════════════╣
 * ║ 1. PROBABILITY UNITS: All probabilities stored internally are floats     ║
 * ║    in [0,1]. UI formats to percentage. Never mix 0-100 with 0-1.         ║
 * ║                                                                           ║
 * ║ 2. LLM ADVISORY-ONLY: LLM-assisted labeling is advisory-only and cannot  ║
 * ║    introduce or upgrade precursor signals. It may only add metadata tags ║
 * ║    or suggest candidate types. It cannot affect strength, credibility,   ║
 * ║    or tier eligibility.                                                   ║
 * ║                                                                           ║
 * ║ 3. CONFIRMATORY OVERRIDE: If confirmatory evidence exists, precursor     ║
 * ║    bounds and constraints are NOT applied, even if precursor signals     ║
 * ║    are also present. Confirmatory tier is absolute.                       ║
 * ║                                                                           ║
 * ║ 4. PRECURSOR_ONLY MUST have confidence='low', pricing='SPECULATIVE'      ║
 * ║                                                                           ║
 * ║ 5. NEGATIVE_EVIDENCE alone cannot produce PRECURSOR_ONLY tier            ║
 * ╚═══════════════════════════════════════════════════════════════════════════╝
 * 
 * @version 1.1 - Added critical invariants
 */

// ============================================================
// EVIDENCE TIER
// ============================================================

/**
 * Evidence tier classification.
 * 
 * NONE: No relevant evidence found → triggers ABSTAIN
 * PRECURSOR_ONLY: Indirect/early indicators only → bounded assessment
 * CONFIRMATORY: Concrete actions or verified events → normal assessment
 */
export type EvidenceTier = 'NONE' | 'PRECURSOR_ONLY' | 'CONFIRMATORY';

// ============================================================
// TIER PRECEDENCE (DETERMINISTIC ORDER)
// ============================================================

/**
 * Explicit precedence rules for tier determination.
 * Higher number = higher precedence.
 * 
 * TERMINAL (handled by temporal gate) > CONFIRMATORY > PRECURSOR_ONLY > NONE
 */
export const TIER_PRECEDENCE: Record<EvidenceTier, number> = {
  CONFIRMATORY: 3,
  PRECURSOR_ONLY: 2,
  NONE: 1
};

// ============================================================
// RECENCY WINDOWS
// ============================================================

/**
 * Recency windows for evidence evaluation.
 * 
 * CONFIRMATORY_WINDOW: How recent packets must be for confirmatory signals
 * PRECURSOR_WINDOW: How recent packets can be for precursor signals (more lenient)
 */
export const RECENCY_WINDOWS = {
  /** Confirmatory signals must be within 72 hours */
  CONFIRMATORY_HOURS: 72,
  
  /** Precursor signals can be within 7 days (168 hours) */
  PRECURSOR_HOURS: 168,
  
  /** Decay half-life for precursor signal scoring (hours) */
  PRECURSOR_DECAY_HALF_LIFE_HOURS: 48
} as const;

// ============================================================
// SOURCE DIVERSITY REQUIREMENTS
// ============================================================

/**
 * Source diversity requirements for PRECURSOR_ONLY tier.
 * 
 * INVARIANT: Prevents single source (e.g., one Telegram channel) from dominating.
 */
export const SOURCE_DIVERSITY_RULES = {
  /** No single source can contribute more than 40% of net score */
  MAX_SINGLE_SOURCE_CONTRIBUTION: 0.40,
  
  /** Minimum distinct sources for PRECURSOR_ONLY (unless high-credibility exception) */
  MIN_DISTINCT_SOURCES: 2,
  
  /** If single source has this credibility, diversity requirement waived */
  HIGH_CREDIBILITY_EXCEPTION: 0.80,
  
  /** Minimum average credibility for PRECURSOR_ONLY */
  MIN_AVG_CREDIBILITY: 0.45,
  
  /** Minimum signals for PRECURSOR_ONLY */
  MIN_SIGNAL_COUNT: 2,
  
  /** Minimum net score magnitude for PRECURSOR_ONLY */
  MIN_NET_SCORE: 0.8
} as const;

// ============================================================
// SIGNAL SCORING WEIGHTS
// ============================================================

/**
 * Deterministic scoring weights for signals.
 */
export const SIGNAL_SCORING = {
  /** Strength weights */
  STRENGTH_WEIGHT: {
    WEAK: 0.5,
    MODERATE: 1.0,
    STRONG: 1.5
  } as const,
  
  /** Recency buckets (age in hours → weight) */
  RECENCY_WEIGHT: {
    FRESH: { maxHours: 24, weight: 1.0 },
    RECENT: { maxHours: 72, weight: 0.7 },
    MODERATE: { maxHours: 168, weight: 0.4 },
    STALE: { maxHours: Infinity, weight: 0.2 }
  } as const,
  
  /** Confirmatory threshold: need this many OR this score */
  CONFIRMATORY_COUNT_THRESHOLD: 2,
  CONFIRMATORY_SCORE_THRESHOLD: 3.0
} as const;

// ============================================================
// CONFLICT HANDLING (UP + DOWN SIGNALS)
// ============================================================

/**
 * Rules for handling conflicting UP and DOWN signals.
 * 
 * When strong UP and DOWN precursor signals coexist (e.g., INFO_OPS battles),
 * the system must remain conservative.
 */
export const CONFLICT_HANDLING_RULES = {
  /** If both UP and DOWN have strong signals, net strength becomes WEAK */
  FORCE_WEAK_ON_CONFLICT: true,
  
  /** Minimum net score imbalance to avoid conflict status */
  MIN_IMBALANCE_RATIO: 0.6,  // netScore / totalScore must exceed this
  
  /** If in conflict, bias probability toward midpoint of bounds */
  BIAS_TO_MIDPOINT_ON_CONFLICT: true
} as const;

// ============================================================
// NEGATIVE_EVIDENCE CONSTRAINTS
// ============================================================

/**
 * Constraints for NEGATIVE_EVIDENCE signal type.
 * 
 * INVARIANT: Absence-of-evidence is dangerous and must be conservative.
 */
export const NEGATIVE_EVIDENCE_RULES = {
  /** Maximum strength allowed for NEGATIVE_EVIDENCE (never STRONG) */
  MAX_STRENGTH: 'MODERATE' as SignalStrength,
  
  /** NEGATIVE_EVIDENCE alone cannot produce PRECURSOR_ONLY */
  CANNOT_PRODUCE_T1_ALONE: true,
  
  /** Maximum contribution to net score from negative evidence */
  MAX_SCORE_CONTRIBUTION: 0.3
} as const;

// ============================================================
// EVIDENCE MASS GATING (DYNAMIC QUALITY-WEIGHTED THRESHOLD)
// ============================================================

/**
 * Evidence Mass calculation replaces simple signal-count gating.
 * 
 * EvidenceMass = Σ(signal_weight × source_reliability × signal_strength × recency_factor × diversity_factor)
 * 
 * INVARIANTS:
 * - MIN_EVIDENCE_MASS is fixed (does not depend on volume/time/region)
 * - Quality outweighs quantity
 * - Strong sparse evidence can unblock assessments
 * - Firehose spam does not inflate confidence
 * - Adaptation happens via inputs, not thresholds
 */
export const EVIDENCE_MASS_RULES = {
  /** Fixed threshold - does not change based on conditions */
  MIN_EVIDENCE_MASS: 1.0,
  
  /** Base weight per signal type (before modifiers) */
  SIGNAL_BASE_WEIGHT: {
    RHETORIC_SHIFT: 0.25,
    INFO_OPS: 0.20,
    DIPLOMATIC_POSTURE: 0.35,
    FORCE_POSTURE_HINT: 0.30,
    ECONOMIC_PRESSURE: 0.25,
    ELITE_SIGNAL: 0.35,
    PUBLIC_OPINION: 0.20,
    THIRD_PARTY_SIGNAL: 0.30,
    NEGATIVE_EVIDENCE: 0.25,  // DOWN direction weight
    STRUCTURAL_DIPLOMATIC_CONTEXT: 0.20  // Derived signal (lower weight)
  } as const,
  
  /** Strength multipliers */
  STRENGTH_MULTIPLIER: {
    WEAK: 0.5,
    MODERATE: 1.0,
    STRONG: 1.5
  } as const,
  
  /** Recency factor by age bucket */
  RECENCY_FACTOR: {
    /** ≤24h → full weight */
    FRESH_HOURS: 24,
    FRESH_FACTOR: 1.0,
    
    /** ≤72h → reduced weight */
    RECENT_HOURS: 72,
    RECENT_FACTOR: 0.7,
    
    /** ≤7d (168h) → low weight */
    MODERATE_HOURS: 168,
    MODERATE_FACTOR: 0.4,
    
    /** >7d → minimal weight */
    STALE_FACTOR: 0.2
  } as const,
  
  /** Diversity factor by distinct sources */
  DIVERSITY_FACTOR: {
    /** Single source → heavy penalty (echo chamber risk) */
    SINGLE_SOURCE: 0.4,
    
    /** Two sources → moderate penalty */
    TWO_SOURCES: 0.7,
    
    /** Three+ sources → full weight */
    THREE_PLUS_SOURCES: 1.0
  } as const,
  
  /** Default source reliability if unknown */
  DEFAULT_SOURCE_RELIABILITY: 0.4
} as const;

/**
 * Calculate recency factor for a signal based on age.
 */
export function calculateRecencyFactor(timestamp: number): number {
  const now = Date.now();
  const ageHours = (now - timestamp) / (1000 * 60 * 60);
  
  const { RECENCY_FACTOR } = EVIDENCE_MASS_RULES;
  
  if (ageHours <= RECENCY_FACTOR.FRESH_HOURS) {
    return RECENCY_FACTOR.FRESH_FACTOR;
  } else if (ageHours <= RECENCY_FACTOR.RECENT_HOURS) {
    return RECENCY_FACTOR.RECENT_FACTOR;
  } else if (ageHours <= RECENCY_FACTOR.MODERATE_HOURS) {
    return RECENCY_FACTOR.MODERATE_FACTOR;
  } else {
    return RECENCY_FACTOR.STALE_FACTOR;
  }
}

/**
 * Calculate diversity factor based on distinct source count.
 */
export function calculateDiversityFactor(distinctSources: number): number {
  const { DIVERSITY_FACTOR } = EVIDENCE_MASS_RULES;
  
  if (distinctSources <= 1) {
    return DIVERSITY_FACTOR.SINGLE_SOURCE;
  } else if (distinctSources === 2) {
    return DIVERSITY_FACTOR.TWO_SOURCES;
  } else {
    return DIVERSITY_FACTOR.THREE_PLUS_SOURCES;
  }
}

/**
 * Evidence mass calculation result.
 */
export interface EvidenceMassResult {
  /** Total evidence mass */
  totalMass: number;
  
  /** Whether mass meets threshold */
  meetsThreshold: boolean;
  
  /** Threshold used */
  threshold: number;
  
  /** Breakdown by signal */
  breakdown: {
    type: string;
    direction: 'UP' | 'DOWN';
    baseMass: number;
    finalMass: number;
    factors: {
      baseWeight: number;
      reliability: number;
      strength: number;
      recency: number;
      diversity: number;
    };
  }[];
  
  /** UP vs DOWN mass split */
  upMass: number;
  downMass: number;
  netDirection: 'UP' | 'DOWN' | 'NEUTRAL';
  
  /** Distinct sources counted */
  distinctSources: number;
  
  /** Assessment mode based on mass */
  assessmentMode: 'deep' | 'fallback' | 'abstain';
}

/**
 * Calculate evidence mass for a set of precursor signals.
 * 
 * REPLACES signal-count gating with quality-weighted evaluation.
 * 
 * @param signals - Array of precursor signals
 * @param baseRateExists - Whether a base rate is available for fallback
 * @returns Evidence mass result with breakdown
 */
export function calculateEvidenceMass(
  signals: PrecursorSignal[],
  baseRateExists: boolean = true
): EvidenceMassResult {
  const { MIN_EVIDENCE_MASS, SIGNAL_BASE_WEIGHT, STRENGTH_MULTIPLIER, DEFAULT_SOURCE_RELIABILITY } = EVIDENCE_MASS_RULES;
  
  // Count distinct sources across all signals
  const allSourceIds = new Set<string>();
  for (const signal of signals) {
    for (const sourceId of signal.sourceIds) {
      allSourceIds.add(sourceId);
    }
  }
  const distinctSources = allSourceIds.size;
  
  // Global diversity factor (applies to all signals)
  const diversityFactor = calculateDiversityFactor(distinctSources);
  
  // Calculate mass for each signal
  const breakdown: EvidenceMassResult['breakdown'] = [];
  let upMass = 0;
  let downMass = 0;
  
  for (const signal of signals) {
    // Get base weight for signal type
    const baseWeight = SIGNAL_BASE_WEIGHT[signal.type] ?? 0.2;
    
    // Get source reliability (use signal credibility as proxy)
    const reliability = signal.credibility || DEFAULT_SOURCE_RELIABILITY;
    
    // Get strength multiplier
    const strengthMult = STRENGTH_MULTIPLIER[signal.strength] ?? 1.0;
    
    // Get recency factor
    const recencyFactor = calculateRecencyFactor(signal.timestamp);
    
    // Calculate base mass (before diversity)
    const baseMass = baseWeight * reliability * strengthMult * recencyFactor;
    
    // Apply diversity factor
    const finalMass = baseMass * diversityFactor;
    
    // Track UP vs DOWN
    if (signal.direction === 'UP') {
      upMass += finalMass;
    } else {
      downMass += finalMass;
    }
    
    breakdown.push({
      type: signal.type,
      direction: signal.direction,
      baseMass,
      finalMass,
      factors: {
        baseWeight,
        reliability,
        strength: strengthMult,
        recency: recencyFactor,
        diversity: diversityFactor
      }
    });
  }
  
  // Total mass is absolute sum (both UP and DOWN contribute to "evidence exists")
  const totalMass = upMass + downMass;
  
  // Determine net direction
  let netDirection: 'UP' | 'DOWN' | 'NEUTRAL';
  if (upMass > downMass * 1.2) {
    netDirection = 'UP';
  } else if (downMass > upMass * 1.2) {
    netDirection = 'DOWN';
  } else {
    netDirection = 'NEUTRAL';
  }
  
  // Determine assessment mode
  let assessmentMode: 'deep' | 'fallback' | 'abstain';
  if (totalMass >= MIN_EVIDENCE_MASS) {
    assessmentMode = 'deep';
  } else if (baseRateExists) {
    assessmentMode = 'fallback';
  } else {
    assessmentMode = 'abstain';
  }
  
  return {
    totalMass,
    meetsThreshold: totalMass >= MIN_EVIDENCE_MASS,
    threshold: MIN_EVIDENCE_MASS,
    breakdown,
    upMass,
    downMass,
    netDirection,
    distinctSources,
    assessmentMode
  };
}

// ============================================================
// CONTEXTUAL PRECURSOR AGGREGATION (CPA) RULES
// ============================================================

/**
 * Rules for STRUCTURAL_DIPLOMATIC_CONTEXT derived signal.
 * 
 * This is a context summarization bridge for long-horizon structural markets.
 * It does NOT predict peace. It acknowledges that peace is being attempted.
 * 
 * INVARIANTS:
 * - Strength is ALWAYS WEAK (never MODERATE or STRONG)
 * - Cannot exist alone
 * - Cannot be the deciding signal for tier upgrade
 * - Cannot override explicit precursor signals
 * - Only applies to PRECURSOR_ONLY eligibility (no effect on CONFIRMATORY)
 */
export const CONTEXTUAL_AGGREGATION_RULES = {
  /** Minimum market horizon in months for CPA eligibility */
  MIN_HORIZON_MONTHS: 6,
  
  /** Market classes eligible for CPA */
  ELIGIBLE_MARKET_CLASSES: ['ceasefire', 'peace_process', 'negotiated_settlement'] as const,
  
  /** Signal types that can contribute to CPA */
  CONTRIBUTING_SIGNAL_TYPES: [
    'DIPLOMATIC_POSTURE',
    'THIRD_PARTY_SIGNAL',
    'NEGATIVE_EVIDENCE',
    'PUBLIC_OPINION'
  ] as const,
  
  /** Minimum distinct contributing signal types required */
  MIN_DISTINCT_TYPES: 3,
  
  /** Minimum distinct sources required */
  MIN_DISTINCT_SOURCES: 2,
  
  /** Maximum contribution to total net score (25%) */
  MAX_SCORE_CONTRIBUTION: 0.25,
  
  /** Strength is ALWAYS WEAK - never upgraded */
  FIXED_STRENGTH: 'WEAK' as SignalStrength,
  
  /** Credibility assigned to derived signal */
  DERIVED_CREDIBILITY: 0.5,
  
  /** Recency window for contributing signals (7 days) */
  RECENCY_WINDOW_HOURS: 168
} as const;

// ============================================================
// PRECURSOR SIGNAL TYPES
// ============================================================

/**
 * Types of precursor signals that can be extracted from OSINT.
 * 
 * Each type represents a category of indirect/early indicator
 * that may precede concrete events.
 * 
 * STRUCTURAL_DIPLOMATIC_CONTEXT is a DERIVED signal type that
 * aggregates multiple weak contextual signals for long-horizon markets.
 */
export type PrecursorSignalType =
  | 'RHETORIC_SHIFT'        // Tone change from key actors
  | 'INFO_OPS'              // Disinformation/framing campaign indicating preparation
  | 'DIPLOMATIC_POSTURE'    // Mediator engagement, backchannels, delegations, summit hints
  | 'FORCE_POSTURE_HINT'    // Partial/weak signs of mobilization/logistics
  | 'ECONOMIC_PRESSURE'     // Sanctions rhetoric, energy leverage, budget stress
  | 'ELITE_SIGNAL'          // Insider leaks, reshuffles, resignations (unconfirmed)
  | 'PUBLIC_OPINION'        // Protests, polling, domestic constraints
  | 'THIRD_PARTY_SIGNAL'    // UN/OSCE/China/Turkey mediation signals
  | 'NEGATIVE_EVIDENCE'     // Absence of expected signals
  | 'STRUCTURAL_DIPLOMATIC_CONTEXT';  // DERIVED: aggregated diplomatic context for long-horizon markets

/**
 * Human-readable descriptions for precursor signal types.
 */
export const PRECURSOR_SIGNAL_DESCRIPTIONS: Record<PrecursorSignalType, string> = {
  RHETORIC_SHIFT: 'Tone or messaging change from key actors',
  INFO_OPS: 'Information operation or framing campaign',
  DIPLOMATIC_POSTURE: 'Diplomatic engagement or mediation signals',
  FORCE_POSTURE_HINT: 'Indirect military/force posture indicators',
  ECONOMIC_PRESSURE: 'Economic leverage or sanctions-related signals',
  ELITE_SIGNAL: 'Elite behavior, reshuffles, or insider indicators',
  PUBLIC_OPINION: 'Public sentiment or domestic political pressure',
  THIRD_PARTY_SIGNAL: 'Third-party or multilateral engagement',
  NEGATIVE_EVIDENCE: 'Absence of expected confirming signals',
  STRUCTURAL_DIPLOMATIC_CONTEXT: 'DERIVED: Aggregated diplomatic context for long-horizon negotiations'
};

// ============================================================
// PRECURSOR SIGNAL OBJECT
// ============================================================

/**
 * Direction of the precursor signal relative to YES outcome.
 */
export type SignalDirection = 'UP' | 'DOWN';

/**
 * Strength of the precursor signal (still bounded).
 */
export type SignalStrength = 'WEAK' | 'MODERATE' | 'STRONG';

/**
 * A single precursor signal extracted from OSINT.
 */
export interface PrecursorSignal {
  /** Type of precursor signal */
  type: PrecursorSignalType;
  
  /** Direction toward YES probability */
  direction: SignalDirection;
  
  /** Signal strength (bounded) */
  strength: SignalStrength;
  
  /** Credibility score [0-1] */
  credibility: number;
  
  /** Timestamp in milliseconds */
  timestamp: number;
  
  /** Canonical source identifiers */
  sourceIds: string[];
  
  /** Excerpt from source text (first ~200 chars) */
  excerpt?: string;
  
  /** URL to original source */
  url?: string;
  
  /** Additional classification tags */
  tags?: string[];
  
  /** Reference to raw packet ID for audit */
  rawPacketId?: string;
  
  /** Market classes this signal is relevant to */
  relevantMarketClasses?: string[];
  
  /** Whether this is a derived (aggregated) signal */
  derived?: boolean;
  
  /** Derivation method if derived=true */
  derivation?: 'contextual_aggregation';
  
  /** Contributing signal types if derived */
  contributingTypes?: PrecursorSignalType[];
}

// ============================================================
// PRECURSOR SUMMARY
// ============================================================

/**
 * Aggregated summary of all precursor signals for an assessment.
 */
export interface PrecursorSummary {
  /** Net direction of all signals */
  netDirection: SignalDirection | 'NEUTRAL';
  
  /** Net strength after aggregation */
  netStrength: SignalStrength | 'NONE';
  
  /** Confidence level (MUST be 'low' for precursor-only) */
  confidence: 'low';
  
  /** Total signal count */
  signalCount: number;
  
  /** Count by type */
  countByType: Partial<Record<PrecursorSignalType, number>>;
  
  /** Average credibility */
  avgCredibility: number;
}

// ============================================================
// PRECURSOR BOUNDS
// ============================================================

/**
 * Probability bounds for precursor-only assessments.
 * 
 * INVARIANT: If evidenceTier=PRECURSOR_ONLY, probability MUST be in [min, max]
 */
export interface PrecursorBounds {
  /** Minimum probability (0-1) */
  min: number;
  
  /** Maximum probability (0-1) */
  max: number;
  
  /** Reason for these bounds */
  reason: string;
  
  /** Market class that determined bounds */
  marketClass?: string;
}

// ============================================================
// PRECURSOR BLOCK (for assessment output)
// ============================================================

/**
 * Complete precursor information block for assessment output.
 */
export interface PrecursorBlock {
  /** Whether precursor tier system is enabled */
  enabled: true;
  
  /** Signals used in assessment */
  signalsUsed: PrecursorSignal[];
  
  /** Aggregated summary */
  summary: PrecursorSummary;
  
  /** Probability bounds (only if PRECURSOR_ONLY) */
  bounds?: PrecursorBounds;
  
  /** What would convert to confirmatory evidence */
  upgradeConditions?: string[];
  
  /** What would invalidate precursor trend */
  invalidationConditions?: string[];
  
  /** Bound pressure indicator */
  boundPressure?: 'AT_MAX' | 'AT_MIN' | 'MID';
  
  /** Flags for unusual conditions */
  flags?: string[];
}

// ============================================================
// DETERMINISTIC CONDITION TEMPLATES
// ============================================================

/**
 * Deterministic upgrade condition templates by market class.
 * These are NOT generated by LLM - selected based on marketClass + signalTypes.
 */
export const UPGRADE_CONDITION_TEMPLATES: Record<string, string[]> = {
  ceasefire: [
    'Official announcement of negotiations with named venue/date',
    'Third-party mediator confirmation (UN/OSCE/major power)',
    'Named delegations announced by both parties',
    'Formal ceasefire document or draft terms leaked credibly'
  ],
  
  military_escalation: [
    'Official mobilization order or decree published',
    'Confirmed troop movements from 2+ credible sources',
    'Military operation announcement or declaration',
    'Border crossing or territorial incursion confirmed'
  ],
  
  leadership_change: [
    'Official resignation or removal announcement',
    'Constitutional succession process initiated',
    'Security forces publicly declare new allegiance',
    'International recognition of regime change'
  ],
  
  territorial_control: [
    'Geolocated footage of force presence in area',
    'Official government statement on territorial status',
    'International organization (UN/OSCE) confirms control change',
    'Evacuation orders or population movements verified'
  ],
  
  diplomacy: [
    'Signed agreement or treaty text released',
    'Joint official statement from both parties',
    'Summit with confirmed outcomes announced',
    'Diplomatic recognition or embassy establishment'
  ],
  
  DEFAULT: [
    'Official statement from principal actors',
    'Credible confirmation from 2+ independent sources',
    'Verifiable action matching predicted outcome'
  ]
};

/**
 * Deterministic invalidation condition templates by market class.
 * Selected based on predominant signal direction.
 */
export const INVALIDATION_CONDITION_TEMPLATES: Record<string, {
  UP: string[];
  DOWN: string[];
}> = {
  ceasefire: {
    UP: [
      'Renewed major offensive operations',
      'Official rejection of negotiations',
      'Mediator withdrawal or failure announcement',
      'Significant escalation in combat tempo'
    ],
    DOWN: [
      'Surprise breakthrough in talks',
      'Unilateral ceasefire declaration',
      'Third-party intervention forcing pause'
    ]
  },
  
  military_escalation: {
    UP: [
      'Official de-escalation announcement',
      'Troops return to normal positions',
      'Diplomatic solution announcement',
      'Exercises concluded without incident'
    ],
    DOWN: [
      'Renewed escalatory rhetoric',
      'New troop movements detected',
      'Diplomatic breakdown confirmed'
    ]
  },
  
  leadership_change: {
    UP: [
      'Public reaffirmation of leader position + security reshuffle stabilizes regime',
      'Purported elite split claims disproven by credible outlet',
      'Successful power consolidation demonstrated',
      'International support reaffirmed'
    ],
    DOWN: [
      'New elite defections or public dissent',
      'Security apparatus shows instability',
      'Economic crisis deepens internal pressure'
    ]
  },
  
  DEFAULT: {
    UP: [
      'Official denial or retraction from credible source',
      'Contradictory actions observed',
      'Passage of time (7+ days) without confirmatory follow-up'
    ],
    DOWN: [
      'New evidence supporting original trend',
      'Official confirmation of direction',
      'Multiple independent sources align'
    ]
  }
};

// ============================================================
// EVIDENCE TIER RESULT
// ============================================================

/**
 * Result of evidence tier evaluation.
 */
export interface EvidenceTierResult {
  /** Determined evidence tier */
  tier: EvidenceTier;
  
  /** Reason for tier determination */
  reason: string;
  
  /** Extracted precursor signals (if any) */
  signals: PrecursorSignal[];
  
  /** Summary (if signals present) */
  summary?: PrecursorSummary;
  
  /** Bounds (if PRECURSOR_ONLY) */
  bounds?: PrecursorBounds;
  
  /** Debug information */
  debug?: {
    confirmatoryPatternMatches: string[];
    precursorPatternMatches: string[];
    packetsAnalyzed: number;
    processingTimeMs: number;
  };
}

// ============================================================
// EXTRACTION INPUT
// ============================================================

/**
 * Input for precursor signal extraction.
 */
export interface PrecursorExtractionInput {
  region: string;
  marketId: string;
  marketQuestion: string;
  marketClass?: string;
  marketType?: string;
  
  /** Recent packets/articles to analyze */
  packets: {
    id?: string;
    source: string;
    text: string;
    url?: string;
    timestamp?: number;
    sourceType?: string;
    reliability?: number;
  }[];
  
  /** Optional Valyu enrichments */
  valyuEnrichments?: {
    stance?: string;
    narrativeCluster?: string;
    sentiment?: number;
  }[];
}

// ============================================================
// CONFIRMATORY EVIDENCE PATTERNS
// ============================================================

/**
 * Patterns that indicate confirmatory (T2) evidence by market class.
 */
export const CONFIRMATORY_PATTERNS: Record<string, string[]> = {
  ceasefire: [
    'ceasefire announced',
    'ceasefire agreement signed',
    'official ceasefire',
    'truce declared',
    'peace deal signed',
    'armistice agreement',
    'formal talks announced',
    'negotiations confirmed',
    'peace framework agreed'
  ],
  
  military_escalation: [
    'troops mobilized',
    'mobilization ordered',
    'invasion launched',
    'offensive begun',
    'strikes confirmed',
    'military operation commenced',
    'declaration of war',
    'martial law declared',
    'reserves called up'
  ],
  
  leadership_change: [
    'resigned',
    'stepped down',
    'removed from office',
    'impeached',
    'coup confirmed',
    'succession announced',
    'new leader appointed',
    'election results certified',
    'government dissolved'
  ],
  
  territorial_control: [
    'territory captured',
    'city fell',
    'withdrawal confirmed',
    'occupation confirmed',
    'territorial concession',
    'border changed',
    'annexation declared'
  ],
  
  sanctions: [
    'sanctions imposed',
    'sanctions lifted',
    'sanctions package announced',
    'designations added',
    'sanctions waiver granted'
  ],
  
  diplomacy: [
    'treaty signed',
    'agreement reached',
    'summit concluded',
    'joint statement issued',
    'diplomatic recognition',
    'embassy opened',
    'ambassador appointed'
  ]
};

/**
 * Patterns that indicate precursor (T1) evidence by market class.
 * 
 * NOTE: STRUCTURAL_DIPLOMATIC_CONTEXT is a DERIVED signal and has no extraction patterns.
 * It is created by aggregating other signal types, not pattern matching.
 */
export const PRECURSOR_PATTERNS: Record<string, Partial<Record<PrecursorSignalType, string[]>>> = {
  ceasefire: {
    RHETORIC_SHIFT: [
      'open to talks', 'willing to negotiate', 'de-escalation', 'peaceful resolution',
      'constructive dialogue', 'diplomatic solution', 'ready for compromise'
    ],
    INFO_OPS: [
      'fake ceasefire', 'disinformation about talks', 'propaganda campaign',
      'false peace signals', 'info operation'
    ],
    DIPLOMATIC_POSTURE: [
      'mediator', 'backchannel', 'envoy', 'diplomatic mission', 'peace initiative',
      'third party proposal', 'shuttle diplomacy'
    ],
    FORCE_POSTURE_HINT: [
      'reduced shelling', 'lower tempo', 'partial withdrawal', 'de-escalation zone'
    ],
    ECONOMIC_PRESSURE: [
      'economic incentive', 'reconstruction funding', 'sanctions relief discussed'
    ],
    ELITE_SIGNAL: [
      'peace faction', 'negotiation team', 'dove position', 'internal debate'
    ],
    PUBLIC_OPINION: [
      'war fatigue', 'peace protests', 'public pressure for talks'
    ],
    THIRD_PARTY_SIGNAL: [
      'UN proposal', 'OSCE mission', 'mediation offer', 'China peace plan', 'Turkey mediation'
    ],
    // ════════════════════════════════════════════════════════════════════════
    // NEGATIVE_EVIDENCE — Extended with rejection & continuation indicators
    // INVARIANT: All patterns here produce DOWN direction only (weight ~0.25-0.35)
    // ════════════════════════════════════════════════════════════════════════
    NEGATIVE_EVIDENCE: [
      // Original patterns
      'no progress', 'talks stalled', 'negotiations failed', 'rejected proposal',
      // Ceasefire rejection language
      'will not negotiate', 'refuses to negotiate', 'refuses talks', 'no negotiations',
      'no ceasefire', 'ceasefire rejected', 'ceasefire impossible',
      'war will continue', 'fighting continues', 'conflict continues',
      'military operation continues', 'special military operation ongoing',
      'until objectives achieved', 'until victory', 'no compromise',
      'unacceptable terms', 'preconditions not met', 'maximalist demands',
      // Offensive continuation language
      'offensive continues', 'assault continues', 'combat operations continue',
      'advancing forces', 'military advance', 'escalation', 'intensified fighting',
      'new offensive', 'expanded operations', 'increased shelling',
      'bombardment continues', 'strikes continue', 'no withdrawal'
    ]
  },
  
  military_escalation: {
    RHETORIC_SHIFT: [
      'escalatory rhetoric', 'threats', 'ultimatum', 'red line', 'military option',
      'all options on table', 'prepared to act'
    ],
    INFO_OPS: [
      'false flag', 'provocation narrative', 'casus belli', 'pretext operation'
    ],
    DIPLOMATIC_POSTURE: [
      'ambassador recalled', 'diplomatic breakdown', 'ultimatum issued'
    ],
    FORCE_POSTURE_HINT: [
      'troop movements', 'military buildup', 'exercises near border', 'logistics surge',
      'reserve activation rumors', 'air activity increased', 'naval deployment'
    ],
    ECONOMIC_PRESSURE: [
      'war economy', 'military budget increase', 'sanctions anticipation'
    ],
    ELITE_SIGNAL: [
      'hawk faction', 'military hardliners', 'war cabinet', 'security council meeting'
    ],
    PUBLIC_OPINION: [
      'nationalist sentiment', 'war support polls', 'rallying effect'
    ],
    THIRD_PARTY_SIGNAL: [
      'alliance consultation', 'NATO article 4', 'security guarantee invoked'
    ],
    // ════════════════════════════════════════════════════════════════════════
    // NEGATIVE_EVIDENCE — Patterns indicating NO escalation
    // INVARIANT: All patterns here produce DOWN direction only
    // ════════════════════════════════════════════════════════════════════════
    NEGATIVE_EVIDENCE: [
      // De-escalation indicators (DOWN for escalation markets)
      'no mobilization', 'exercises concluded', 'troops returned to barracks',
      'de-escalation', 'reduced tensions', 'diplomatic resolution',
      'talks resume', 'ceasefire holds', 'withdrawal complete',
      'no new deployments', 'forces stood down', 'crisis averted'
    ]
  },
  
  leadership_change: {
    RHETORIC_SHIFT: [
      'succession speculation', 'leadership uncertainty', 'power struggle rumors'
    ],
    INFO_OPS: [
      'health rumors', 'death rumors', 'coup rumors', 'disinformation about leader'
    ],
    DIPLOMATIC_POSTURE: [
      'unusual diplomatic activity', 'foreign visits cancelled'
    ],
    FORCE_POSTURE_HINT: [
      'security forces deployed', 'military movements in capital', 'checkpoints'
    ],
    ECONOMIC_PRESSURE: [
      'capital flight', 'currency pressure', 'elite sanctions'
    ],
    ELITE_SIGNAL: [
      'defection', 'resignation', 'purge', 'reshuffle', 'inner circle changes',
      'security chief replaced', 'succession positioning'
    ],
    PUBLIC_OPINION: [
      'protests', 'unrest', 'approval rating collapse', 'civil disobedience'
    ],
    THIRD_PARTY_SIGNAL: [
      'exile government', 'international pressure', 'sanctions on individuals'
    ],
    // ════════════════════════════════════════════════════════════════════════
    // NEGATIVE_EVIDENCE — Extended with entrenchment indicators
    // INVARIANT: All patterns here produce DOWN direction only (weight ~0.25-0.35)
    // ════════════════════════════════════════════════════════════════════════
    NEGATIVE_EVIDENCE: [
      // Original patterns (indicate NO change coming)
      'leader appeared healthy', 'normal schedule', 'no unusual activity',
      // Leadership entrenchment language
      'will remain in office', 'remains in power', 'staying in power',
      'no succession', 'no succession planned', 'succession unlikely',
      'mandate extended', 'mandate reaffirmed', 'term extended',
      're-elected', 'reelected', 'won election', 'election victory',
      'constitutional amendment', 'constitutional authority',
      'elite loyalty', 'elite support', 'inner circle intact',
      'power consolidated', 'grip on power', 'firmly in control',
      'no challenger', 'opposition crushed', 'opposition suppressed',
      'purge completed', 'stability restored', 'regime stable',
      'approval rating high', 'popular support'
    ]
  }
};

// ============================================================
// DEFAULT BOUNDS BY MARKET CLASS
// ============================================================

/**
 * Default probability bounds for precursor-only assessments by market class.
 * 
 * DESIGN REVIEW (2026-01-02):
 * - Tightened bounds to prevent "fake alpha"
 * - Bounds should be near 50% by default with small skew
 * - All values in 0-1 range (convert to % when displaying)
 * 
 * INVARIANT: PRECURSOR_ONLY bounds must be conservative
 */
export const DEFAULT_PRECURSOR_BOUNDS: Record<string, PrecursorBounds> = {
  DEFAULT: {
    min: 0.35,
    max: 0.65,
    reason: 'Default precursor-only bounds (conservative)'
  },
  
  military_escalation: {
    min: 0.01,
    max: 0.25,
    reason: 'Kinetic escalation requires confirmatory evidence for any significant probability'
  },
  
  ceasefire: {
    min: 0.30,
    max: 0.60,
    reason: 'Ceasefire markets bounded until formal talks confirmed'
  },
  
  leadership_change: {
    min: 0.15,
    max: 0.45,
    reason: 'Leadership change bounded until concrete evidence of instability'
  },
  
  territorial_control: {
    min: 0.05,
    max: 0.30,
    reason: 'Territorial changes require confirmed military action'
  },
  
  great_power_conflict: {
    min: 0.01,
    max: 0.15,
    reason: 'Great power conflict extremely constrained - precursor signals insufficient'
  }
};

// ============================================================
// SOURCE NORMALIZATION (DATA HYGIENE)
// ============================================================

/**
 * Canonical source registry for source name normalization.
 * Maps known aliases/variants to canonical names.
 * 
 * NOTE: This is DATA HYGIENE only - does NOT affect credibility scores.
 */
export const SOURCE_REGISTRY: Record<string, string> = {
  // Wire Services
  'isw': 'isw',
  'institute for the study of war': 'isw',
  'instituteforthestudyofwar': 'isw',
  
  'reuters': 'reuters',
  'reuters news': 'reuters',
  
  'ap': 'ap',
  'associated press': 'ap',
  'apnews': 'ap',
  
  'afp': 'afp',
  'agence france-presse': 'afp',
  'agence france presse': 'afp',
  
  // Major News
  'bbc': 'bbc',
  'bbc news': 'bbc',
  'bbc world': 'bbc',
  
  'aljazeera': 'aljazeera',
  'al jazeera': 'aljazeera',
  'al-jazeera': 'aljazeera',
  
  'cnn': 'cnn',
  'cnn news': 'cnn',
  
  'nyt': 'nyt',
  'new york times': 'nyt',
  'nytimes': 'nyt',
  
  'wapo': 'wapo',
  'washington post': 'wapo',
  'washingtonpost': 'wapo',
  
  'guardian': 'guardian',
  'the guardian': 'guardian',
  
  'ft': 'ft',
  'financial times': 'ft',
  
  // Regional/Specialty
  'kyiv independent': 'kyiv_independent',
  'kyivindependent': 'kyiv_independent',
  
  'ukrainska pravda': 'ukrainska_pravda',
  'pravda': 'ukrainska_pravda',
  
  'meduza': 'meduza',
  
  'rferl': 'rferl',
  'radio free europe': 'rferl',
  
  // Government/Official
  'us state department': 'state_dept',
  'state department': 'state_dept',
  'state_dept': 'state_dept',
  
  'pentagon': 'pentagon',
  'dod': 'pentagon',
  
  'mfa ukraine': 'mfa_ukraine',
  'ukraine mfa': 'mfa_ukraine',
  
  // Telegram Channels (with various formats)
  // DeepState
  'deepstatemap': 'deepstatemap',
  'deepstate': 'deepstatemap',
  'telegram deepstatemap': 'deepstatemap',
  'telegram deepstate': 'deepstatemap',
  
  // MilitaryLand
  'militaryland': 'militaryland',
  'telegram militaryland': 'militaryland',
  
  // LiveUAMap
  'liveuamap': 'liveuamap',
  'telegram liveuamap': 'liveuamap',
  
  // WarMonitor
  'warmonitor': 'warmonitor',
  'war monitor': 'warmonitor',
  'telegram warmonitor': 'warmonitor',
  
  // Nexta
  'nexta': 'nexta',
  'nexta live': 'nexta',
  'telegram nexta': 'nexta',
  
  // Ukrainian channels
  'ukraineworld': 'ukraineworld',
  'ukraine world': 'ukraineworld',
  'telegram ukraineworld': 'ukraineworld',
  
  'operativnozsu': 'operativnozsu',
  'telegram operativnozsu': 'operativnozsu',
  
  'truaboronaua': 'truaboronaua',
  'telegram truaboronaua': 'truaboronaua',
  
  // OSINT channels
  'intelslava': 'intelslava',
  'intel slava': 'intelslava',
  'telegram intelslava': 'intelslava',
  
  'oslogroup': 'oslogroup',
  'oslo group': 'oslogroup',
  
  // Altai owned channels
  'altainewsradio': 'altainewsradio',
  'altai_relay': 'altai_relay',
  'telegram altainewsradio': 'altainewsradio',
  'telegram altai relay': 'altai_relay',
};

/**
 * Resolve source from multiple packet fields.
 * 
 * Priority order:
 * 1. sourceId (explicit identifier)
 * 2. publisher (publication name)
 * 3. channelId (Telegram channel)
 * 4. channel (Telegram channel name)
 * 5. source (existing field)
 * 
 * Then normalize against SOURCE_REGISTRY.
 * 
 * @param packet - Raw packet object with various source fields
 * @returns Normalized canonical source identifier
 */
export function resolvePacketSource(packet: {
  sourceId?: string;
  source_id?: string;       // snake_case from Pi forwarder
  publisher?: string;
  channelId?: string;
  channel?: string;
  source_channel?: string;  // snake_case from Pi forwarder
  source?: string;
}): string {
  // Get raw source from first available field (support both camelCase and snake_case)
  const rawSource = (
    packet.sourceId ||
    packet.source_id ||       // Pi forwarder uses snake_case
    packet.publisher ||
    packet.channelId ||
    packet.channel ||
    packet.source_channel ||  // Pi forwarder uses snake_case
    packet.source ||
    ''
  ).trim();
  
  if (!rawSource) {
    return 'unknown';
  }
  
  // Normalize to lowercase for registry lookup
  const normalized = rawSource.toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  
  // Check registry for canonical name
  const canonical = SOURCE_REGISTRY[normalized];
  if (canonical) {
    return canonical;
  }
  
  // Not in registry - return cleaned version of raw source
  // (don't return 'unknown' if we have something)
  return rawSource.toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '') || 'unknown';
}
